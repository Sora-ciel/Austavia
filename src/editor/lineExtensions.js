/**
 * The line editor's parts (the line model, 2026-11-28): one `line` node for
 * all writing, the few blocks that are not lines (code, a divider, a part
 * from a newer version) carrying the same settings, and the inline parts and
 * marks of today's editor (src/editor/nodes.js) unchanged.
 *
 * What the line model decides is in utils/lineRules.js; this draws it: the
 * number each numbered line shows (`numbers`, rule 6) and which lines a
 * closed arrow folds away, as decorations recomputed from the whole document
 * on every change -- absolute, never patched (CLAUDE.md).
 */
import { Node as TipTapNode, Extension } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import Placeholder from '@tiptap/extension-placeholder';
import { Plugin, PluginKey, TextSelection } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import { numbers, normaliseLevels, arrowsWithNothingInside, caretPastFold, PLAIN } from '../utils/lineRules.js';
import { Line, lineSettings, settingsOnView, lineNodeView } from './lineNode.js';
import { ResizableImage, InlineSeparator, KeptBlock, KeptInline } from './nodes.js';
import './lineView.css';

const LinesDocument = /* @__PURE__ */ TipTapNode.create({ name: 'doc', topNode: true, content: 'block+' });

// Code is one block holding several lines of text, the one kind that is not
// per line (the design's calls); nothing inside it is markdown.
const LineCode = /* @__PURE__ */ TipTapNode.create({
  name: 'codeBlock',
  group: 'block',
  content: 'text*',
  marks: '',
  code: true,
  defining: true,
  addAttributes() {
    return { ...lineSettings(), kind: { default: 'code', renderHTML: () => ({}) }, language: { default: null, renderHTML: () => ({}) } };
  },
  parseHTML() {
    return [{ tag: 'pre[data-line]', preserveWhitespace: 'full' }];
  },
  renderHTML({ node }) {
    return ['pre', settingsOnView(node.attrs), ['code', {}, 0]];
  },
  // Drawn as a line is, so code in a numbered list shows its number.
  addNodeView() {
    return lineNodeView({ code: true });
  }
});

const LineDivider = /* @__PURE__ */ TipTapNode.create({
  name: 'horizontalRule',
  group: 'block',
  atom: true,
  addAttributes() {
    return lineSettings();
  },
  parseHTML() {
    return [{ tag: 'hr[data-line]' }];
  },
  renderHTML({ node }) {
    return ['div', settingsOnView(node.attrs), ['hr']];
  }
});

const LineKeptBlock = /* @__PURE__ */ KeptBlock.extend({
  addAttributes() {
    return { ...this.parent?.(), ...lineSettings() };
  }
});

const linesKey = /* @__PURE__ */ new PluginKey('lineNumbersAndFolds');

/** The number each line shows and the lines a closed arrow hides. */
export function lineDecorations(doc) {
  const blocks = [];
  doc.forEach((node, offset) => blocks.push({ node, offset }));
  const shown = numbers(blocks.map(b => b.node.attrs));
  const decorations = [];
  let foldedBelow = null;
  blocks.forEach(({ node, offset }, i) => {
    const level = node.attrs.level || 0;
    const hidden = foldedBelow != null && level > foldedBelow;
    if (!hidden) foldedBelow = node.attrs.arrow === 'closed' ? level : null;
    if (hidden) decorations.push(Decoration.node(offset, offset + node.nodeSize, { class: 'line-folded' }));
    if (shown[i] != null) decorations.push(Decoration.node(offset, offset + node.nodeSize, {}, { lineNumber: shown[i] }));
  });
  return DecorationSet.create(doc, decorations);
}

const levelsKey = /* @__PURE__ */ new PluginKey('lineLevels');

/**
 * Levels worked out again from the whole note after every change
 * (lineRules.js, normaliseLevels): an arrow taken off lets out what it held,
 * a line moved deeper than anything above can hold comes back. And every
 * arrow holds a line (arrowsWithNothingInside), as it is stored.
 *
 * An arrow's title holds writing only, as it is stored (TipTap's
 * detailsSummary is text): a change that would put a picture, a divider or a
 * line break in one is not made, as today's editor does not make it.
 */
const titleHoldsOnlyWriting = doc => {
  let ok = true;
  doc.forEach(node => {
    if (ok && node.type.name === 'line' && node.attrs.arrow !== 'none') node.forEach(child => { if (!child.isText) ok = false; });
  });
  return ok;
};

function levelsPlugin() {
  return new Plugin({
    key: levelsKey,
    filterTransaction(tr, state) {
      return !tr.docChanged || titleHoldsOnlyWriting(tr.doc) || !titleHoldsOnlyWriting(state.doc);
    },
    appendTransaction(transactions, _old, state) {
      if (!transactions.some(tr => tr.docChanged)) return null;
      const nodes = [];
      state.doc.forEach((node, offset) => nodes.push({ node, offset }));
      const fixed = normaliseLevels(nodes.map(n => n.node.attrs));
      let tr = null;
      fixed.forEach((attrs, i) => {
        if (attrs === nodes[i].node.attrs) return;
        tr = tr || state.tr;
        tr.setNodeMarkup(nodes[i].offset, undefined, { ...nodes[i].node.attrs, ...attrs });
      });
      // From the end, so the positions before each stay where they were.
      for (const i of arrowsWithNothingInside(fixed).reverse()) {
        tr = tr || state.tr;
        const after = nodes[i].offset + nodes[i].node.nodeSize;
        tr.insert(after, state.schema.nodes.line.create({ ...PLAIN, level: (fixed[i].level || 0) + 1 }));
      }
      return tr && tr.setMeta('addToHistory', false);
    }
  });
}

const foldsKey = /* @__PURE__ */ new PluginKey('lineFolds');

/**
 * The caret is never where nobody can see it. It used to open the closed
 * arrow it landed in (2026-11-28); since 2026-12-19 a closed arrow opens only
 * when pressed (Sora: "keys skip it"), and the caret is moved past it instead
 * -- below it going down, onto its title going up (lineRules.js
 * caretPastFold).
 */
function foldsPlugin() {
  return new Plugin({
    key: foldsKey,
    appendTransaction(transactions, old, state) {
      if (!transactions.some(tr => tr.docChanged || tr.selectionSet)) return null;
      const lines = [];
      const offsets = [];
      state.doc.forEach((node, offset) => { lines.push(node.attrs); offsets.push(offset); });
      const at = state.selection.$head.index(0);
      const from = old.selection.$head.index(0);
      const to = caretPastFold(lines, at, { from });
      if (!to) return null;
      const node = state.doc.child(to.line);
      const pos = offsets[to.line] + 1 + (to.at === 'end' ? node.content.size : 0);
      return state.tr.setSelection(TextSelection.create(state.doc, pos)).setMeta('addToHistory', false);
    }
  });
}

const LineDrawing = /* @__PURE__ */ Extension.create({
  name: 'lineDrawing',
  addProseMirrorPlugins() {
    return [
      levelsPlugin(),
      foldsPlugin(),
      new Plugin({
        key: linesKey,
        state: {
          init: (_, state) => lineDecorations(state.doc),
          apply: (tr, old) => (tr.docChanged ? lineDecorations(tr.doc) : old)
        },
        props: {
          decorations: state => linesKey.getState(state)
        }
      })
    ];
  }
});

export function lineExtensions({ placeholder, separator = {}, editorOnly = [] } = {}) {
  return [
    // Only the marks and inline parts: every block is the line's own.
    StarterKit.configure({
      document: false,
      paragraph: false,
      heading: false,
      blockquote: false,
      bulletList: false,
      orderedList: false,
      listItem: false,
      listKeymap: false,
      codeBlock: false,
      horizontalRule: false,
      trailingNode: false,
      // Undo is the text history (utils/textHistory.js); StarterKit 3 calls
      // this option undoRedo, not history.
      undoRedo: false
    }),
    LinesDocument,
    Line,
    LineCode,
    LineDivider,
    LineKeptBlock,
    ResizableImage.configure({ inline: true, allowBase64: true }),
    InlineSeparator.configure(separator),
    KeptInline,
    LineDrawing,
    ...editorOnly,
    ...(placeholder == null ? [] : [Placeholder.configure({ placeholder })])
  ];
}
