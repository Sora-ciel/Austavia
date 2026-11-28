/**
 * Running one square of the markdown lab: a fresh real editor set up as the
 * place, the marker typed into it, and the seven rules of
 * docs/superpowers/specs/2026-11-27-markdown-lab-design.md measured.
 *
 * Staging and dev builds only (main.js). What each square should give is
 * decided in utils/markdownCombos.js; this is the checking that the editor
 * actually does it -- "a test on the deciding is not a test on the
 * behaviour" (CLAUDE.md).
 */
import { mount, unmount, tick } from 'svelte';
import { TextSelection } from '@tiptap/pm/state';
import LabEditor from './LabEditor.svelte';
import { forgetTextHistory, initTextHistory } from '../utils/textHistory.js';
import { CARET, LAB_PICTURE, INDENTING_KINDS, containsShape } from '../utils/markdownCombos.js';

const frame = () => new Promise(r => requestAnimationFrame(() => r()));
const wait = ms => new Promise(r => setTimeout(r, ms));
/** Longer than the editor's update coalescing, so history has heard it all. */
const SETTLE_MS = 120;
const EDGE_SLACK_PX = 0.5;

let picture = null;
function labPicture() {
  if (picture) return picture;
  const c = document.createElement('canvas');
  c.width = 60; c.height = 40;
  const g = c.getContext('2d');
  g.fillStyle = '#4a8'; g.fillRect(0, 0, 60, 40);
  return (picture = c.toDataURL());
}

let counter = 0;
/** A real TipTapEditor in `target`, set to `html`. */
export async function mountEditor(target, html, { lines = false } = {}) {
  const historyKey = `markdown-lab-${++counter}`;
  const component = mount(LabEditor, { target, props: { content: html, historyKey, lines } });
  await tick();
  await frame();
  const editor = component.editorForLab();
  return { editor, historyKey, component, destroy: () => unmount(component) };
}

// Text with nothing between blocks: the editor's own empty last line and the
// breaks between blocks are not what a marker should change.
const textOf = (doc, from, to) => doc.textBetween(from, to, '', '');

/**
 * Puts the caret where the place's mark is, then removes the mark. Done in
 * the editor rather than by parsing the HTML apart from it: a space before
 * the caret at the end of a line is dropped when HTML is read, and the caret
 * would land a character too far, on the next line. The history is then
 * started from what is on screen, so undo cannot step back to the mark.
 */
function placeCaret(m) {
  const { editor } = m;
  let caret = null;
  editor.state.doc.descendants((node, pos) => {
    if (caret === null && node.isText && node.text.includes(CARET)) caret = pos + node.text.indexOf(CARET);
  });
  if (caret === null) return null;
  const tr = editor.state.tr.delete(caret, caret + CARET.length);
  tr.setSelection(TextSelection.create(tr.doc, caret));
  editor.view.dispatch(tr);
  forgetTextHistory(m.historyKey);
  initTextHistory(m.historyKey, editor.getHTML());
  return caret;
}

/**
 * Left edge of the line the position is in: where the line's box starts its
 * content. A block that moves right moves this; a pill of inline code or a
 * divider at the start of the line does not, and is not a move.
 */
function lineLeft(view, pos) {
  const $pos = view.state.doc.resolve(Math.min(pos, view.state.doc.content.size));
  const dom = view.nodeDOM($pos.before($pos.depth));
  if (!(dom instanceof Element)) return view.coordsAtPos($pos.start($pos.depth)).left;
  const style = getComputedStyle(dom);
  return dom.getBoundingClientRect().left + parseFloat(style.borderLeftWidth || 0) + parseFloat(style.paddingLeft || 0);
}

/** Wrappers along the expected shape's chain, outermost first, and the line. */
function chainOf(shape) {
  const types = [];
  for (let node = shape?.content?.[0]; node; node = node.content?.[0]) types.push(node.type);
  return types;
}

const INDENT_FIXTURES = {
  bulletList: '<ul><li><p>x</p></li></ul>',
  orderedList: '<ol><li><p>x</p></li></ol>',
  taskList: '<ul data-type="taskList"><li data-type="taskItem" data-checked="false"><p>x</p></li></ul>',
  blockquote: '<blockquote><p>x</p></blockquote>',
  codeBlock: '<pre><code>x</code></pre>',
  details: '<details open data-austavia-node="details"><summary>x</summary><div data-type="detailsContent"><p>y</p></div></details>'
};

/** How far each indenting kind moves writing, measured once in this browser. */
export async function measureIndents(target) {
  const plain = await mountEditor(target, '<p>x</p>');
  const base = lineLeft(plain.editor.view, 1);
  plain.destroy();
  const indents = {};
  for (const [kind, html] of Object.entries(INDENT_FIXTURES)) {
    const m = await mountEditor(target, html);
    let pos = null;
    m.editor.state.doc.descendants((n, p) => { if (pos === null && n.isText) pos = p; });
    indents[kind] = +(lineLeft(m.editor.view, pos) - base).toFixed(1);
    m.destroy();
  }
  return { base, indents };
}

const indentOf = (types, indents) =>
  types.reduce((sum, t) => sum + (indents[t] ?? 0), 0);

/** Types `text` one character at a time through the editor's text input. */
export async function typeInto(view, text, { slow = false } = {}) {
  for (const ch of text) {
    const { from, to } = view.state.selection;
    const handled = view.someProp('handleTextInput', f => f(view, from, to, ch, () => view.state.tr.insertText(ch, from, to)));
    if (!handled) view.dispatch(view.state.tr.insertText(ch, from, to));
    if (slow) await wait(300);
  }
}

export function undoKey(view) {
  view.dom.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true, cancelable: true }));
}

/**
 * Node types only, text dropped entirely: what a refused square must not
 * change. Text is checked on its own (rule 1); counting text nodes here made
 * characters typed after a divider look like a new part of the line.
 */
function skeleton(json) {
  if (!json || typeof json !== 'object') return json;
  return { type: json.type, content: (json.content || []).filter(c => c.type !== 'text').map(skeleton) };
}

/**
 * Runs one square. `target` is where the editors are mounted (visible, so
 * they can be measured); `measures` comes from measureIndents.
 */
export async function runSquare(square, { target, measures, slow = false, type = null }) {
  const { place, marker, expected } = square;
  const broken = [];
  const fail = (rule, found) => broken.push({ rule, found });
  const html = place.html.split(LAB_PICTURE).join(labPicture());

  const m = await mountEditor(target, html);
  const { editor } = m;
  const view = editor.view;
  try {
    editor.commands.focus();
    const caret = placeCaret(m);
    if (caret === null) { fail(0, 'the place has no caret'); return { square, pass: false, broken }; }
    await frame();

    const before = view.state.doc;
    const textBeforeCaret = textOf(before, 0, caret);
    const textAfterCaret = textOf(before, caret, before.content.size);
    const leftBefore = lineLeft(view, caret);
    const placeChain = place.path.concat(place.block === 'codeBlock' ? ['codeBlock'] : []);
    const leftExpectedBefore = measures.base + indentOf(placeChain, measures.indents);
    if (Math.abs(leftBefore - leftExpectedBefore) > EDGE_SLACK_PX) {
      fail(3, `before typing, the line already sits ${(leftBefore - leftExpectedBefore).toFixed(1)}px off where its kind puts it`);
    }

    // `type` lets something outside type it instead -- the headless runner
    // pressing real keys, to catch where they and the text-input path differ.
    if (type) await type(marker.typed);
    else await typeInto(view, marker.typed, { slow });
    await frame(); await frame();
    const after = view.state.doc;
    const json = editor.getJSON();
    const refused = expected.outcome === 'refused';
    const word = ['bold', 'italic', 'strike', 'code'].includes(marker.kind) ? marker.typed.replace(/[*~`]/g, '') : '';

    // 1. The marker goes (or, refused, stays exactly as typed).
    const wantText = refused ? textBeforeCaret + marker.typed + textAfterCaret : textBeforeCaret + word + textAfterCaret;
    const gotText = textOf(after, 0, after.content.size);
    if (gotText !== wantText) fail(refused ? 7 : 1, `text is ${JSON.stringify(gotText)}, wanted ${JSON.stringify(wantText)}`);

    // 2. The right thing appears (refused: nothing but the characters changed).
    if (refused) {
      if (JSON.stringify(skeleton(json)) !== JSON.stringify(skeleton(before.toJSON()))) fail(7, 'the document changed shape');
    } else if (!containsShape(json, expected.shape)) {
      fail(2, `missing ${JSON.stringify(expected.shape)}`);
    }

    // 3. The writing stays put, or moves by exactly its kind's indent.
    const sel = view.state.selection;
    const leftAfter = lineLeft(view, sel.from);
    let leftWanted = leftBefore;
    if (!refused && marker.kind !== 'separator' && !(marker.kind in { bold: 1, italic: 1, strike: 1, code: 1 })) {
      leftWanted = measures.base + indentOf(chainOf(expected.shape), measures.indents);
    }
    if (Math.abs(leftAfter - leftWanted) > EDGE_SLACK_PX) {
      fail(3, `writing moved to ${(leftAfter - measures.base).toFixed(1)}px from the margin, wanted ${(leftWanted - measures.base).toFixed(1)}px${INDENTING_KINDS.has(marker.kind) ? ` (${marker.kind})` : ''}`);
    }

    // 6. The caret is where the next letter goes.
    const wantBeforeCaret = refused ? textBeforeCaret + marker.typed : textBeforeCaret + word;
    const gotBeforeCaret = textOf(after, 0, sel.from);
    if (!sel.empty || gotBeforeCaret !== wantBeforeCaret) {
      fail(6, `caret after ${JSON.stringify(gotBeforeCaret.slice(-12))}, wanted after ${JSON.stringify(wantBeforeCaret.slice(-12))}`);
    }

    // 5. It survives a save: read into a fresh editor, the same shape and
    // the same writing. A space at the very end of a line is dropped when
    // HTML is read, everywhere and always; that is not this square's doing.
    const saved = editor.getHTML();
    const reopened = await mountEditor(target, saved);
    const back = reopened.editor.state.doc;
    reopened.destroy();
    const words = d => { const out = []; d.descendants(n => { if (n.isTextblock) out.push(n.textContent.replace(/\s+$/, '')); }); return out.join('|'); };
    if (JSON.stringify(skeleton(back.toJSON())) !== JSON.stringify(skeleton(after.toJSON()))) fail(5, `reopened in another shape: ${saved.slice(0, 140)}`);
    else if (words(back) !== words(after)) fail(5, `reopened with other writing: ${words(back).slice(0, 80)}`);

    // 4. Undo goes back: first to the typed characters, then to the place.
    if (!refused) {
      await wait(SETTLE_MS);
      undoKey(view);
      await frame();
      const once = textOf(view.state.doc, 0, view.state.doc.content.size);
      const wantOnce = textBeforeCaret + marker.typed + textAfterCaret;
      if (once !== wantOnce) {
        fail(4, `one undo gave ${JSON.stringify(once)}, wanted ${JSON.stringify(wantOnce)}`);
      } else {
        undoKey(view);
        await frame();
        const twice = textOf(view.state.doc, 0, view.state.doc.content.size);
        if (twice !== textBeforeCaret + textAfterCaret) fail(4, `two undos gave ${JSON.stringify(twice)}`);
      }
    }
  } catch (err) {
    // Where it came from too: a crash only one engine has is found by its trail.
    fail(0, `crashed: ${err?.message || err} @ ${(err?.stack || '').split('\n').slice(0, 8).map(l => l.trim()).join(' | ')}`);
  } finally {
    if (!slow) m.destroy();
  }
  return { square, pass: broken.length === 0, broken, destroy: slow ? m.destroy : null };
}
