/**
 * The parts of a note the editor knows, besides TipTap's own: moved out of
 * TipTapEditor.svelte (the line model, Task 4, 2026-11-28) so that today's
 * editor and the line editor build from one list (nestedExtensions.js,
 * lineExtensions.js) -- "one of everything" (CLAUDE.md).
 */
import { Node as TipTapNode } from '@tiptap/core';
import Image from '@tiptap/extension-image';
import { ListItem } from '@tiptap/extension-list-item';
import { TaskItem } from '@tiptap/extension-list';
import { showPicture } from '../utils/pictureStore.js';
import { isWebPicture, shownPicture, COPY_ATTRIBUTE } from '../utils/webPictures.js';
import { copyWebPicture } from '../utils/webPictureCopy.js';
import { keepWebCopy, keepingWebCopy } from '../utils/webPictureSetting.js';

// A separator that sits in a line rather than breaking it.
//
// An <hr> is a block: it takes the whole width and pushes whatever was beside
// it onto another line. That is right for a page break on an empty line and
// wrong for "a separator on the same line as something else, before or after,
// including images", which is what was asked for. So there are two, and
// utils/markdownShortcuts.js says which one a given line gets.
//
// It carries no text and cannot be typed into, which is what `atom` means
// here — it behaves as one object to the caret, like a picture does.
export const InlineSeparator = TipTapNode.create({
  name: 'inlineSeparator',
  // The editor that draws it is told when one is drawn and when it goes, to
  // measure its width (TipTapEditor's fitSeparators).
  addOptions() {
    return { onDrawn: () => {}, onGone: () => {} };
  },
  inline: true,
  group: 'inline',
  atom: true,
  // Selectable, which is what lets a backspace take it: the editor deletes an
  // atom by selecting it first, and an unselectable one simply refuses to go.
  // Being easy to get rid of is half the reason it lives on a line at all.
  selectable: true,

  parseHTML() {
    return [{ tag: 'span[data-inline-separator]' }];
  },

  renderHTML() {
    return ['span', { 'data-inline-separator': '', 'data-austavia-node': 'inlineSeparator', 'data-austavia-inline': '', class: 'tiptap-inline-sep' }];
  },

  // Drawn by hand because its width is a measurement, not a length.
  //
  // It has to start where the writing stopped and finish at the far edge of
  // the line, and CSS cannot express that: an inline box has no way to ask
  // for "the rest of the line". Flex would do it and breaks inline text —
  // every `<strong>` becomes its own flex item and the spaces between them
  // are dropped. Absolute positioning gets one end or the other, never both:
  // with `left` at its static position the box shrink-wraps, and with
  // `left: 0` it starts at the beginning of the line rather than at the text.
  //
  // So the room is measured and written on as a width. `ignoreMutation` keeps
  // the editor from treating that as somebody typing.
  addNodeView() {
    const options = this.options;
    return () => {
      const dom = document.createElement('span');
      dom.className = 'tiptap-inline-sep';
      dom.setAttribute('data-inline-separator', '');
      dom.contentEditable = 'false';
      options.onDrawn(dom);

      return {
        dom,
        // Only the width we write on it. Ignoring *everything* also ignores
        // the browser removing it, so a backspace deleted it on screen, the
        // editor never heard, and it came straight back on the next redraw.
        ignoreMutation: (mutation) => mutation.type === 'attributes',
        destroy() {
          options.onGone(dom);
        }
      };
    };
  },

  // As markdown (copying, and a task's writing), three dashes: what was
  // typed and what it reads back as.
  renderMarkdown() {
    return '---';
  }
});

// ── What a newer Austavia wrote ────────────────────────────────────
// Asked 2026-10-26: "make something so that new details are still kept even
// though a certain version doesn't know what it means yet ... it's an app
// that will be used by clients all over the world."
//
// The editor rebuilds a note from the parts it knows, and drops the rest --
// so a note opened and saved on a phone a version behind lost whatever the
// newer version had put in it. From here on, every part of a note Austavia
// adds carries `data-austavia-node="<name>"` (and `data-austavia-inline` if
// it sits in a line), and a part this build does not know by that name is
// kept whole: shown as a small marker, carried untouched, written back
// exactly as it came. test/keptNodes.test.js holds every part to the rule.
//
// Parts this build knows by name are parsed by their own rules instead.
export const MARKED_HERE = new Set(['inlineSeparator', 'details']);
const unknownHere = el => (MARKED_HERE.has(el.getAttribute('data-austavia-node')) ? false : null);

function htmlNode(html, fallbackTag) {
  if (typeof document === 'undefined' || !html) return [fallbackTag, {}];
  const template = document.createElement('template');
  template.innerHTML = html;
  return template.content.firstElementChild || [fallbackTag, {}];
}

function keptView(inline) {
  return ({ node }) => {
    const dom = document.createElement(inline ? 'span' : 'div');
    dom.className = inline ? 'tiptap-kept tiptap-kept-inline' : 'tiptap-kept';
    dom.contentEditable = 'false';
    dom.title = 'Made in a newer version of Austavia. Kept as it is; update to see it.';
    dom.textContent = inline ? '◆' : '◆ Made in a newer version of Austavia — kept as it is';
    dom.dataset.keptName = node.attrs.name || '';
    return { dom, ignoreMutation: () => true };
  };
}

const keptAttributes = () => ({
  html: { default: '', parseHTML: el => el.outerHTML, renderHTML: () => ({}) },
  name: { default: '', parseHTML: el => el.getAttribute('data-austavia-node') || '', renderHTML: () => ({}) }
});

export const KeptBlock = TipTapNode.create({
  name: 'keptBlock',
  group: 'block',
  atom: true,
  selectable: true,
  addAttributes: keptAttributes,
  // Above every other rule, so a newer part written as a <p> or a <div> is
  // not mistaken for a paragraph; and declining the parts this build knows.
  parseHTML() {
    return [{ tag: '[data-austavia-node]:not([data-austavia-inline])', priority: 1000, getAttrs: unknownHere }];
  },
  renderHTML({ node }) {
    return htmlNode(node.attrs.html, 'div');
  },
  addNodeView() {
    return keptView(false);
  },
  // As markdown, the part exactly as it came: raw HTML, which markdown
  // carries and reads back by the same rule above.
  renderMarkdown(node) {
    return node.attrs?.html || '';
  }
});

export const KeptInline = TipTapNode.create({
  name: 'keptInline',
  group: 'inline',
  inline: true,
  atom: true,
  selectable: true,
  addAttributes: keptAttributes,
  parseHTML() {
    return [{ tag: '[data-austavia-node][data-austavia-inline]', priority: 1000, getAttrs: unknownHere }];
  },
  renderHTML({ node }) {
    return htmlNode(node.attrs.html, 'span');
  },
  addNodeView() {
    return keptView(true);
  },
  renderMarkdown(node) {
    return node.attrs?.html || '';
  }
});

// A list item may begin with anything, not only a paragraph.
//
// This is what makes a title able to become a list item while staying a
// title. The stock rule is `paragraph block*`, so wrapping a heading in a
// list is refused outright — which is why typing "- " inside one left the
// marker sitting there as text. `- # Title` is ordinary markdown and
// round-trips as ordinary markdown; nothing that was valid before stops
// being valid.
export const AnyBlockListItem = ListItem.extend({
  content: 'block+',
  // Reading markdown, TipTap turns a heading that starts a list item into
  // plain writing, as its items must start with a paragraph. These may
  // start with a heading -- a title made a list was asked for -- so the
  // item's blocks are read as they are, "- # Title" a heading in the item
  // (the markdown lab's old-notes check, 2026-11-27). Anything else is
  // TipTap's own reading.
  parseMarkdown(token, helpers) {
    if (token?.type === 'list_item' && token.tokens?.[0]?.type === 'heading') {
      const read = helpers.parseBlockChildren ?? helpers.parseChildren;
      return { type: 'listItem', content: read(token.tokens) };
    }
    return this.parent?.(token, helpers);
  }
});

// A checkbox, asked for 2026-10-25: "a checkbox that actually works ... so
// that everywhere you can also just add a checkbox". Its content is any block
// for the same reason as a list item's above: a title can be a to-do too.
// Nested, so a checkbox can sit under another one.
export const AnyBlockTaskItem = TaskItem.extend({ content: 'block+' }).configure({ nested: true });

// StarterKit ships no image node, so markdown like ![alt](url) had nothing
// to become and silently did nothing. Add the node, and give it a width that
// survives save/reload plus a corner handle to drag it to any size.
export const ResizableImage = Image.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      width: {
        default: null,
        parseHTML: element => element.getAttribute('width') || element.style.width || null,
        renderHTML: attributes => {
          if (!attributes.width) return {};
          return { width: attributes.width, style: `width: ${attributes.width}` };
        }
      },
      // Our copy of a picture from a website, kept beside its link (asked
      // 2026-12-19; utils/webPictures.js). Both are kept; the setting picks.
      copy: {
        default: null,
        parseHTML: element => element.getAttribute(COPY_ATTRIBUTE) || null,
        renderHTML: attributes => (attributes.copy ? { [COPY_ATTRIBUTE]: attributes.copy } : {})
      },
      // inline flows with the sentence; left/right float so text wraps
      // alongside; center puts it on its own centred line.
      align: {
        default: 'inline',
        parseHTML: element => element.getAttribute('data-align') || 'inline',
        renderHTML: attributes => ({ 'data-align': attributes.align || 'inline' })
      }
    };
  },
  addNodeView() {
    return ({ node, editor: view, getPos }) => {
      const wrap = document.createElement('span');
      wrap.className = 'tiptap-img-wrap';
      wrap.dataset.align = node.attrs.align || 'inline';

      // Alignment bar — how the image sits relative to the text around it.
      const bar = document.createElement('span');
      bar.className = 'tiptap-img-bar';
      bar.contentEditable = 'false';

      const setAlign = value => {
        if (typeof getPos !== 'function') return;
        const pos = getPos();
        if (typeof pos !== 'number') return;
        // Read the node back out of the document rather than using the one
        // captured when this view was built. That copy is a snapshot: after
        // a resize it still carries the old width, so aligning would quietly
        // undo the size, and vice versa.
        const current = view.view.state.doc.nodeAt(pos);
        if (!current) return;
        view.view.dispatch(
          view.view.state.tr.setNodeMarkup(pos, undefined, { ...current.attrs, align: value })
        );
      };

      for (const [value, label, title] of [
        ['inline', '↔', 'In the line of text'],
        ['left', '⇤', 'Float left, text wraps to the right'],
        ['center', '↕', 'Centred on its own line'],
        ['right', '⇥', 'Float right, text wraps to the left']
      ]) {
        const btn = document.createElement('button');
        btn.type = 'button';
        // The glyph is drawn by CSS from data-glyph, not written as text:
        // text inside the editor's DOM is part of every selection across
        // the picture, so it was highlighted and copied with it (2026-11-26).
        btn.dataset.glyph = label;
        btn.title = title;
        btn.setAttribute('aria-label', title);
        btn.className = 'tiptap-img-align';
        if ((node.attrs.align || 'inline') === value) btn.classList.add('is-active');
        btn.addEventListener('mousedown', event => {
          event.preventDefault();
          event.stopPropagation();
          setAlign(value);
        });
        bar.appendChild(btn);
      }
      wrap.appendChild(bar);

      const img = document.createElement('img');
      // A picture kept by reference is looked up; anything else is used
      // as it is (utils/pictureStore.js). A picture from a website shows our
      // copy or its link, as the setting says, and the copy when the link
      // does not load (utils/webPictures.js).
      let attrs = node.attrs;
      let linkFailed = false;
      const show = () => {
        const chosen = shownPicture({ src: attrs.src, copy: attrs.copy }, { keepCopy: keepingWebCopy(), linkFailed });
        if (img.dataset.pictureSrc !== chosen) showPicture(img, chosen);
      };
      img.addEventListener('error', () => {
        if (attrs.copy && img.dataset.pictureSrc === attrs.src && !linkFailed) { linkFailed = true; show(); }
      });
      const stopSetting = keepWebCopy.subscribe(() => show());
      // No copy yet of a picture from a website: one is made, and kept beside
      // the link -- not a step anybody undoes.
      const askForCopy = () => {
        if (!isWebPicture(attrs.src) || attrs.copy || !view.isEditable) return;
        const wanted = attrs.src;
        copyWebPicture(wanted).then(ref => {
          if (!ref || typeof getPos !== 'function') return;
          const pos = getPos();
          if (typeof pos !== 'number') return;
          const current = view.view.state.doc.nodeAt(pos);
          if (!current || current.attrs.src !== wanted || current.attrs.copy) return;
          view.view.dispatch(
            view.view.state.tr.setNodeMarkup(pos, undefined, { ...current.attrs, copy: ref }).setMeta('addToHistory', false)
          );
        });
      };
      askForCopy();
      if (node.attrs.alt) img.alt = node.attrs.alt;
      if (node.attrs.title) img.title = node.attrs.title;
      if (node.attrs.width) img.style.width = node.attrs.width;
      wrap.appendChild(img);

      const handle = document.createElement('span');
      handle.className = 'tiptap-img-handle';
      handle.contentEditable = 'false';
      wrap.appendChild(handle);

      let startX = 0;
      let startY = 0;
      let startWidth = 0;
      let startHeight = 0;

      // Follow whichever axis the pointer actually moved most. Dragging only
      // rightwards is useless for a right-floated image sitting against the
      // edge — pulling downwards has to grow it too.
      const onMove = event => {
        const dx = event.clientX - startX;
        const dy = event.clientY - startY;
        const aspect = startHeight > 0 ? startWidth / startHeight : 1;
        const next = Math.abs(dy) > Math.abs(dx)
          ? (startHeight + dy) * aspect
          : startWidth + dx;
        img.style.width = `${Math.max(40, Math.round(next))}px`;
      };

      const onUp = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        const finalWidth = `${Math.round(img.getBoundingClientRect().width)}px`;
        if (typeof getPos === 'function') {
          const pos = getPos();
          if (typeof pos === 'number') {
            // Same as above: the live node, not the captured snapshot, so a
            // resize keeps whatever alignment the image currently has.
            const current = view.view.state.doc.nodeAt(pos);
            if (current) {
              view.view.dispatch(
                view.view.state.tr.setNodeMarkup(pos, undefined, {
                  ...current.attrs,
                  width: finalWidth
                })
              );
            }
          }
        }
      };

      handle.addEventListener('pointerdown', event => {
        event.preventDefault();
        event.stopPropagation();
        startX = event.clientX;
        startY = event.clientY;
        const rect = img.getBoundingClientRect();
        startWidth = rect.width;
        startHeight = rect.height;
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
      });

      return {
        dom: wrap,
        // The image is a leaf — let ProseMirror handle every other update.
        update: updated => {
          if (updated.type.name !== node.type.name) return false;
          if (updated.attrs.src !== attrs.src) linkFailed = false;
          attrs = updated.attrs;
          show();
          askForCopy();
          img.style.width = updated.attrs.width || '';
          const align = updated.attrs.align || 'inline';
          wrap.dataset.align = align;
          for (const btn of bar.querySelectorAll('.tiptap-img-align')) {
            btn.classList.toggle('is-active', btn.title.startsWith('In the line') ? align === 'inline'
              : btn.title.startsWith('Float left') ? align === 'left'
              : btn.title.startsWith('Centred') ? align === 'center'
              : align === 'right');
          }
          return true;
        },
        destroy: () => {
          stopSetting();
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
        }
      };
    };
  }
});
