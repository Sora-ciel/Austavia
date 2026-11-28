/**
 * The line editor inside the real editor component (the line model, Task 6):
 * a note opened as lines is not an edit; what it saves, today's editor reads
 * as the same lines; a note lines cannot hold opens in today's editor
 * unchanged, also when it arrives later; a paste keeps every word; undo
 * gives back the lines before. Each returns the problems it found.
 */
import { tick } from 'svelte';
import { getSchema, getHTMLFromFragment } from '@tiptap/core';
import { Node as PMNode } from '@tiptap/pm/model';
import { nestedExtensions } from '../editor/nestedExtensions.js';
import { storedFromLines } from '../editor/lineStorage.js';
import { linesFrom, sameLines } from '../utils/noteLines.js';
import { mountEditor, undoKey } from './labRun.js';
import fixtures from '../../test/fixtures/nestedNotes.json';

const frame = () => new Promise(r => requestAnimationFrame(() => r()));
const wait = ms => new Promise(r => setTimeout(r, ms));
let schema = null;
/** A fixture as the HTML today's editor stores it. */
export function storedHtml(name) {
  schema = schema || getSchema(nestedExtensions());
  return getHTMLFromFragment(PMNode.fromJSON(schema, fixtures.notes[name]).content, schema);
}

const isLines = editor => Boolean(editor.schema.nodes.line);
// Today's editor adds an empty last line after a final list, quote or code
// (its trailing node) -- its own, not something the note carried.
const withoutTrailing = html => html.replace(/<p><\/p>$/, '');
const withoutTrailingLine = doc => {
  const content = [...(doc.content || [])];
  const last = content[content.length - 1];
  if (content.length > 1 && last?.type === 'paragraph' && !last.content) content.pop();
  return { ...doc, content };
};
const textsOf = node => [...node.childNodes].flatMap(child => (child.nodeType === 3 ? [child.data] : textsOf(child)));
const wordsOf = doc => doc.textBetween(0, doc.content.size, ' ', ' ').replace(/\s+/g, ' ').trim();

export async function runLineChecks(target) {
  const problems = { openQuietly: [], todayReadsIt: [], declinedUnchanged: [], arrivesDeclined: [], paste: [], undo: [] };
  const names = Object.keys(fixtures.notes);

  for (const name of names) {
    const html = storedHtml(name);
    const declines = name in fixtures.declines;
    const m = await mountEditor(target, html, { lines: true });
    await wait(150);
    if (m.component.changesForLab() !== 0) problems.openQuietly.push(`${name}: opening sent ${m.component.changesForLab()} change(s)`);
    if (declines) {
      if (isLines(m.editor)) problems.declinedUnchanged.push(`${name}: opened as lines`);
      else if (withoutTrailing(m.editor.getHTML()) !== html) problems.declinedUnchanged.push(`${name}: opened changed`);
    } else if (!isLines(m.editor)) {
      problems.openQuietly.push(`${name}: opened in today's editor`);
    } else {
      // Saved by lines, read by today's editor: the same lines.
      const saved = storedFromLines(m.editor.getJSON());
      const today = await mountEditor(target.appendChild(document.createElement('div')), saved);
      const read = [today.editor.getJSON(), withoutTrailingLine(today.editor.getJSON())].map(linesFrom);
      const back = read.find(r => r.doc && sameLines(r.doc, m.editor.getJSON())) || read[0];
      if (!back.doc || !sameLines(back.doc, m.editor.getJSON())) problems.todayReadsIt.push(`${name}: today's editor reads ${back.declined || 'other lines'}`);
      today.destroy();
    }
    m.destroy();
    target.replaceChildren();
  }

  // Writing lines cannot hold, arriving at a note open as lines.
  {
    const m = await mountEditor(target, storedHtml('secondParagraph'), { lines: true });
    await wait(150);
    const html = storedHtml('headingInQuote');
    m.component.arriveForLab(html);
    await tick();
    await wait(150);
    const editor = m.component.editorForLab();
    if (isLines(editor)) problems.arrivesDeclined.push('still the line editor');
    else if (withoutTrailing(editor.getHTML()) !== html) problems.arrivesDeclined.push(`shows ${editor.getHTML()}`);
    if (m.component.changesForLab() !== 0) problems.arrivesDeclined.push(`sent ${m.component.changesForLab()} change(s)`);
    if (target.querySelectorAll('.tiptap-inner').length !== 1) problems.arrivesDeclined.push(`${target.querySelectorAll('.tiptap-inner').length} editors on screen`);
    m.destroy();
    target.replaceChildren();
  }

  // Pasting today's HTML, including what lines cannot hold.
  for (const name of ['nestedThreeDeep', 'headingInQuote', 'detailsOpen']) {
    const m = await mountEditor(target, '<p>Before</p>', { lines: true });
    m.editor.commands.focus('end');
    const html = storedHtml(name);
    const probe = document.createElement('div');
    probe.innerHTML = html;
    m.editor.view.pasteHTML(html);
    await wait(150);
    for (const word of textsOf(probe).join(' ').split(/\s+/).filter(Boolean)) {
      if (!wordsOf(m.editor.state.doc).includes(word)) problems.paste.push(`${name}: "${word}" lost`);
    }
    if (!isLines(m.editor)) problems.paste.push(`${name}: not the line editor`);
    m.destroy();
    target.replaceChildren();
  }

  // Undo after writing in a line.
  {
    const m = await mountEditor(target, storedHtml('nestedThreeDeep'), { lines: true });
    await wait(150);
    const before = m.editor.getJSON();
    m.editor.commands.focus('end');
    m.editor.commands.insertContent('more');
    await wait(150);
    undoKey(m.editor.view);
    await frame();
    await wait(150);
    const now = m.component.editorForLab().getJSON();
    if (!sameLines(before, now)) problems.undo.push(`undo gave ${JSON.stringify(now).slice(0, 300)}`);
    m.destroy();
    target.replaceChildren();
  }

  return problems;
}
