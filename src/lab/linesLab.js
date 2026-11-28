/**
 * The lab's checks on the line editor (the line model, Task 5): the fixture
 * notes opened as lines, every mark measured against its line (rule 5: a
 * numbered heading's number is the heading's size), and how long a thousand
 * lines take to open. Staging and dev builds only, as the whole lab.
 */
import { Editor } from '@tiptap/core';
import { lineExtensions } from '../editor/lineExtensions.js';
import { linesFrom } from '../utils/noteLines.js';
import fixtures from '../../test/fixtures/nestedNotes.json';

export const LINE_NOTES = Object.keys(fixtures.notes).filter(name => !(name in fixtures.declines));

export function mountLines(target, doc) {
  const element = document.createElement('div');
  element.className = 'tiptap-wrap';
  target.replaceChildren(element);
  const editor = new Editor({
    element,
    extensions: lineExtensions({ placeholder: 'Write here…' }),
    content: doc,
    editorProps: { attributes: { class: 'tiptap-inner' } }
  });
  return { editor, destroy: () => editor.destroy() };
}

/** Every drawn mark whose size is not its line's, in every fixture note. */
export async function checkMarkSizes(target) {
  const broken = [];
  let marks = 0;
  for (const name of LINE_NOTES) {
    const m = mountLines(target, linesFrom(fixtures.notes[name]).doc);
    await new Promise(requestAnimationFrame);
    for (const line of target.querySelectorAll('.line')) {
      const mark = line.querySelector(':scope > .line-mark');
      const text = line.querySelector(':scope > .line-text');
      if (!mark || !text || getComputedStyle(mark).display === 'none') continue;
      marks += 1;
      const a = getComputedStyle(mark);
      const b = getComputedStyle(text);
      if (a.fontSize !== b.fontSize || a.fontWeight !== b.fontWeight) {
        broken.push(`${name}: ${line.dataset.kind} ${line.dataset.list} mark ${a.fontSize}/${a.fontWeight}, line ${b.fontSize}/${b.fontWeight}`);
      }
    }
    m.destroy();
  }
  return { marks, broken };
}

/** A note of `count` lines (ten to a part): headings, lists two deep, arrows, writing. */
export function longNote(count = 1000) {
  const p = text => ({ type: 'paragraph', content: [{ type: 'text', text }] });
  const content = [];
  for (let i = 0; i < count / 10; i++) {
    content.push({ type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: `Part ${i}` }] });
    content.push(p('The quick brown fox jumps over the lazy dog while the calendar keeps time.'));
    content.push({
      type: 'orderedList', attrs: { start: 1, type: null },
      content: [0, 1, 2].map(k => ({ type: 'listItem', content: [p(`Item ${k}`), { type: 'bulletList', content: [{ type: 'listItem', content: [p('Under it')] }] }] }))
    });
    content.push({ type: 'details', attrs: { open: i % 2 === 0 }, content: [{ type: 'detailsSummary', content: [{ type: 'text', text: 'Fold' }] }, { type: 'detailsContent', content: [p('Inside')] }] });
  }
  return { type: 'doc', content };
}

/** Milliseconds to turn a long note into lines and open it. */
export async function timeLongNote(target, count = 1000) {
  const nested = longNote(count);
  const t0 = performance.now();
  const { doc } = linesFrom(nested);
  const t1 = performance.now();
  const m = mountLines(target, doc);
  const t2 = performance.now();
  await new Promise(requestAnimationFrame);
  const t3 = performance.now();
  const lines = m.editor.state.doc.childCount;
  m.destroy();
  return { lines, convert: Math.round(t1 - t0), open: Math.round(t2 - t1), firstFrame: Math.round(t3 - t2) };
}
