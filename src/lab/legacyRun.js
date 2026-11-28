/**
 * The markdown lab's second part (asked 2026-11-27, stage 4): what the editor
 * makes of a note stored as markdown, of markdown text pasted in, and what
 * copying gives -- so the markdown package can be replaced and the results
 * compared with test/fixtures/legacyMarkdown.json, recorded with the old one.
 * Staging and dev builds only.
 */
import { Slice } from '@tiptap/pm/model';
import { mount, unmount } from 'svelte';
import TipTapEditor from '../components/TipTapEditor.svelte';
import { mountEditor, typeInto, undoKey } from './labRun.js';

const frame = () => new Promise(r => requestAnimationFrame(() => r()));

export async function runLegacy(fixtures, target) {
  const out = { notes: {}, pastes: {}, copies: {} };
  for (const note of fixtures.notes) {
    const m = await mountEditor(target, note.markdown);
    out.notes[note.id] = m.editor.getHTML();
    m.destroy();
  }
  for (const paste of fixtures.pastes) {
    const m = await mountEditor(target, '<p></p>');
    m.editor.commands.focus('end');
    m.editor.view.pasteText(paste.text);
    await frame();
    out.pastes[paste.id] = m.editor.getHTML();
    m.destroy();
  }
  for (const copy of fixtures.copies) {
    const m = await mountEditor(target, copy.html);
    const { view } = m.editor;
    const slice = new Slice(view.state.doc.content, 0, 0);
    out.copies[copy.id] = view.someProp('clipboardTextSerializer', f => f(slice, view))
      ?? view.state.doc.textBetween(0, view.state.doc.content.size, '\n\n');
    m.destroy();
  }
  out.arrow = await arrowRemembers(target);
  out.undoAfterWord = await undoAfterWord(target);
  out.openQuietly = await openQuietly(target);
  return out;
}

const ARROW = (open) => `<details${open ? ' open' : ''} data-austavia-node="details"><summary>Title</summary><div data-type="detailsContent"><p>Inside</p></div></details>`;

/**
 * Asked 2026-11-27: an arrow's open or closed state is saved in the note, so
 * every device shows it the same. Closed with its own button, then the note
 * read back into a fresh editor: it must open closed, its writing hidden.
 * Returns the problems found; an empty list holds.
 */
async function arrowRemembers(target) {
  const problems = [];
  const m = await mountEditor(target, ARROW(true));
  await frame(); await frame();
  const open = m.editor.view.dom.querySelector('[data-type="details"]');
  if (!open?.classList.contains('is-open')) problems.push('an arrow saved open did not open');
  open?.querySelector(':scope > button')?.click();
  await frame();
  const saved = m.editor.getHTML();
  m.destroy();
  if (/<details[^>]*\sopen/.test(saved)) problems.push(`closed with its button, the note still says open: ${saved.slice(0, 80)}`);

  const back = await mountEditor(target, saved);
  await frame(); await frame();
  const closed = back.editor.view.dom.querySelector('[data-type="details"]');
  if (closed?.classList.contains('is-open')) problems.push('read back, the closed arrow opened');
  if (!closed?.querySelector('[data-type="detailsContent"]')?.hidden) problems.push('read back closed, its writing is not hidden');
  back.destroy();
  return problems;
}

/**
 * Asked 2026-11-27: after a shortcut, one undo gives back what was typed.
 * And writing on straight after it is its own step (found by the final
 * review): "# Hello" typed without a pause, one undo takes "Hello", the
 * next gives back "# " as text, the next the empty line.
 */
async function undoAfterWord(target) {
  const problems = [];
  const m = await mountEditor(target, '<p></p>');
  const { view } = m.editor;
  m.editor.commands.focus('end');
  await typeInto(view, '# Hello');
  await frame(); await frame();
  await new Promise(r => setTimeout(r, 120));
  const text = () => view.state.doc.textContent;
  const heading = () => view.state.doc.firstChild?.type.name === 'heading';
  undoKey(view); await frame();
  if (!(heading() && text() === '')) problems.push(`one undo gave ${heading() ? 'a heading' : 'a line'} "${text()}", wanted an empty heading`);
  undoKey(view); await frame();
  if (text().replace(/\s+$/, '') !== '#' || heading()) problems.push(`two undos gave "${text()}", wanted "# " as text`);
  m.destroy();
  return problems;
}

/**
 * Opening an old note stored as markdown is not an edit: the editor reads
 * it without telling whoever holds it that it changed, or every old note
 * would be saved and synced the moment it was looked at (stage 4, 2026-11-27).
 */
async function openQuietly(target) {
  let changes = 0;
  const c = mount(TipTapEditor, { target, props: { content: '# Old note\n\n- one\n- two', historyKey: 'markdown-lab-quiet' }, events: { change: () => { changes += 1; } } });
  await new Promise(r => setTimeout(r, 400));
  unmount(c);
  return changes ? [`opening it sent ${changes} change(s)`] : [];
}
