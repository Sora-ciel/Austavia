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
  return out;
}
