/**
 * The line editor's typing (the line model, 2026-11-28): a marker typed at
 * the start of a line, Enter, Tab and Shift+Tab, Backspace at a line's
 * start. What each does is decided in utils/lineRules.js, in Sora's words;
 * this only carries it out, a line's settings at a time.
 */
import { Extension, InputRule } from '@tiptap/core';
import { TextSelection, Plugin } from '@tiptap/pm/state';
import { enterFromInput } from '../utils/phoneEnter.js';
import { shortcutFor } from '../utils/markdownShortcuts.js';
import { afterMarker, afterEnter, afterTab, afterBackspace, backspaceAtFold, deleteAtFold } from '../utils/lineRules.js';
import { finder, markShortcutRule } from './inputRules.js';

const SETTINGS = ['kind', 'list', 'level', 'checked', 'start', 'arrow'];
const settingsOf = node => Object.fromEntries(SETTINGS.map(k => [k, node.attrs[k]]));

/** Every top-level block's settings, and the index of the one at `pos`. */
function linesAround(doc, pos) {
  const lines = [];
  let index = -1;
  doc.forEach((node, offset, i) => {
    lines.push(settingsOf(node));
    if (pos >= offset && pos <= offset + node.nodeSize) index = i;
  });
  return { lines, index };
}

/** A line's new settings put on its node -- code is a block of its own. */
function setLine(tr, pos, node, settings, extra = {}) {
  const { schema } = tr.doc.type;
  if (settings.kind === 'code' && node.type.name === 'line') {
    tr.setBlockType(pos + 1, pos + 1, schema.nodes.codeBlock, { ...settings, ...extra });
  } else if (settings.kind !== 'code' && node.type.name === 'codeBlock') {
    tr.setBlockType(pos + 1, pos + 1, schema.nodes.line, settings);
  } else {
    tr.setNodeMarkup(pos, undefined, { ...node.attrs, ...settings });
  }
}

export const LineInput = /* @__PURE__ */ Extension.create({
  name: 'lineInput',
  // Before the editor's own Enter and Backspace.
  priority: 1000,

  addInputRules() {
    return [
      new InputRule({
        find: finder(shortcutFor),
        handler: ({ state, chain, range, match }) => {
          const found = match.data;
          const $from = state.doc.resolve(range.from);
          const line = $from.parent;
          if ($from.depth !== 1) return null;
          if (found.kind === 'horizontalRule') {
            if (afterMarker(settingsOf(line), found)?.refused) return null;
            chain().deleteRange(range).insertContent({ type: 'inlineSeparator' }).run();
            return;
          }
          // After a line break the marker starts a line of its own, as Enter
          // there would have (markdownShortcuts.js, afterLineBreak).
          const splitFirst = found.afterLineBreak && $from.nodeBefore?.type.name === 'hardBreak';
          const base = splitFirst ? afterEnter(settingsOf(line), { empty: false }).split : settingsOf(line);
          let lineHasObjects = false;
          line.forEach((child, offset) => {
            if (splitFirst && offset < $from.parentOffset) return;
            if (!child.isText) lineHasObjects = true;
          });
          const after = state.doc.maybeChild($from.index(0) + 1);
          const decided = afterMarker(base, found, { lineHasObjects, nextLevel: after ? after.attrs.level ?? 0 : null });
          if (!decided || decided.refused) return null;
          // Code holds text only.
          if (decided.line.kind === 'code' && lineHasObjects) return null;
          chain().command(({ tr }) => {
            if (splitFirst) {
              const at = tr.mapping.map(range.from) - 1;
              tr.delete(at, at + 1);
              tr.split(at, 1, [{ type: line.type, attrs: { ...line.attrs, ...base } }]);
            }
            tr.delete(tr.mapping.map(range.from), tr.mapping.map(range.to));
            const $line = tr.doc.resolve(tr.mapping.map(range.from));
            const pos = $line.before(1);
            setLine(tr, pos, tr.doc.nodeAt(pos), decided.line, found.kind === 'codeBlock' ? { language: found.language } : {});
            // An arrow's line to write in, under its title.
            if (decided.inside) tr.insert(pos + tr.doc.nodeAt(pos).nodeSize, tr.doc.type.schema.nodes.line.create(decided.inside));
            return true;
          }).run();
        }
      }),
      markShortcutRule()
    ];
  },

  addKeyboardShortcuts() {
    const enter = ({ editor }) => {
      const { state } = editor;
      const { $from, empty } = state.selection;
      if ($from.depth !== 1 || !empty) return false;
      const line = $from.parent;
      if (line.type.name !== 'line') return false;
      const next = state.doc.maybeChild($from.index(0) + 1);
      const decided = afterEnter(settingsOf(line), {
        empty: line.content.size === 0,
        atStart: $from.parentOffset === 0,
        atEnd: $from.parentOffset === line.content.size,
        nextEmptyInside: Boolean(next && next.type.name === 'line' && next.content.size === 0 && (next.attrs.level || 0) === (line.attrs.level || 0) + 1)
      });
      const tr = state.tr;
      if (decided.moveTo === 'next') {
        // Into the empty line already inside the arrow, opening it to show it.
        if (line.attrs.arrow === 'closed') tr.setNodeMarkup($from.before(1), undefined, { ...line.attrs, arrow: 'open' });
        tr.setSelection(TextSelection.create(tr.doc, $from.after(1) + 1));
      } else if (decided.becomes) {
        setLine(tr, $from.before(1), line, decided.becomes);
      } else if (decided.above) {
        // An empty line above; the caret stays with the writing.
        const pos = $from.before(1);
        tr.setNodeMarkup(pos, undefined, { ...line.attrs, ...decided.keeps });
        tr.insert(pos, line.type.create({ ...line.attrs, ...decided.above }));
        tr.setSelection(TextSelection.create(tr.doc, tr.mapping.map($from.pos)));
      } else {
        // A closed arrow opens to show the line Enter makes inside it.
        if (line.attrs.arrow === 'closed') tr.setNodeMarkup($from.before(1), undefined, { ...line.attrs, arrow: 'open' });
        const marks = state.storedMarks || ($from.parentOffset ? $from.marks() : null);
        tr.split($from.pos, 1, [{ type: line.type, attrs: { ...line.attrs, ...decided.split } }]);
        if (marks) tr.ensureMarks(marks);
      }
      editor.view.dispatch(tr.scrollIntoView());
      return true;
    };

    const tab = shift => ({ editor }) => {
      const { state } = editor;
      const { from, to } = state.selection;
      const tr = state.tr;
      let moved = false;
      state.doc.nodesBetween(from, to, (node, pos, parent) => {
        if (parent !== state.doc) return false;
        const next = afterTab(settingsOf(node), { shift });
        if (next.level !== node.attrs.level) {
          tr.setNodeMarkup(pos, undefined, { ...node.attrs, level: next.level });
          moved = true;
        }
        return false;
      });
      if (!moved) return false;
      editor.view.dispatch(tr);
      return true;
    };

    // A closed arrow is one line for the keys (Sora, 2026-12-19, "keys skip
    // it"): Backspace under it goes to the end of its title and deletes
    // nothing hidden; Delete at the end of its title takes nothing from
    // inside it (lineRules.js backspaceAtFold, deleteAtFold).
    const caretTo = (editor, lines, to) => {
      const { state } = editor;
      let pos = 0;
      state.doc.forEach((node, offset, i) => { if (i === to.line) pos = offset + 1 + (to.at === 'end' ? node.content.size : 0); });
      editor.view.dispatch(state.tr.setSelection(TextSelection.create(state.doc, pos)));
      return true;
    };

    const del = ({ editor }) => {
      const { state } = editor;
      const { $from, empty } = state.selection;
      if (!empty || $from.depth !== 1 || $from.parentOffset !== $from.parent.content.size) return false;
      const { lines, index } = linesAround(state.doc, $from.pos);
      return deleteAtFold(lines, index);
    };

    const backspace = ({ editor }) => {
      const { state } = editor;
      const { $from, empty } = state.selection;
      if (!empty || $from.depth !== 1 || $from.parentOffset !== 0) return false;
      const { lines, index } = linesAround(state.doc, $from.pos);
      const fold = backspaceAtFold(lines, index);
      if (fold) return caretTo(editor, lines, fold);
      const next = afterBackspace(lines, index);
      if (!next) return false;
      const tr = state.tr;
      setLine(tr, $from.before(1), $from.parent, next);
      tr.setSelection(TextSelection.create(tr.doc, tr.mapping.map($from.pos)));
      editor.view.dispatch(tr);
      return true;
    };

    return {
      Enter: enter,
      Tab: tab(false),
      'Shift-Tab': tab(true),
      Backspace: backspace,
      Delete: del
    };
  },

  // A phone keyboard's Enter, sent as an input rather than a key: taken from
  // the browser, which would copy the line's writing inside the line and
  // split its width (reported 2026-12-24), and given to the keymaps as the
  // key it stands for (utils/phoneEnter.js), so it follows the line rules.
  addProseMirrorPlugins() {
    return [
      new Plugin({
        props: {
          handleDOMEvents: {
            beforeinput(view, event) {
              const key = enterFromInput(event);
              if (!key || !view.editable) return false;
              const press = new KeyboardEvent('keydown', { key: 'Enter', keyCode: 13, shiftKey: key === 'Shift-Enter', bubbles: true, cancelable: true });
              if (!view.someProp('handleKeyDown', handle => handle(view, press))) return false;
              event.preventDefault();
              return true;
            }
          }
        }
      })
    ];
  }
});
