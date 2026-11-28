/**
 * The markdown lab's second part (asked 2026-11-27, stage 4): what the editor
 * makes of a note stored as markdown, of markdown text pasted in, and what
 * copying gives -- so the markdown package can be replaced and the results
 * compared with test/fixtures/legacyMarkdown.json, recorded with the old one.
 * Staging and dev builds only.
 */
import { Slice } from '@tiptap/pm/model';
import { mountEditor } from './labRun.js';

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
