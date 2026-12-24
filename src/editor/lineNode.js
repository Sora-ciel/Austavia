/**
 * The line: every line of a note is one of these, with the settings of
 * utils/lineRules.js (kind, list, level, checked, start, arrow). The line
 * model, decided with Sora 2026-11-28; design in
 * docs/superpowers/specs/2026-11-28-line-model-design.md.
 *
 * Its mark -- a bullet, a number, a checkbox, an arrow -- is drawn inside the
 * line, so it takes the line's own size and weight (rule 5: a numbered
 * heading's number is the heading's size). The number itself comes from
 * `numbers()` through a decoration (lineExtensions.js), never from the
 * browser's list counting, which is what made it the list's size before.
 *
 * Nothing here is ever stored: saving goes through utils/noteLines.js's
 * `nestedFrom`, into today's HTML. `parseHTML` reads the future stored form
 * (`<p data-line="heading1" data-list="numbered" data-level="1">`), which
 * nothing writes yet -- readers before writers.
 */
import { Node as TipTapNode } from '@tiptap/core';
import { TextSelection } from '@tiptap/pm/state';
import { PLAIN, afterArrowPress } from '../utils/lineRules.js';

const KINDS = new Set(['plain', 'heading1', 'heading2', 'heading3', 'heading4', 'heading5', 'heading6', 'quote']);
const LISTS = new Set(['none', 'bullet', 'numbered', 'checkbox', 'continues']);
const ARROWS = new Set(['none', 'open', 'closed']);

const oneOf = (set, value, fallback) => (set.has(value) ? value : fallback);
const levelOf = value => Math.max(0, Math.min(12, Number.parseInt(value, 10) || 0));

/**
 * The settings every block of a lines document carries -- a line, and code,
 * a divider and a part from a newer version, which sit in lists and arrows
 * as lines do. Read from the future stored form; written for the view only.
 */
export function lineSettings({ kinds = KINDS } = {}) {
  return {
    kind: { default: PLAIN.kind, parseHTML: el => oneOf(kinds, el.getAttribute('data-line'), PLAIN.kind), renderHTML: () => ({}) },
    list: { default: PLAIN.list, parseHTML: el => oneOf(LISTS, el.getAttribute('data-list'), PLAIN.list), renderHTML: () => ({}) },
    level: { default: PLAIN.level, parseHTML: el => levelOf(el.getAttribute('data-level')), renderHTML: () => ({}) },
    checked: { default: PLAIN.checked, parseHTML: el => el.getAttribute('data-checked') === 'true', renderHTML: () => ({}) },
    start: {
      default: PLAIN.start,
      parseHTML: el => (el.hasAttribute('data-start') ? Number.parseInt(el.getAttribute('data-start'), 10) || 1 : null),
      renderHTML: () => ({})
    },
    arrow: { default: PLAIN.arrow, parseHTML: el => oneOf(ARROWS, el.getAttribute('data-arrow'), PLAIN.arrow), renderHTML: () => ({}) }
  };
}

/** The data attributes the view draws a block's settings from. */
export function settingsOnView(attrs) {
  return {
    class: 'line',
    'data-kind': attrs.kind,
    'data-list': attrs.list,
    'data-level': String(attrs.level || 0),
    'data-arrow': attrs.arrow,
    style: `--line-level: ${attrs.level || 0}`
  };
}

function changeAt(editor, getPos, change) {
  if (typeof getPos !== 'function' || !editor.isEditable) return;
  const pos = getPos();
  const node = typeof pos === 'number' ? editor.state.doc.nodeAt(pos) : null;
  if (!node) return;
  editor.view.dispatch(editor.state.tr.setNodeMarkup(pos, undefined, { ...node.attrs, ...change(node.attrs) }));
}

/**
 * A line's arrow pressed: it opens or closes, and a caret it would hide goes
 * to the title hiding it (lineRules.js, afterArrowPress), so the arrow is not
 * opened again at once to show the caret.
 */
function pressArrow(editor, getPos) {
  if (typeof getPos !== 'function' || !editor.isEditable) return;
  const pos = getPos();
  const { state } = editor;
  const node = typeof pos === 'number' ? state.doc.nodeAt(pos) : null;
  if (!node) return;
  const lines = [];
  state.doc.forEach(child => lines.push(child.attrs));
  const i = state.doc.resolve(pos).index(0);
  const caretLine = state.selection.$head.index(0);
  const decided = afterArrowPress(lines, i, caretLine);
  const tr = state.tr.setNodeMarkup(pos, undefined, { ...node.attrs, arrow: decided.arrow });
  if (decided.caretLine !== caretLine) {
    let end = 0;
    tr.doc.forEach((child, offset, j) => { if (j === decided.caretLine) end = offset + 1 + child.content.size; });
    tr.setSelection(TextSelection.create(tr.doc, end));
  }
  editor.view.dispatch(tr);
}

/**
 * How a block of a lines document is drawn: its mark (an arrow, a bullet, a
 * number, a checkbox) beside its writing, inside the line so it takes the
 * line's size. Lines and code (`code: true`) both.
 */
export function lineNodeView({ code = false } = {}) {
  return ({ node: first, getPos, editor, decorations: firstDecorations }) => {
    let node = first;
    const dom = document.createElement('div');
    const mark = document.createElement('span');
    mark.className = 'line-mark';
    mark.contentEditable = 'false';
    // Code keeps its writing in a <pre><code>, as today's does.
    const text = document.createElement(code ? 'pre' : 'div');
    text.className = 'line-text';
    const writing = code ? text.appendChild(document.createElement('code')) : text;
    dom.append(mark, text);

    let arrowButton = null;
    let listMark = null;
    let drawnList = null;
    let number = null;

    const draw = decorations => {
      const a = node.attrs;
      for (const [k, v] of Object.entries(settingsOnView(a))) {
        if (k === 'class') dom.classList.add(v);
        else if (k === 'style') dom.style.setProperty('--line-level', String(a.level || 0));
        else dom.setAttribute(k, v);
      }
      // The arrow, beside the line's own mark.
      if (a.arrow !== 'none' && !arrowButton) {
        arrowButton = document.createElement('button');
        arrowButton.type = 'button';
        arrowButton.className = 'line-arrow';
        arrowButton.tabIndex = -1;
        arrowButton.addEventListener('mousedown', event => {
          event.preventDefault();
          event.stopPropagation();
          pressArrow(editor, getPos);
        });
        mark.prepend(arrowButton);
      } else if (a.arrow === 'none' && arrowButton) {
        arrowButton.remove();
        arrowButton = null;
      }
      if (arrowButton) {
        arrowButton.classList.toggle('is-open', a.arrow === 'open');
        arrowButton.setAttribute('aria-label', a.arrow === 'open' ? 'Fold away' : 'Unfold');
      }
      // The list's mark: a checkbox is the app's own (app.css), a bullet
      // and a number are drawn in the line's font.
      if (drawnList !== a.list) {
        listMark?.remove();
        listMark = null;
        drawnList = a.list;
        if (a.list === 'checkbox') {
          listMark = document.createElement('input');
          listMark.type = 'checkbox';
          listMark.tabIndex = -1;
          listMark.addEventListener('mousedown', event => event.preventDefault());
          listMark.addEventListener('click', event => {
            event.preventDefault();
            changeAt(editor, getPos, attrs => ({ checked: !attrs.checked }));
          });
        } else if (a.list === 'bullet' || a.list === 'numbered') {
          listMark = document.createElement('span');
          listMark.className = a.list === 'bullet' ? 'line-bullet' : 'line-number';
        }
        if (listMark) mark.append(listMark);
      }
      if (listMark && a.list === 'checkbox') {
        listMark.checked = Boolean(a.checked);
        dom.setAttribute('data-checked', String(Boolean(a.checked)));
      }
      const shown = (decorations || []).find(d => d.spec?.lineNumber != null)?.spec.lineNumber ?? null;
      if (a.list === 'numbered' && shown !== number) {
        number = shown;
        listMark.textContent = number == null ? '' : `${number}.`;
      } else if (a.list !== 'numbered') {
        number = null;
      }
    };
    draw(firstDecorations);

    return {
      dom,
      contentDOM: writing,
      update(updated, decorations) {
        if (updated.type !== node.type) return false;
        node = updated;
        draw(decorations);
        return true;
      },
      // The mark is the view's own: clicks on it are not the editor's, and
      // what it changes in its own elements is not somebody typing.
      //
      // Only the mark's changes are ignored, not everything outside the
      // writing. A phone keyboard's Enter, carried out by the browser, copied
      // the writing's element beside it inside the line; ignored, the copies
      // stayed and split the line's width between them (reported 2026-12-24:
      // "changing new line on phone in single note mode seems to just ...
      // divide all the lines width"). That Enter is now taken before the
      // browser acts (lineInput.js, utils/phoneEnter.js); should anything
      // still put an element there, it is seen and drawn away.
      stopEvent: event => mark.contains(event.target),
      ignoreMutation: mutation => mutation.type !== 'selection' && mark.contains(mutation.target)
    };
  };
}

export const Line = /* @__PURE__ */ TipTapNode.create({
  name: 'line',
  group: 'block',
  content: 'inline*',
  // The first textblock in the schema: what a new line is.
  priority: 1000,

  addAttributes() {
    return lineSettings();
  },

  parseHTML() {
    return [{ tag: 'p[data-line]' }];
  },

  renderHTML({ node }) {
    return ['div', { ...settingsOnView(node.attrs), 'data-checked': String(Boolean(node.attrs.checked)) }, 0];
  },

  addNodeView() {
    return lineNodeView();
  }
});
