/**
 * One square of the line table (utils/lineCombos.js), typed into the real
 * editor component as a block holds it, in line mode, and checked:
 *
 * 1. the marker went (or stayed, where it should)
 * 2. every line has the settings the rules say
 * 3. every line has the writing it should
 * 4. one undo gives back what was typed, and undo gets back to the start
 * 5. saving and opening again gives the same lines
 * 6. the caret is where the marker was
 * 8. a line's mark is the line's size (the line model's rule 5)
 * 9. the numbers drawn are the numbers the rules give (its rule 6)
 * (7, as in the other table: a marker that should stay changed something)
 */
import { TextSelection } from '@tiptap/pm/state';
import { forgetTextHistory, initTextHistory } from '../utils/textHistory.js';
import { numbers, PLAIN } from '../utils/lineRules.js';
import { CARET } from '../utils/markdownCombos.js';
import { storedFromLines, linesForStored } from '../editor/lineStorage.js';
import { mountEditor, typeInto, undoKey } from './labRun.js';

const frame = () => new Promise(r => requestAnimationFrame(() => r()));
const wait = ms => new Promise(r => setTimeout(r, ms));
const SETTLE_MS = 120;
const LEAF = '￼';
const SETTINGS = Object.keys(PLAIN);

const settingsOf = node => Object.fromEntries(SETTINGS.map(k => [k, node.attrs[k] ?? PLAIN[k]]));
const textOf = node => node.textBetween(0, node.content.size, '', leaf => (leaf.type.name === 'hardBreak' ? '\n' : LEAF));
const linesOf = doc => {
  const out = [];
  doc.forEach(node => out.push({ settings: settingsOf(node), text: textOf(node) }));
  return out;
};
const sameSettings = (a, b) => SETTINGS.every(k => (a[k] ?? null) === (b[k] ?? null));
const show = lines => lines.map(l => `[${l.settings.kind}/${l.settings.list}/${l.settings.level}${l.settings.start != null ? `@${l.settings.start}` : ''}${l.settings.arrow !== 'none' ? `/${l.settings.arrow}` : ''}${l.settings.checked ? '/x' : ''}] ${JSON.stringify(l.text)}`).join(' | ');

/** Puts the caret at the place's mark, then starts the history from there. */
function placeCaret(m) {
  const { editor } = m;
  let caret = null;
  editor.state.doc.descendants((node, pos) => {
    if (caret === null && node.isText && node.text.includes(CARET)) caret = pos + node.text.indexOf(CARET);
  });
  if (caret === null) return false;
  const tr = editor.state.tr.delete(caret, caret + CARET.length);
  tr.setSelection(TextSelection.create(tr.doc, caret));
  editor.view.dispatch(tr);
  forgetTextHistory(m.historyKey);
  initTextHistory(m.historyKey, storedFromLines(editor.getJSON()));
  return true;
}

export async function runLineSquare(square, { target, slow = false, type = null }) {
  const broken = [];
  const fail = (rule, found) => broken.push({ rule, found });
  const { place, marker, expected } = square;
  let m = null;
  try {
    m = await mountEditor(target, storedFromLines({ type: 'doc', content: place.lines }), { lines: true });
    if (!m.editor.schema.nodes.line) {
      fail(0, 'the note did not open in the line editor');
      return { pass: false, broken, destroy: m.destroy };
    }
    m.editor.commands.focus();
    if (!placeCaret(m)) fail(0, 'no caret mark in the place');
    await frame();
    const start = linesOf(m.editor.state.doc);

    if (type) await type();
    else await typeInto(m.editor.view, marker.typed, { slow });
    await wait(SETTLE_MS);
    await frame();

    const editor = m.component.editorForLab();
    const now = linesOf(editor.state.doc);
    const want = expected.lines;

    // 1-3: what the line became, and every other line kept.
    if (now.length !== want.length) fail(2, `${now.length} lines, expected ${want.length}: ${show(now)}`);
    want.forEach((w, i) => {
      if (!now[i]) return;
      if (!sameSettings(now[i].settings, w.settings)) fail(2, `line ${i + 1}: ${show([now[i]])}, expected ${show([w])}`);
      if (now[i].text !== w.text) fail(expected.outcome === 'refused' ? 7 : (now[i].text.includes(marker.typed.trim()) ? 1 : 3), `line ${i + 1} reads ${JSON.stringify(now[i].text)}, expected ${JSON.stringify(w.text)}`);
    });

    // 6: the caret.
    const { $from } = editor.state.selection;
    const caretLine = $from.index(0);
    const offset = textOf($from.parent).length - textOf($from.parent.cut($from.parentOffset)).length;
    if (caretLine !== expected.caret.line || offset !== expected.caret.offset) {
      fail(6, `line ${caretLine + 1} at ${offset}, expected line ${expected.caret.line + 1} at ${expected.caret.offset}`);
    }

    // 7: a mark at its line's size.
    for (const line of editor.view.dom.querySelectorAll(':scope > .line')) {
      const mark = line.querySelector(':scope > .line-mark');
      const text = line.querySelector(':scope > .line-text');
      if (!mark || !text || getComputedStyle(mark).display === 'none') continue;
      const a = getComputedStyle(mark);
      const b = getComputedStyle(text);
      if (a.fontSize !== b.fontSize || a.fontWeight !== b.fontWeight) fail(8, `a ${line.dataset.kind} line's mark is ${a.fontSize}/${a.fontWeight}, the line ${b.fontSize}/${b.fontWeight}`);
    }

    // 8: the numbers drawn.
    const ruled = numbers(now.map(l => l.settings));
    [...editor.view.dom.querySelectorAll(':scope > *')].forEach((dom, i) => {
      const drawn = dom.querySelector(':scope > .line-mark > .line-number')?.textContent || '';
      const rule = ruled[i] == null ? '' : `${ruled[i]}.`;
      if (drawn !== rule) fail(9, `line ${i + 1} shows "${drawn}", the rules give "${rule}"`);
    });

    // 5: saved and opened again.
    const json = editor.getJSON();
    const reopened = linesForStored(storedFromLines(json));
    // A space at the end of a line is not kept by HTML read back, in today's
    // editor as in this one; everything else is.
    // A list's own start is kept only where it changes a number
    // (noteLines.js), so numbers are compared, not starts.
    const trimmed = lines => {
      const shownNumbers = numbers(lines.map(l => l.settings));
      return lines.map((l, i) => ({ settings: { ...l.settings, start: shownNumbers[i] }, text: l.text.replace(/ +$/, '') }));
    };
    if (!reopened.doc) fail(5, `saved, it no longer opens as lines: ${reopened.declined}`);
    else {
      const again = linesOf(editor.schema.nodeFromJSON(reopened.doc));
      if (JSON.stringify(trimmed(again)) !== JSON.stringify(trimmed(now))) fail(5, `saved and opened again: ${show(again)}`);
    }

    // 4: undo.
    if (expected.outcome !== 'refused') {
      undoKey(editor.view);
      await frame();
      const once = linesOf(m.component.editorForLab().state.doc);
      // The marker gives itself back as typed before it goes (rule 8 of the
      // line model: one undo gives back what was typed, then removes it).
      if (expected.outcome === 'applies' && !once.some(l => l.text.includes(marker.typed.trimEnd()))) {
        fail(4, `one undo: ${show(once)}, expected the marker back as typed`);
      }
    }
    let back = linesOf(m.component.editorForLab().state.doc);
    for (let i = 0; i < 3 && JSON.stringify(back) !== JSON.stringify(start); i++) {
      undoKey(m.component.editorForLab().view);
      await frame();
      back = linesOf(m.component.editorForLab().state.doc);
    }
    if (JSON.stringify(back) !== JSON.stringify(start)) fail(4, `undo ends at ${show(back)}, started at ${show(start)}`);
  } catch (error) {
    fail(0, `${error?.message || error}\n${(error?.stack || '').split('\n').slice(0, 4).join('\n')}`);
  }
  const destroy = () => m?.destroy();
  if (!slow) destroy();
  return { pass: broken.length === 0, broken, destroy };
}
