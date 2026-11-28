/**
 * The line editor inside the real editor component (the line model, Task 6):
 * a note opened as lines is not an edit; what it saves, today's editor reads
 * as the same lines; a note lines cannot hold opens in today's editor
 * unchanged, also when it arrives later; a paste keeps every word; undo
 * gives back the lines before; Enter, Tab and Backspace do what the rules
 * say. Each returns the problems it found.
 */
import { tick } from 'svelte';
import { getSchema, getHTMLFromFragment } from '@tiptap/core';
import { Node as PMNode } from '@tiptap/pm/model';
import { nestedExtensions } from '../editor/nestedExtensions.js';
import { storedFromLines } from '../editor/lineStorage.js';
import { linesFrom, sameLines } from '../utils/noteLines.js';
import { mountEditor, undoKey, typeInto } from './labRun.js';
import fixtures from '../../test/fixtures/nestedNotes.json';

const frame = () => new Promise(r => requestAnimationFrame(() => r()));
// (keys: runKeyChecks below)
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
  const problems = { openQuietly: [], todayReadsIt: [], declinedUnchanged: [], arrivesDeclined: [], paste: [], undo: [], keys: [] };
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

  problems.keys = await runKeyChecks(target);
  return problems;
}

const press = (view, key, shiftKey = false) =>
  view.dom.dispatchEvent(new KeyboardEvent('keydown', { key, shiftKey, bubbles: true, cancelable: true }));
const settingsShown = editor => {
  const out = [];
  editor.state.doc.forEach(n => out.push(`${n.attrs.kind}/${n.attrs.list}/${n.attrs.level}${n.attrs.arrow !== 'none' ? '/' + n.attrs.arrow : ''}:${n.textContent}`));
  return out.join(' | ');
};

/**
 * Enter, Tab and Backspace carried out in the real editor, as lineRules.js
 * decides them -- a decision nothing carries out is a comment with a test
 * suite (CLAUDE.md).
 */
async function runKeyChecks(target) {
  const problems = [];
  const cases = [
    { name: 'Enter on a bullet line makes a bullet line', lines: [['bullet', 0, 'a‸']], keys: [['Enter']], want: 'plain/bullet/0:a | plain/bullet/0:' },
    { name: 'Enter on an empty indented bullet line moves it out one level', lines: [['bullet', 0, 'a'], ['bullet', 1, '‸']], keys: [['Enter']], want: 'plain/bullet/0:a | plain/bullet/0:' },
    { name: 'Enter on an empty bullet line at level 0 makes it plain', lines: [['bullet', 0, 'a'], ['bullet', 0, '‸']], keys: [['Enter']], want: 'plain/bullet/0:a | plain/none/0:' },
    { name: 'Tab moves a list line in, Shift+Tab out', lines: [['bullet', 0, 'a'], ['bullet', 0, '‸b']], keys: [['Tab']], want: 'plain/bullet/0:a | plain/bullet/1:b' },
    { name: 'Shift+Tab moves a list line out', lines: [['bullet', 0, 'a'], ['bullet', 1, '‸b']], keys: [['Tab', true]], want: 'plain/bullet/0:a | plain/bullet/0:b' },
    { name: 'Tab cannot put the first line of a list deeper than anything holds', lines: [['none', 0, 'x'], ['bullet', 0, '‸b']], keys: [['Tab']], want: 'plain/none/0:x | plain/bullet/0:b' },
    { name: 'Backspace at the start of a bullet line keeps it under the item above', lines: [['bullet', 0, 'a'], ['bullet', 0, '‸b']], keys: [['Backspace']], want: 'plain/bullet/0:a | plain/continues/0:b' },
    { name: 'Backspace again joins it to the line above', lines: [['bullet', 0, 'a'], ['continues', 0, '‸b']], keys: [['Backspace'], ['Backspace']], want: 'plain/bullet/0:ab' },
    { name: 'Enter on an arrow title makes the first line inside it', lines: [['arrow', 0, 'T‸'], ['none', 1, 'in']], keys: [['Enter']], want: 'plain/none/0/open:T | plain/none/1: | plain/none/1:in' },
    { name: '". " on an arrow title lets out what it held', lines: [['arrow', 0, '‸T'], ['none', 1, 'in']], type: '. ', want: 'plain/none/0:T | plain/none/0:in' },
    { name: 'an arrow made with ">> " has a line to write in', lines: [['none', 0, '‸T']], type: '>> ', want: 'plain/none/0/open:T | plain/none/1:' },
    { name: 'a numbered list goes on counting after Enter', lines: [['numbered', 0, 'a‸']], keys: [['Enter']], want: 'plain/numbered/0:a | plain/numbered/0:' }
  ];
  for (const c of cases) {
    const content = c.lines.map(([list, level, text]) => ({
      type: 'line',
      attrs: { kind: 'plain', list: list === 'arrow' ? 'none' : list, level, checked: false, start: null, arrow: list === 'arrow' ? 'open' : 'none' },
      content: [{ type: 'text', text }]
    }));
    const m = await mountEditor(target, storedFromLines({ type: 'doc', content }), { lines: true });
    await wait(100);
    let caret = null;
    m.editor.state.doc.descendants((node, pos) => { if (caret === null && node.isText && node.text.includes('‸')) caret = pos + node.text.indexOf('‸'); });
    m.editor.chain().focus().command(({ tr }) => { tr.delete(caret, caret + 1); return true; }).setTextSelection(caret).run();
    if (c.type) await typeInto(m.editor.view, c.type);
    for (const [key, shift] of c.keys || []) {
      press(m.editor.view, key, shift);
      await frame();
    }
    await wait(100);
    const got = settingsShown(m.component.editorForLab());
    if (got !== c.want) problems.push(`${c.name}: ${got} (expected ${c.want})`);
    m.destroy();
    target.replaceChildren();
  }
  return problems;
}
