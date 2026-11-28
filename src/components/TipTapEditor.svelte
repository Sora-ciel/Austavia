<script>
  import { onMount, onDestroy, createEventDispatcher } from 'svelte';
  import { Editor, Extension, InputRule, Node as TipTapNode, getHTMLFromFragment } from '@tiptap/core';
  import StarterKit from '@tiptap/starter-kit';
  import Placeholder from '@tiptap/extension-placeholder';
  import Image from '@tiptap/extension-image';
  import { storePicture, showPicture, keptPicture } from '../utils/pictureStore.js';
  import { attachSmoothCaret } from '../utils/smoothCaret.js';
  let detachCaret = () => {};
  import { ListItem } from '@tiptap/extension-list-item';
  // The same package the bullet list already comes from (via StarterKit).
  import { TaskList, TaskItem } from '@tiptap/extension-list';
  import { Details, DetailsSummary, DetailsContent } from '@tiptap/extension-details';
  import { Markdown } from '@tiptap/markdown';
  import { storedAs, wrapLooseInline } from '../utils/noteFormat.js';
  import { shortcutFor, markShortcutFor, refusedIn, listSwitch, onlyRemovesMarker } from '../utils/markdownShortcuts.js';
  import { fitSeparatorsTogether } from '../utils/separatorFit.js';
  import { imagesFrom, hasImage } from '../utils/pastedImages.js';
  import { pasteKind } from '../utils/pasteIntent.js';
  import {
    initTextHistory,
    breakTextStep,
    recordText,
    undoText,
    redoText,
    syncTextHistory
  } from '../utils/textHistory.js';
  import { createUpdateCoalescer } from '../utils/editorUpdates.js';
  import { Plugin, TextSelection, NodeSelection, EditorState } from '@tiptap/pm/state';
  import { Decoration, DecorationSet } from '@tiptap/pm/view';
  import { stepOver, sideOfClick, needsDrawnCaret, isInlineAtom } from '../utils/atomCaret.js';
  import { heldScrollTop, HOLD_MS } from '../utils/scrollHold.js';
  import { slashAt } from '../utils/slashMenu.js';
  import { readAsDataUrl } from '../utils/dataUrl.js';
  import { SCREENSHOT_EVENT } from '../utils/screenshotDelivery.js';

  export let content = '';
  export let placeholder = 'Write here…';
  export let initialScrollTop = 0;
  // Tasks are stored as markdown, notes as HTML. Emitting markdown keeps task
  // text in the format the rest of the app already reads, so nothing else has
  // to change to gain a real editor.
  export let emit = 'html'; // 'html' | 'markdown'
  // 'inline' drops the note-sized padding and min-height so the editor can sit
  // inside a single task row.
  export let variant = 'block'; // 'block' | 'inline'
  // Identifies whose history this is — normally the block's id. The history
  // lives outside the editor so it survives this component being rebuilt,
  // which happens on a move and on every mode switch.
  export let historyKey = '';
  /**
   * "/" opens a menu of blocks (utils/slashMenu.js) -- on a page, where a
   * block can be put in the writing. The editor only says where the "/" is
   * (`slash`, null when it closes) and hands over the keys the menu needs
   * (`slashKey`); the menu itself is the page's.
   */
  export let slash = false;

  const dispatch = createEventDispatcher();

  let wrapEl;
  let element;
  let editor;
  let separatorWatcher;
  // Set while an undo or redo is being written into the editor, so the update
  // it causes isn't recorded as a fresh edit.
  let applyingHistory = false;

  // Telling the rest of the app that the writing changed means serialising the
  // whole document and then running the Svelte cascade, and it used to happen
  // inside the key event, ahead of the character being drawn. This moves it off
  // that path and, for anything faster than the window, does it once instead of
  // once per character. utils/editorUpdates.js has the measurements and the
  // reason a delay is what makes typing feel faster.
  //
  // Only typing ever waits. Everything that puts content into the editor
  // programmatically sends on the line after, because the bookkeeping that
  // follows those was written to run after the update they emit.
  const updates = createUpdateCoalescer({ send: () => sendUpdate() });

  /**
   * Hands the writing to whoever is listening: the parent, and the undo history.
   *
   * Reads the document rather than being given a value, so a burst is
   * serialised once at its end instead of once per keystroke. The caret is read
   * at the same moment and for the same reason — the content and the position
   * recorded beside it then come from one instant, rather than the position
   * being up to a window older than the text it belongs to.
   */
  function sendUpdate() {
    if (!editor || editor.isDestroyed) return;
    const value =
      emit === 'markdown'
        ? (editor.getMarkdown?.() ?? editor.getHTML())
        : editor.getHTML();
    // Tracked in the same format we emit, so the reactive push below can tell
    // "the parent echoed our own value back" from a real change.
    lastPushedContent = value;
    if (!applyingHistory) recordText(historyKey, value, editor.state.selection.from);
    dispatch('change', value);
    // A separator's width is the room left on its line, and writing is what
    // changes that room. Measuring it forces a layout, so it is done just
    // before the next frame, for the lines written on (fitChangedLinesSoon).
    fitChangedLinesSoon();
  }

  // Where two versions of the text first differ. Undoing an insertion diverges
  // where the inserted text began; undoing a deletion, where the removed text
  // began. Either way that is the spot the change happened.
  function divergencePoint(before, after) {
    const limit = Math.min(before.length, after.length);
    let i = 0;
    while (i < limit && before[i] === after[i]) i += 1;
    return i;
  }

  // The document as a plain string, counting text and nothing else.
  //
  // It has to agree exactly with the walker below, or the offset is measured
  // in one alphabet and spent in another. getText() was the earlier choice and
  // does not agree: it emits a character for every line break, so a note with
  // a run of empty lines drifted by one position per break and the caret ended
  // up near the bottom. Both separators are emptied here so only real text
  // counts, on both sides.
  function documentText(doc) {
    return doc.textBetween(0, doc.content.size, '', '');
  }

  // Turns an offset into that text into a document position. A stored position
  // cannot be reused directly: the restored document is a different shape, and
  // the same number lands on a different line once paragraph boundaries shift.
  function positionForTextOffset(doc, offset) {
    let position = null;
    let seen = 0;
    doc.descendants((node, nodePos) => {
      if (position !== null) return false;
      if (node.isText) {
        const length = node.text.length;
        if (seen + length >= offset) {
          position = nodePos + (offset - seen);
          return false;
        }
        seen += length;
      }
      return true;
    });
    return position ?? Math.max(1, doc.content.size - 1);
  }

  function applyHistory(step) {
    if (!step || !editor) return false;
    const { content } = step;
    // Measured before the document is replaced, so the two can be compared.
    const textBefore = documentText(editor.state.doc);
    applyingHistory = true;
    try {
      // Spaces kept as they were: a step is the editor's own HTML, where every
      // space is writing, and reading it the ordinary way dropped a space at
      // the end of a line -- undo after "# " gave back "#" (the markdown lab,
      // 2026-11-27). Not for markdown (tasks), which arrives as HTML with line
      // breaks between its tags that would turn into text.
      putStoredContent(content || '', { parseOptions: { preserveWhitespace: true } });
      // setContent emits an update of its own — the second argument has not
      // suppressed one since TipTap 3, where it became an options object — and
      // what follows was written to run after it. So it goes now rather than in
      // fifty milliseconds, by which time applyingHistory would be false again
      // and the restored text would be recorded as a fresh edit, throwing away
      // everything ahead of it in the history.
      updates.flush();
      // Put the caret back where it was when this state was recorded. Dropping
      // it at the end of the block instead is disorienting: you undo a word in
      // the middle of a paragraph and the cursor leaps to the bottom.
      //
      // Selecting and focusing has to be one call. Done as two, focus() runs
      // its own transaction and falls back to the selection the editor has
      // stored — which after setContent is the end of the document, so it
      // undid the position that had just been set.
      const textAfter = documentText(editor.state.doc);
      // Held as an offset into the text, not as a document position. The
      // content goes out to the parent and comes back as a prop, which can
      // replace the document again; a position worked out beforehand would
      // then point at the wrong place, which is why the caret sometimes landed
      // a paragraph or two away. An offset stays meaningful, so it is resolved
      // against whatever document is actually there at the moment of placing.
      //
      // Undoing takes text away, and the caret belongs where it went from —
      // the point the two versions diverge. Redoing puts text back, and the
      // caret belongs after it, the way it would sit had you just typed it.
      // Using the divergence for both left redo sitting at the start of what
      // had reappeared, a step behind itself.
      const restored = Math.max(0, textAfter.length - textBefore.length);
      const targetOffset = divergencePoint(textBefore, textAfter) + restored;

      const placeCaret = () => {
        if (!editor || editor.isDestroyed) return;
        // Focus first, then select. focus() resolves to whatever selection the
        // editor has stored, which after setContent is the end of the
        // document, so it has to run before the position is set rather than
        // after it.
        editor.commands.focus();
        editor.commands.setTextSelection(
          positionForTextOffset(editor.state.doc, targetOffset)
        );
      };

      placeCaret();
      // Setting the content tells the parent, which sends it back down as a
      // prop; that round trip lands after this function returns and can move
      // the caret again. Re-asserting once the update has settled is what makes
      // the position actually stick.
      queueMicrotask(placeCaret);
      setTimeout(placeCaret, 0);
      lastPushedContent = content;
      dispatch('change', content);
    } finally {
      applyingHistory = false;
    }
    return true;
  }

  /**
   * Put a picture in, from somewhere that is not a paste or a drop.
   *
   * Exported rather than reached for through the DOM because the caller is a
   * button, and pressing a button moves the focus onto it — so anything that
   * worked out where to insert from `document.activeElement` would already be
   * looking at the wrong thing by the time it ran.
   */
  /**
   * Focus the writing with the caret at a point on screen -- where a click
   * landed -- or at the end when that point is not in the writing.
   *
   * For a caller that swaps a read-only copy for this editor on a click:
   * without it the editor opened with no caret and no focus, so it took a
   * second click to start typing, and since it never had focus it could not
   * lose it either (reported 2026-10-26 on Task mode).
   */
  export function focusAt(x, y) {
    if (!editor || editor.isDestroyed) return;
    const hit = Number.isFinite(x) && Number.isFinite(y)
      ? editor.view.posAtCoords({ left: x, top: y })
      : null;
    if (hit) editor.chain().focus(null, { scrollIntoView: false }).setTextSelection(hit.pos).run();
    else editor.commands.focus('end', { scrollIntoView: false });
  }

  /**
   * The editor itself, for the markdown lab (src/lab, staging and dev builds
   * only), which types into it and measures the result. Nothing in the app
   * uses this.
   */
  export function editorForLab() {
    return editor;
  }

  export function insertPicture(src) {
    if (!editor || editor.isDestroyed) return false;
    if (typeof src !== 'string' || !src.startsWith('data:image/')) return false;
    if (!pictureRefs) {
      editor.chain().focus().setImage({ src }).run();
      return true;
    }
    storePicture(src)
      .then(ref => { if (editor && !editor.isDestroyed) editor.chain().focus().setImage({ src: ref || src }).run(); })
      .catch(() => { if (editor && !editor.isDestroyed) editor.chain().focus().setImage({ src }).run(); });
    return true;
  }

  // A picture put into a note is kept on the device and the note holds its
  // reference (utils/pictureRefs.js, asked 2026-11-17 to stop writing in
  // heavy folders lagging). Not in a task's line (`inline`), whose writing is
  // shown as plain HTML when not being edited and would not find it. If the
  // picture cannot be kept, it goes in as before.
  $: pictureRefs = variant !== 'inline';
  async function pictureSource(file) {
    return pictureRefs ? keptPicture(file) : readAsDataUrl(file);
  }

  /**
   * A markdown shortcut is its own undo step (asked 2026-11-27, the markdown
   * lab): one undo gives back the characters as typed -- "# " as text -- and a
   * second removes them. A shortcut swaps the typed characters for its result
   * in one go, so the state with the characters as plain text never exists to
   * be recorded; it is rebuilt here from the rule's own note of what it
   * replaced (TipTap's input rules keep { from, to, text } on the transaction)
   * and recorded, then the step is broken so the result comes after it.
   */
  function recordTypedBeforeShortcut(transaction) {
    if (applyingHistory || !historyKey) return;
    const rules = editor.state.plugins.find(p => p.spec.isInputRules);
    const applied = rules && transaction.getMeta(rules);
    if (!applied || typeof applied.text !== 'string') return;
    const typed = EditorState.create({ doc: transaction.before }).tr.insertText(applied.text, applied.from, applied.to).doc;
    const value = emit === 'markdown'
      ? editor.markdown?.serialize?.(typed.toJSON())
      : getHTMLFromFragment(typed.content, editor.schema);
    if (typeof value !== 'string') return;
    recordText(historyKey, value, applied.from + applied.text.length);
    breakTextStep(historyKey);
    // And the result its own step too, so writing on straight after it --
    // "# Hello" without a pause -- is not folded into the shortcut: one undo
    // takes "Hello", the next gives back "# " (the final review, 2026-11-27).
    // Recorded at once, not after a pause: this runs once the transaction is
    // applied, so the editor already holds the result, and letters typed
    // straight after it must find the step already broken.
    sendUpdate();
    breakTextStep(historyKey);
  }

  /**
   * Puts stored writing in the editor: HTML as it is, or a note stored as
   * markdown before notes were HTML (utils/noteFormat.js says which), read
   * by TipTap's markdown package -- and then anything it read out of a line
   * that belongs in one, a picture alone on its line, put back into one.
   * `htmlOptions` are for HTML only (keeping spaces, for undo).
   */
  function putStoredContent(value, htmlOptions = {}, options = {}) {
    if (storedAs(value) !== 'markdown' || !editor?.markdown) {
      editor.commands.setContent(value, { ...htmlOptions, ...options });
      return;
    }
    const { nodes } = editor.schema;
    const read = wrapLooseInline(editor.markdown.parse(value), type => Boolean(nodes[type]?.isInline), type => Boolean(nodes[type]?.isTextblock));
    editor.commands.setContent(read, options);
  }

  /** The plain text a copy carries: markdown, from TipTap's own writer. */
  function copiedAsMarkdown(slice) {
    try {
      const text = editor?.markdown?.serialize?.({ type: 'doc', content: slice.content.toJSON() || [] });
      // Without the blank lines the editor's own empty last line leaves at
      // the end of a whole note copied.
      if (typeof text === 'string') return text.replace(/\s+$/, '');
    } catch { /* below */ }
    return slice.content.textBetween(0, slice.content.size, '\n\n');
  }

  function handleHistoryKeys(view, event) {
    const mod = event.ctrlKey || event.metaKey;
    if (!mod) return false;
    const key = event.key?.toLowerCase();

    const isRedo = key === 'y' || (key === 'z' && event.shiftKey);
    const isUndo = key === 'z' && !event.shiftKey;
    if (!isUndo && !isRedo) return false;

    // Handled here whether or not there is anything left to step through, so
    // the keystroke never falls through to the workspace's own undo.
    event.preventDefault();
    // Whatever was typed in the last few milliseconds has to reach the history
    // before it is stepped through, or Ctrl+Z walks back past characters it
    // never heard about and they are gone, with no redo to bring them back.
    updates.flush();
    applyHistory(isRedo ? redoText(historyKey) : undoText(historyKey));
    return true;
  }

  // Markdown shortcuts that work wherever you are, rather than only from a
  // plain paragraph at the start of a line.
  //
  // What each run of characters means is decided in utils/markdownShortcuts.js,
  // where it can be argued with without an editor. This is the carrying out,
  // which needs a document.
  //
  // These run after StarterKit's own, and ProseMirror stops at the first rule
  // whose handler actually changes something — so where the editor already did
  // the right thing it still does it, and these only get a turn where it gave
  // up. A rule that matches and then finds it cannot wrap the block returns
  // nothing, which is exactly the case of typing "- " inside a heading.
  // Every separator currently on screen, so they can be re-measured together
  // when the editor changes shape. A Set rather than a query each time: these
  // are node views and they know when they are gone.
  const drawnSeparators = new Set();

  /** Whether anything real follows this separator on its line. */
  function hasContentAfter(dom) {
    for (let next = dom.nextSibling; next; next = next.nextSibling) {
      // The editor leaves scaffolding of its own at the end of a line — an
      // empty image after a trailing inline node, a <br> to give an empty line
      // height. Every piece of it is named ProseMirror-something, and none of
      // it is content. Counting the <br> was enough to make a separator on an
      // empty line come out three ems long.
      if (next.nodeType === 1 && /(^|\s)ProseMirror-/.test(next.className || '')) continue;
      if (next.nodeType === 3 && !next.nodeValue.trim()) continue;
      return true;
    }
    return false;
  }

  // Its width is whatever is left of the line, or a short divider when
  // something is already sitting beside it — see utils/markdownShortcuts.js.
  //
  // Zeroed before measuring, or a second pass measures the room it is already
  // filling and the line grows by its own width every time. A pixel is left
  // spare so a rounding error cannot push it onto the next line — where it
  // would measure a full line's worth of room and stay there.
  //
  // All of them together (utils/separatorFit.js): one at a time made the
  // phone lay the whole note out once per divider on every change -- most of
  // the lag typing on the phone, measured 2026-11-25.
  const separatorOps = {
    inLine: dom => Boolean(dom?.isConnected && dom.parentElement),
    hasContentAfter,
    setWidth: (dom, width) => { if (dom.style.width !== width) dom.style.width = width; },
    room: dom => dom.parentElement.getBoundingClientRect().right - dom.getBoundingClientRect().left
  };
  //
  // And only the dividers that can have moved: typing changes the room on
  // its own line and no other, so a change refits the dividers on the lines
  // it touched (noteChangedLines), while a resize or a divider drawn refits
  // them all. Asked 2026-11-25, after the batching: "I'm aiming at no feel
  // of latency".
  let refitAll = false;
  const changedLines = new Set();
  function fitSeparators() {
    const all = refitAll;
    const lines = [...changedLines];
    refitAll = false;
    changedLines.clear();
    const doms = all ? [...drawnSeparators] : [...drawnSeparators].filter(dom => lines.some(line => line.contains(dom)));
    if (doms.length) fitSeparatorsTogether(doms, separatorOps);
  }
  // On the next frame, with whatever else asked meanwhile: a note opening with
  // many dividers is laid out once, not once per divider.
  let separatorFitQueued = false;
  function queueSeparatorFit() {
    if (separatorFitQueued) return;
    separatorFitQueued = true;
    requestAnimationFrame(() => { separatorFitQueued = false; fitSeparators(); });
  }
  function fitSeparatorsSoon() {
    refitAll = true;
    queueSeparatorFit();
  }
  function fitChangedLinesSoon() {
    if (changedLines.size) queueSeparatorFit();
  }
  /** The lines a change touched, as elements, for refitting their dividers only. */
  function noteChangedLines(transaction) {
    if (!drawnSeparators.size || !transaction?.docChanged || !editor?.view) return;
    const view = editor.view;
    const size = transaction.doc.content.size;
    transaction.steps.forEach((step, i) => {
      const later = transaction.mapping.slice(i + 1);
      step.getMap().forEach((_oldStart, _oldEnd, newStart, newEnd) => {
        for (const pos of [later.map(newStart, -1), later.map(newEnd, 1)]) {
          try {
            const at = view.domAtPos(Math.max(0, Math.min(size, pos)));
            const node = at.node.nodeType === 1 ? at.node : at.node.parentElement;
            const line = node?.closest?.('p, h1, h2, h3, h4, h5, h6, li, blockquote, pre') || node;
            if (line) changedLines.add(line);
          } catch { refitAll = true; }
        }
      });
    });
  }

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
  const InlineSeparator = TipTapNode.create({
    name: 'inlineSeparator',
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
      return () => {
        const dom = document.createElement('span');
        dom.className = 'tiptap-inline-sep';
        dom.setAttribute('data-inline-separator', '');
        dom.contentEditable = 'false';
        drawnSeparators.add(dom);
        fitSeparatorsSoon();

        return {
          dom,
          // Only the width we write on it. Ignoring *everything* also ignores
          // the browser removing it, so a backspace deleted it on screen, the
          // editor never heard, and it came straight back on the next redraw.
          ignoreMutation: (mutation) => mutation.type === 'attributes',
          destroy() {
            drawnSeparators.delete(dom);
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
  const MARKED_HERE = new Set(['inlineSeparator', 'details']);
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

  const KeptBlock = TipTapNode.create({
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

  const KeptInline = TipTapNode.create({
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

  // ── A picture is one character ────────────────────────────────────
  // Asked 2026-10-26, taken up 2026-10-29: everything in a note that is not
  // text "should behave like one character ... you should be able to put
  // yourself on its right and left". The rules are utils/atomCaret.js; this
  // carries them out, for every inline atom -- pictures, the separator, parts
  // from a newer version -- in every editor.
  function drawnCaret() {
    const caret = document.createElement('span');
    caret.className = 'tiptap-drawn-caret';
    caret.setAttribute('aria-hidden', 'true');
    return caret;
  }

  // ── "/" ─────────────────────────────────────────────────────────────
  let slashFound = null;
  let slashReported = 'null';
  // A "/" closed with Escape stays closed until it is typed again.
  let slashDismissedFrom = null;
  const SLASH_KEYS = ['ArrowUp', 'ArrowDown', 'Enter', 'Tab', 'Escape'];

  function reportSlash(view) {
    let found = null;
    const { selection } = view.state;
    if (slash && selection.empty && view.hasFocus()) {
      const $from = selection.$from;
      const at = slashAt($from.parent.textBetween(0, $from.parentOffset, '\n', '\ufffc'));
      if (!at) {
        slashDismissedFrom = null;
      } else if ($from.pos - at.length !== slashDismissedFrom) {
        const box = view.coordsAtPos($from.pos);
        found = { query: at.query, from: $from.pos - at.length, to: $from.pos, x: box.left, y: box.bottom };
      }
    }
    const key = JSON.stringify(found);
    if (key === slashReported) return;
    slashReported = key;
    slashFound = found;
    dispatch('slash', found);
  }

  const SlashTrigger = Extension.create({
    name: 'slashTrigger',
    // Ahead of the keymaps, so Enter picks from the menu instead of starting
    // a new paragraph while it is open.
    priority: 1000,
    addProseMirrorPlugins() {
      return [new Plugin({
        view: () => ({ update: view => reportSlash(view) }),
        props: {
          handleKeyDown(view, event) {
            if (!slashFound || !SLASH_KEYS.includes(event.key)) return false;
            if (event.key === 'Escape') {
              slashDismissedFrom = slashFound.from;
              reportSlash(view);
            } else {
              dispatch('slashKey', event.key);
            }
            return true;
          }
        }
      })];
    }
  });

  const AtomCaret = Extension.create({
    name: 'atomCaret',

    addKeyboardShortcuts() {
      const step = dir => ({ editor: ed }) => {
        const { selection } = ed.state;
        const target = stepOver({
          dir,
          empty: selection.empty,
          pos: selection.from,
          nodeBefore: selection.$from.nodeBefore,
          nodeAfter: selection.$from.nodeAfter,
          selected: selection instanceof NodeSelection ? selection.node : null,
          from: selection.from,
          to: selection.to
        });
        if (target === null) return false;
        ed.view.dispatch(ed.state.tr.setSelection(TextSelection.create(ed.state.doc, target)).scrollIntoView());
        return true;
      };
      return { ArrowRight: step(1), ArrowLeft: step(-1) };
    },

    addProseMirrorPlugins() {
      const caretState = state => {
        const { selection } = state;
        return needsDrawnCaret({
          empty: selection.empty,
          nodeBefore: selection.$from.nodeBefore,
          nodeAfter: selection.$from.nodeAfter
        });
      };
      return [
        new Plugin({
          props: {
            // The editor's own cursor beside a piece, where the browser draws
            // none; the browser's is hidden then, so there are never two.
            decorations(state) {
              if (!caretState(state)) return null;
              return DecorationSet.create(state.doc, [
                Decoration.widget(state.selection.from, drawnCaret, { side: -1, key: 'drawn-caret', ignoreSelection: true })
              ]);
            },
            attributes(state) {
              return caretState(state) ? { class: 'tiptap-caret-drawn' } : {};
            },
            // A click on a piece puts the cursor on the side clicked. Its bar
            // and handle (a picture's alignment and size) keep their clicks.
            handleClickOn(view, pos, node, nodePos, event, direct) {
              if (!direct || !isInlineAtom(node)) return false;
              if (event.target?.closest?.('.tiptap-img-bar, .tiptap-img-handle')) return false;
              const dom = view.nodeDOM(nodePos);
              const rect = dom?.getBoundingClientRect?.();
              if (!rect) return false;
              const side = sideOfClick({ left: rect.left, right: rect.right, x: event.clientX });
              const at = side === 'before' ? nodePos : nodePos + node.nodeSize;
              view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, at)));
              view.focus();
              return true;
            }
          }
        })
      ];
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
  const AnyBlockListItem = ListItem.extend({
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
  const AnyBlockTaskItem = TaskItem.extend({ content: 'block+' }).configure({ nested: true });

  /**
   * A picture pasted into a note becomes a picture in the note.
   *
   * There was no paste handling here at all, and the window-level one in
   * App.svelte steps aside for anything editable on purpose -- so a picture
   * pasted into writing went nowhere, on every platform. Reported from a phone,
   * where the keyboard says so out loud.
   *
   * Reads as a data URL and inserts it, which is what the image extension is
   * configured for (`allowBase64`). The picture then travels with the note like
   * any other, rather than pointing at wherever it was copied from.
   */
  function handleImagePaste(view, event) {
    const clipboard = event?.clipboardData;
    if (!hasImage(clipboard)) return false;

    // Unless the picture is a preview of what was really copied. Word, Google
    // Docs and the like put a rendered image of the selection beside the real
    // content, and taking the picture pasted an image of a list instead of the
    // list. If the HTML has writing in it, ProseMirror gets it -- see
    // utils/pasteIntent.js.
    const kind = pasteKind({
      html: clipboard.getData?.('text/html') || '',
      text: clipboard.getData?.('text/plain') || '',
      imageCount: imagesFrom(clipboard).length
    });
    if (kind !== 'image') return false;

    // The picture wins over whatever came with it. Copying an image in a
    // browser also puts the <img> markup on the clipboard, and copying one in a
    // file manager also puts its path there as text; inserting either alongside
    // the picture is noise at best and a link that rots at worst.
    event.preventDefault();
    const pictures = imagesFrom(clipboard);

    // Reading a file is asynchronous and ProseMirror wants an answer now, so
    // the answer is "handled" and the insert follows.
    (async () => {
      for (const picture of pictures) {
        try {
          const src = await pictureSource(picture);
          if (src) editor.chain().focus().setImage({ src }).run();
        } catch (error) {
          console.error('Could not paste a picture:', error);
        }
      }
    })();

    return true;
  }

  /**
   * A picture dropped onto writing lands in the writing.
   *
   * Asked for: dragging pictures in already made image blocks on the canvas,
   * and the same gesture was wanted in Single Note mode -- but there "it adds
   * the images in the note and not as a image block like canvas". Which is the
   * right distinction: a note is one piece of writing, and a block dropped
   * beside it would be a second thing rather than part of it.
   *
   * So this takes the drop wherever there is an editor under the pointer, and
   * the canvas keeps its own handler for everything else. Dropping on bare
   * canvas still makes a block; dropping on a note puts the picture in it.
   *
   * Inserted where it was dropped rather than at the end, because that is the
   * one thing the gesture says that a paste does not.
   */
  function handleImageDrop(view, event) {
    const carried = event?.dataTransfer;
    if (!hasImage(carried)) return false;

    event.preventDefault();
    // Stopped here so the canvas does not also take it and make a block of the
    // same picture -- the handler on .modes is an ancestor of this one.
    event.stopPropagation();

    const at = view.posAtCoords({ left: event.clientX, top: event.clientY });
    const pictures = imagesFrom(carried);

    (async () => {
      let insertAt = at?.pos ?? null;
      for (const picture of pictures) {
        try {
          const src = await pictureSource(picture);
          if (!src) continue;
          const chain = editor.chain().focus();
          if (typeof insertAt === 'number') chain.setTextSelection(insertAt);
          chain.setImage({ src }).run();
          // The next picture goes after the one just placed, so several
          // dropped together keep the order they were dropped in.
          insertAt = editor.state.selection.to;
        } catch (error) {
          console.error('Could not drop a picture:', error);
        }
      }
    })();

    return true;
  }

  /**
   * Whose shortcuts are on. TipTap's own rules for lines -- heading, lists,
   * checkbox, quote, code block, divider -- are off, so a line marker has one
   * rule set, AggregateMarkdown, which knows where it was typed. With both,
   * TipTap's fired first and toggled: "- " in a bullet list left it, "[ ] "
   * in one put a checkbox list inside it (the markdown lab, 2026-11-27).
   * Its mark rules stay (bold, italic, strike, code), and the picture's.
   * A new part with shortcuts of its own has to be named here to have them.
   */
  const SHORTCUTS_ON = ['bold', 'italic', 'strike', 'code', 'image', 'aggregateMarkdown'];

  const AggregateMarkdown = Extension.create({
    name: 'aggregateMarkdown',

    addInputRules() {
      // TipTap wants { index, text, data } back from a finder — an object, not
      // a match array. Handing it an array makes it read `.text` off it, get
      // undefined, and throw on the length of it.
      const finder = (decide) => (text) => {
        const found = decide(text);
        return found ? { index: found.index, text: found.text, data: found } : null;
      };

      return [
        new InputRule({
          find: finder(shortcutFor),
          handler: ({ state, chain, range, match }) => {
            const found = match.data;
            // What wraps the line, innermost first. The marker of the list or
            // quote it is already in stays as typed (markdownShortcuts.js,
            // refusedIn) -- returning nothing leaves the characters be.
            const $from = state.doc.resolve(range.from);
            const ancestors = [];
            for (let d = $from.depth; d > 0; d -= 1) ancestors.push($from.node(d).type.name);
            // After a line break the marker starts a line of its own: the break
            // becomes a real new line first, so only that line changes, not the
            // paragraph above it (markdownShortcuts.js, afterLineBreak --
            // reported 2026-11-27, "# anymore" after <br><br> stayed text).
            const splitFirst = found.afterLineBreak && found.kind !== 'horizontalRule'
              && $from.nodeBefore?.type.name === 'hardBreak';
            let lineHasObjects = false;
            $from.parent.forEach((child, offset) => {
              if (splitFirst && offset < $from.parentOffset) return;
              if (!child.isText) lineHasObjects = true;
            });
            if (refusedIn(found.kind, ancestors, { lineHasObjects })) return null;
            // How it is carried out is decided in markdownShortcuts.js, where a
            // test can reach it (listSwitch, onlyRemovesMarker); this only does it.
            // Between a checkbox list and the others the line is lifted out of
            // its list -- before the marker is deleted, or the lift finds
            // nothing to lift and fails without a word -- and wrapped in the
            // new one, never toggled.
            const listMove = listSwitch(found.kind, ancestors);
            const deleteMarker = ({ tr }) => { tr.delete(tr.mapping.map(range.from), tr.mapping.map(range.to)); return true; };
            const run = chain();
            if (splitFirst) {
              run.command(({ tr }) => {
                const at = tr.mapping.map(range.from) - 1;
                tr.delete(at, at + 1);
                tr.split(at);
                return true;
              });
            }
            if (listMove) run.liftListItem(listMove.lift);
            run.command(deleteMarker);
            const line = splitFirst ? { type: { name: 'paragraph' }, attrs: {} } : $from.parent;
            if (onlyRemovesMarker(found, { type: line.type.name, level: line.attrs.level })) {
              run.run();
              return;
            }
            if (listMove) {
              run.wrapInList(listMove.wrap);
              if (found.kind === 'orderedList' && found.start > 1) run.updateAttributes('orderedList', { start: found.start });
              if (found.kind === 'taskList' && found.checked) run.updateAttributes('taskItem', { checked: true });
              run.run();
              return;
            }

            switch (found.kind) {
              // Back to ordinary writing. clearNodes lifts the line out of
              // whatever is wrapping it — a list, a quote — as well as turning
              // it back into a paragraph, which is the difference between this
              // and setParagraph on its own.
              case 'paragraph':
                run.clearNodes().unsetAllMarks();
                break;
              case 'heading':
                run.setNode('heading', { level: found.level });
                break;
              // The block keeps whatever it already is — a heading stays a
              // heading inside its new list item, which is the aggregating
              // that was asked for and what AnyBlockListItem above allows.
              case 'bulletList':
                run.toggleBulletList();
                break;
              case 'orderedList':
                run.toggleOrderedList();
                if (found.start > 1) run.updateAttributes('orderedList', { start: found.start });
                break;
              case 'taskList':
                run.toggleTaskList();
                if (found.checked) run.updateAttributes('taskItem', { checked: true });
                break;
              case 'blockquote':
                run.toggleBlockquote();
                break;
              // A fold-away arrow (asked 2026-11-27): the line becomes its
              // title, with an empty line inside, open; the caret stays where
              // the marker was, at the start of the title.
              case 'details':
                run.command(({ tr }) => {
                  const $line = tr.doc.resolve(tr.mapping.map(range.from));
                  const start = $line.before($line.depth);
                  const { schema } = tr.doc.type;
                  const title = schema.nodes.detailsSummary.create(null, $line.parent.content.size ? $line.parent.content : null);
                  const inside = schema.nodes.detailsContent.create(null, schema.nodes.paragraph.create());
                  tr.replaceWith(start, $line.after($line.depth), schema.nodes.details.create({ open: true }, [title, inside]));
                  tr.setSelection(TextSelection.create(tr.doc, start + 2));
                  return true;
                });
                break;
              case 'codeBlock':
                run.setNode('codeBlock', found.language ? { language: found.language } : {});
                break;
              // Always the one that lives on a line. How wide it is gets
              // worked out once it is there and can be measured.
              case 'horizontalRule':
                run.insertContent({ type: 'inlineSeparator' });
                break;
              default:
                return;
            }

            run.run();
          }
        }),

        new InputRule({
          find: finder(markShortcutFor),
          handler: ({ chain, range, match }) => {
            const found = match.data;
            const mark = { bold: 'bold', italic: 'italic', strike: 'strike', code: 'code' }[found.kind];
            if (!mark) return;

            chain()
              .deleteRange(range)
              .insertContent({ type: 'text', marks: [{ type: mark }], text: found.content })
              // Or everything typed afterwards is bold as well.
              .unsetMark(mark)
              .run();
          }
        })
      ];
    }
  });

  // StarterKit ships no image node, so markdown like ![alt](url) had nothing
  // to become and silently did nothing. Add the node, and give it a width that
  // survives save/reload plus a corner handle to drag it to any size.
  const ResizableImage = Image.extend({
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
        // as it is (utils/pictureStore.js).
        showPicture(img, node.attrs.src);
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
            if (img.dataset.pictureSrc !== updated.attrs.src) showPicture(img, updated.attrs.src);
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
            window.removeEventListener('pointermove', onMove);
            window.removeEventListener('pointerup', onUp);
          }
        };
      };
    }
  });
  // Track the last content we pushed into the editor so we don't re-set on our own updates
  let lastPushedContent = null;

  onMount(() => {
    editor = new Editor({
      element,
      extensions: [
        // History off: the editor's own would be a second, competing undo
        // stack that dies with the component. Text history is kept per block
        // in utils/textHistory.js instead, so it outlives a remount.
        // The trailing node keeps an empty line at the end, so there is
        // somewhere to type after a list or a divider -- but not after a
        // heading: a block that was one heading line grew an empty line the
        // moment it was tapped, and kept it (reported 2026-11-22, "a big
        // height margin change" for one line of h1 between two pictures).
        StarterKit.configure({ history: false, listItem: false, trailingNode: { notAfter: ['heading'] } }),
        AnyBlockListItem,
        TaskList,
        AnyBlockTaskItem,
        // TipTap's own markdown package (the markdown lab, stage 4, 2026-11-27),
        // in place of the community tiptap-markdown. Notes are stored as HTML
        // (markdown collapses runs of empty lines; HTML keeps every one); this
        // reads the notes stored as markdown before that (utils/noteFormat.js
        // says which), and gives markdown when copying.
        Markdown,
        // inline:true lets an image sit inside a paragraph — after text, between
        // words, anywhere the caret is — instead of being forced onto its own
        // full-width line. allowBase64 so pasted data: URLs render too.
        ResizableImage.configure({ inline: true, allowBase64: true }),
        InlineSeparator,
        // The fold-away arrow, TipTap's own (asked 2026-11-27). Open or
        // closed is saved in the note, so every device shows it the same
        // (Sora's choice), and it is written with the name an older version
        // keeps it whole by.
        Details.configure({ persist: true, HTMLAttributes: { 'data-austavia-node': 'details' } }),
        DetailsSummary,
        DetailsContent,
        KeptBlock,
        KeptInline,
        AtomCaret,
        SlashTrigger,
        AggregateMarkdown,
        Placeholder.configure({ placeholder }),
      ],
      // An old note stored as markdown is read just after (putStoredContent).
      content: storedAs(content) === 'markdown' ? '' : (content || ''),
      enableInputRules: SHORTCUTS_ON,
      editorProps: {
        attributes: { class: 'tiptap-inner', spellcheck: 'false' },
        handleKeyDown: handleHistoryKeys,
        handlePaste: handleImagePaste,
        handleDrop: handleImageDrop,
        // Copying gives markdown as the plain text, as it did with the old
        // markdown package -- pasted into another app, a list is still a list.
        clipboardTextSerializer: copiedAsMarkdown,
      },
      onUpdate({ transaction }) {
        recordTypedBeforeShortcut(transaction);
        // Noted, and nothing more, so the keystroke can return and the browser
        // can draw the character. The work is in sendUpdate above.
        noteChangedLines(transaction);
        updates.noteChange();
      },
      onFocus({ event }) {
        dispatch('focus', event);
      },
      onBlur({ event }) {
        // Clicking away is one of the moments the last characters typed would
        // otherwise still be waiting, and whoever listens for a blur wants the
        // writing as it now stands.
        updates.flush();
        if (slashFound) { slashFound = null; slashReported = 'null'; dispatch('slash', null); }
        dispatch('blur', event);
      },
    });
    // Settled once, now: the editor adds what its plugins append -- the empty
    // last line after a list, a quote or code -- on the first change it sees.
    // If that first change was a focus, the document changed under the focus
    // command's own change and ProseMirror refused it ("Applying a mismatched
    // transaction"): in WebKit, the Linux app, and on Android, where TipTap
    // focuses at once rather than a frame later. Found by the markdown lab in
    // WebKitGTK, 2026-11-27. Quiet: it is not an edit.
    editor.view.dispatch(editor.state.tr.setMeta('preventUpdate', true).setMeta('addToHistory', false));
    // An old note stored as markdown, read now that the editor can read it --
    // quietly: opening a note is not an edit, and announcing it would save and
    // sync every old note the moment it was looked at.
    if (storedAs(content) === 'markdown') putStoredContent(content, {}, { emitUpdate: false });
    // Austavia's own caret: the letters' height, gliding as you write
    // (utils/smoothCaret.js, asked 2026-11-17).
    detachCaret = attachSmoothCaret(editor, element);
    lastPushedContent = content;
    initTextHistory(historyKey, content || '');
    // Put the reader back where they were, once there is somewhere to put them.
    //
    // One frame is not enough and the failure is silent: the editor's content
    // has not been laid out yet, so the scroller is still its empty height, and
    // setting scrollTop to 900 on an element with nothing to scroll clamps it
    // to 0 — which then looks exactly like "it forgot", and was why this
    // appeared not to work at all.
    //
    // So it waits for the content to be tall enough, and gives up after about
    // half a second rather than watching for ever.
    putTheReaderBack(initialScrollTop);
    skipOffscreenOnceSettled();
    window.addEventListener(SCREENSHOT_EVENT, onScreenshot);

    // The other thing that changes the room on a line is the line getting
    // wider or narrower — a block resized, a window resized, a panel opened.
    //
    // Both an observer and the window's own event, for the reason written up
    // over the control bar: an observer reports nothing while the page is not
    // being drawn, and a window resize arrives either way. Between them the
    // width is right whichever way the line changed.
    if (typeof ResizeObserver !== 'undefined' && element) {
      separatorWatcher = new ResizeObserver(fitSeparatorsSoon);
      separatorWatcher.observe(element);
    }
    window.addEventListener('resize', fitSeparatorsSoon);
  });

  // Sync external content changes (e.g. switching notes)
  $: if (editor && content !== lastPushedContent) applyIncomingContent(content);

  // A long note skips laying out the paragraphs off screen while it is
  // written in (content-visibility, .skip-offscreen). Measured on the phone
  // 2026-11-25 typing as Samsung's keyboard does into a 20K-character note:
  // 26-28ms a letter without, 22-23ms with -- the same as a bare text box,
  // where it had been a frame behind. Asked: "I'm aiming at no feel of
  // latency".
  //
  // Switched on only once the note has opened and its reading position is
  // back: until then it is laid out whole, so every paragraph's height is
  // real, the browser remembers it (contain-intrinsic-size: auto), and the
  // scrollbar and the remembered position are exact rather than estimated.
  const LONG_WRITING = 30; // paragraphs, below which there is nothing to skip
  let settleTimer = 0;
  function skipOffscreenOnceSettled() {
    clearTimeout(settleTimer);
    let tries = 40;
    const check = () => {
      if (!editor || editor.isDestroyed || !wrapEl) return;
      if (pendingScroll && tries-- > 0) { settleTimer = setTimeout(check, 100); return; }
      requestAnimationFrame(() => requestAnimationFrame(() => {
        if (!editor || editor.isDestroyed || !wrapEl) return;
        wrapEl.classList.toggle('skip-offscreen', editor.state.doc.childCount >= LONG_WRITING);
      }));
    };
    check();
  }

  // A screenshot redraws the page itself and does not draw paragraphs that
  // are skipped: a long note came out with its last fifth blank (checked
  // 2026-11-25). Laid out whole while one is taken, and skipping again after.
  function onScreenshot(event) {
    if (!wrapEl) return;
    if (event.detail?.capturing) {
      clearTimeout(settleTimer);
      if (wrapEl.classList.contains('skip-offscreen')) {
        wrapEl.classList.remove('skip-offscreen');
        event.detail.waits?.push(new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      }
    } else {
      skipOffscreenOnceSettled();
    }
  }

  function applyIncomingContent(next) {
    // Anything typed and not yet sent goes up first. setContent below replaces
    // the whole document, so characters still waiting would be wiped out of the
    // editor without ever having reached the save or the undo history.
    updates.flush();
    // Where the reader was, before setContent takes them to the top. A cloud
    // download of a note that is already open goes through here, and losing
    // somebody's place every time another device saved is the complaint this
    // answers.
    // Whichever is still owed: a position from before this component had
    // anything to show, or wherever the reader actually was a moment ago.
    const wasAt = pendingScroll || wrapEl?.scrollTop || 0;
    // Laid out whole again for the new writing, so its heights are real.
    wrapEl?.classList.remove('skip-offscreen');
    putStoredContent(next || '');
    // Sent now rather than in fifty milliseconds, for the reason written up in
    // applyHistory: the three lines below were written to run after the update
    // setContent emits, and that ordering is what turns a note stored as legacy
    // markdown into the HTML the app keeps now.
    updates.flush();
    putTheReaderBack(wasAt);
    skipOffscreenOnceSettled();
    lastPushedContent = next;
    // The change came from outside — a cloud download, or the workspace undo
    // restoring a snapshot — so the history is told about it rather than
    // being left pointing at a version this block no longer has.
    syncTextHistory(historyKey, next || '');
  }

  onDestroy(() => {
    clearTimeout(settleTimer);
    if (typeof window !== 'undefined') window.removeEventListener(SCREENSHOT_EVENT, onScreenshot);
    // Before the editor goes, or there is nothing left to serialise. Switching
    // modes and moving a block on the canvas both come through here, and either
    // one landing mid-word would have taken the word with it.
    updates.flush();
    updates.stop();
    releasePlace();
    separatorWatcher?.disconnect();
    window.removeEventListener('resize', fitSeparatorsSoon);
    detachCaret();
    editor?.destroy();
  });

  /**
   * Puts the reader back where they were, once there is somewhere to put them.
   *
   * Two things make this harder than one line:
   *
   * - **The content is not there yet.** At mount the document has not been laid
   *   out, so the scroller is still its empty height, and setting scrollTop to
   *   900 on an element with nothing to scroll clamps it to 0. Silently. So it
   *   waits for the room to exist, and gives up after about half a second
   *   rather than watching for ever.
   * - **Content arriving later wipes it.** `setContent` puts the scroller back
   *   to the top, and that is exactly what a cloud download does to a note that
   *   is already open. "When it syncs it shouldn't reset the scrolls that you
   *   have" is this case, and the caller below re-arms with wherever the reader
   *   was a moment earlier.
   */
  let pendingScroll = 0;
  let pendingTries = 0;
  let restoreScheduled = false;

  function putTheReaderBack(target) {
    const wanted = Number(target) || 0;
    if (wanted <= 1 || !wrapEl) return;

    // The target is kept rather than chased by a loop that can run out. A
    // note's content is stored as a blob and arrives after the editor has
    // mounted, so a fixed number of frames from mount expires while the
    // scroller is still empty and the position is lost with no sign of it.
    // Every call restarts the budget, so content arriving late extends the
    // wait instead of ending it.
    pendingScroll = wanted;
    pendingTries = 40;

    // Straight away first, and only then on a timer.
    //
    // The content is already in the editor by the time this is called, so the
    // room for it usually exists and the position can be put back before
    // anything is painted. Going through the timer unconditionally cost 50ms
    // every time -- invisible on a reload, and a visible jump on the canvas,
    // where moving a block rebuilds it and every text block on screen restores
    // itself at once. Reported as "after every move of a block the scroll jumps
    // in text blocks".
    //
    // The timer stays for the case it was written for: a note whose writing is
    // stored as a blob arrives after the editor has mounted, and there is no
    // room to scroll into until it does.
    attemptRestore();
    if (pendingScroll) scheduleRestore();
  }

  /**
   * A timer, deliberately, and not requestAnimationFrame.
   *
   * rAF does not run in a tab that is not being painted — backgrounded, behind
   * another window, or restored into a tab the person has not looked at yet. A
   * restore built on it simply never happens there, with nothing to show for
   * it, and "it forgot where I was" is the same symptom as never having
   * remembered. Timers are throttled in the background rather than stopped.
   */
  function scheduleRestore() {
    if (restoreScheduled) return;
    restoreScheduled = true;
    setTimeout(attemptRestore, 50);
  }

  function attemptRestore() {
    restoreScheduled = false;
    if (!wrapEl || !pendingScroll) return;

    if (wrapEl.scrollHeight - wrapEl.clientHeight >= pendingScroll) {
      wrapEl.scrollTop = pendingScroll;
      holdPlace(pendingScroll);
      pendingScroll = 0;
      return;
    }

    pendingTries -= 1;
    if (pendingTries > 0) scheduleRestore();
    else pendingScroll = 0;
  }

  /**
   * Holds the reader where they were put back while the writing settles --
   * pictures arriving give it height after the position was set, and every
   * line below them moves. See utils/scrollHold.js.
   *
   * Two things, both needed:
   *
   * - **The browser's scroll anchoring is off for the hold.** Left on, it
   *   keeps whichever line was on screen in place as a picture above it grows
   *   -- and that line is the wrong one, since the position was set with the
   *   pictures missing. Measured: put back to 1200, a picture arriving moved
   *   it to 1837.
   * - **Each picture arriving puts the position back.** Its load event, caught
   *   on the way down, since it does not bubble. No size observer: the
   *   writing's own box is held to the scroller's height and never changes
   *   size, so one would never fire.
   */
  let holdTarget = 0;
  let holdUntil = 0;
  let holdReleased = true;

  function holdPlace(target) {
    releasePlace();
    if (!wrapEl) return;
    holdTarget = target;
    holdUntil = Date.now() + HOLD_MS;
    holdReleased = false;
    wrapEl.style.overflowAnchor = 'none';
    wrapEl.addEventListener('load', keepPlace, true);
    wrapEl.addEventListener('error', keepPlace, true);
    setTimeout(() => { if (Date.now() >= holdUntil) releasePlace(); }, HOLD_MS + 50);
  }

  function keepPlace() {
    if (!wrapEl) return;
    const now = Date.now();
    if (holdReleased || now > holdUntil) return releasePlace();
    const top = heldScrollTop({
      target: holdTarget,
      until: holdUntil,
      now,
      room: wrapEl.scrollHeight - wrapEl.clientHeight,
      released: holdReleased
    });
    if (top !== null && Math.abs(wrapEl.scrollTop - top) > 1) wrapEl.scrollTop = top;
  }

  // The reader doing anything themselves ends the hold -- their scroll is
  // theirs.
  function releasePlace() {
    if (holdReleased) return;
    holdReleased = true;
    holdTarget = 0;
    if (!wrapEl) return;
    wrapEl.style.overflowAnchor = '';
    wrapEl.removeEventListener('load', keepPlace, true);
    wrapEl.removeEventListener('error', keepPlace, true);
  }

  function onScroll() {
    if (!wrapEl) return;
    // Only from a scroller that has somewhere to scroll.
    //
    // A block that is being torn down, or whose content has just been replaced
    // by a shorter document, reports a scroll to 0 on its way past. Whoever is
    // listening cannot tell that from somebody deliberately going back to the
    // top, and treating it as the latter is how a remembered position gets
    // thrown away at exactly the moment it is needed — on a remount, which is
    // what a cloud download causes.
    //
    // Whether there is anything to scroll is a fact about the element, so it is
    // asked here rather than guessed at further up.
    if (wrapEl.scrollHeight - wrapEl.clientHeight <= 1) return;
    dispatch('scroll', wrapEl.scrollTop ?? 0);
  }
</script>

<style>
  .tiptap-wrap {
    flex: 1 1 auto;
    min-height: 0;
    display: flex;
    flex-direction: column;
    overflow-y: auto;
    /* Reaching the top or bottom of a note stops there. Without this the
       browser hands the rest of the gesture to whatever is underneath, so
       scrolling to the end of the text carried on into the canvas. */
    overscroll-behavior: contain;
    /* The editor does not decide what it sits on.
     *
     * This used to fall back to the canvas colour, which is right in Single
     * Note mode — where the note *is* the canvas — and wrong everywhere else:
     * inside a block it painted the canvas over the block, so a text block's
     * writing area came out the colour of the board while its header kept the
     * block's own colour. Only text blocks showed it, because only they hold an
     * editor; a music or image block was never affected.
     *
     * BlockShell did carry an override, but at the same specificity — two
     * classes each — so which one won came down to the order the stylesheets
     * happened to load. That is why it looked intermittent.
     *
     * Transparent and inherit instead: Single Note mode sets --editor-paper
     * and --editor-ink on every note it draws -- named for this one purpose,
     * not borrowed from a block's colours, which would paint a see-through
     * block solid -- and anywhere else the editor shows the colours of
     * whatever contains it.
     */
    background: var(--editor-paper, transparent);
    color: var(--editor-ink, inherit);
    box-sizing: border-box;
    /* The app's own face, which carries every weight between 100 and 900 —
       see the @font-face in app.css. Arial was named here and has two. */
    font-family: 'Inter', system-ui, Arial, Helvetica, sans-serif;
    font-size: 1.05rem;
    line-height: 1.6;
    cursor: text;
  }

  /* Inline variant: no scroller of its own and no imposed height, so a task
     row grows to fit exactly the lines it holds. */
  .tiptap-wrap.tiptap-inline {
    flex: 1 1 auto;
    overflow: visible;
    background: none;
    color: inherit;
    font-size: inherit;
    line-height: inherit;
    font-family: inherit;
  }
  .tiptap-wrap.tiptap-inline :global(.tiptap-inner) {
    padding: 0;
    min-height: 0;
  }

  .tiptap-mount {
    flex: 1 1 auto;
    display: flex;
    flex-direction: column;
    min-height: 0;
    /* Where Austavia's caret is placed from (utils/smoothCaret.js). */
    position: relative;
  }

  /* The browser's caret, as tall as the whole line and jumping, is not drawn;
     Austavia's is (utils/smoothCaret.js). In the writing's colour. */
  :global(.ProseMirror.has-austavia-caret) {
    caret-color: transparent;
  }
  :global(.austavia-caret) {
    position: absolute;
    left: 0;
    top: 0;
    width: 2px;
    border-radius: 1px;
    background: currentColor;
    pointer-events: none;
    opacity: 0;
    z-index: 3;
    will-change: transform;
    transition: transform var(--caret-glide, 80ms) cubic-bezier(0.2, 0.7, 0.2, 1), height var(--caret-glide, 80ms) ease;
  }
  :global(.austavia-caret.resting) {
    animation: austavia-caret-blink 1.06s steps(1, end) infinite;
  }
  @keyframes -global-austavia-caret-blink {
    0%, 55% { opacity: 1; }
    56%, 100% { opacity: 0; }
  }

  /* Padding lives on the contenteditable itself (not the wrap around it) so
     the padding band is part of the same clickable text surface — clicking
     anywhere in the block, including its edges, hits real editable content
     and gets native/ProseMirror click-to-position instead of falling back
     to a plain (and imprecise) editor.commands.focus() on the outer wrap. */
  :global(.tiptap-inner) {
    /* As tall as the writing, never squeezed to the block's height.
     *
     * It was `1 1 auto`, and the min-height below, being explicit, switched
     * off the floor a flex item normally has at its content -- so the editor
     * shrank to the scroller and its writing overflowed it. Scrolled down, the
     * editor's own box sat above the visible part: a click on a gap between
     * paragraphs landed on the scroller, whose fallback focus scrolled to a
     * caret at the top, and the first click into an unfocused note fell
     * outside the box and placed no caret at all. Reported on 2026-10-05:
     * "it just scrolls all the way up and puts a caret up when I clicked a
     * lot lower". */
    flex: 1 0 auto;
    /* Contains the floated pictures. This is the clearfix that used to sit
       after the text, without the empty block at the end of the content. */
    display: flow-root;
    outline: none;
    min-height: 80px;
    padding: 12px;
    box-sizing: border-box;
    white-space: pre-wrap;
    /* word-break: break-word throws off Chrome's contenteditable caret
       hit-testing near line/text ends (clicking after the last character
       lands one position short). overflow-wrap achieves the same
       long-word wrapping without that bug. */
    overflow-wrap: anywhere;
    cursor: text;
  }

  :global(.tiptap-inner p) { margin: 0; }

  /* A negative margin on the last line was tried here, to give back the leading
     under it. It does nothing: a scroller's overflow area is the union of the
     boxes inside it, and margins — positive or negative — are not part of it.
     The only way to make a scrollbar appear later is to make the boxes smaller,
     which is what the line height and the padding do. */

  /* Images and their drag-to-resize corner */
  :global(.tiptap-img-wrap) {
    position: relative;
    display: inline-block;
    max-width: 100%;
    line-height: 0;
    vertical-align: baseline;
  }

  /* Position relative to the surrounding text. Floating is what lets a
     paragraph actually run beside the image instead of under it. */
  :global(.tiptap-img-wrap[data-align='left']) {
    float: left;
    margin: 4px 14px 6px 0;
  }
  :global(.tiptap-img-wrap[data-align='right']) {
    float: right;
    margin: 4px 0 6px 14px;
  }
  :global(.tiptap-img-wrap[data-align='center']) {
    display: block;
    float: none;
    /* fit-content, or the block fills the line and the auto margins collapse
       to zero — leaving the image sitting on the left instead of centred. */
    width: fit-content;
    margin: 10px auto;
  }


  /* Alignment bar, only while the pointer is on the image */
  :global(.tiptap-img-bar) {
    position: absolute;
    top: 4px;
    left: 4px;
    display: flex;
    gap: 2px;
    padding: 2px;
    border-radius: 6px;
    background: rgba(0, 0, 0, 0.65);
    opacity: 0;
    transition: opacity 0.15s ease;
    z-index: 2;
    line-height: 1;
    /* The picture's controls are not writing: a selection across the picture
       must neither highlight nor copy them. */
    user-select: none;
    -webkit-user-select: none;
  }
  :global(.tiptap-img-wrap:hover .tiptap-img-bar) { opacity: 1; }
  :global(.tiptap-img-align::before) { content: attr(data-glyph); }
  /* After a picture that ends a line, ProseMirror adds a stand-in picture and
     a line break so the caret has somewhere to sit. Neither is in the note,
     but a selection painted the break as a bar one space wide beside the
     picture (2026-11-26). Both stay -- the caret needs them -- and the break
     is given no width. Only the one after a picture: an empty line's break
     sets its caret's height. */
  :global(.ProseMirror-separator + .ProseMirror-trailingBreak) { font-size: 0; }
  :global(.tiptap-img-align) {
    all: unset;
    cursor: pointer;
    padding: 2px 5px;
    border-radius: 4px;
    color: #ffffff;
    font-size: 0.78rem;
    line-height: 1.1;
  }
  :global(.tiptap-img-align:hover) { background: rgba(255, 255, 255, 0.2); }
  :global(.tiptap-img-align.is-active) { background: rgba(255, 255, 255, 0.32); }
  :global(.tiptap-img-wrap img) {
    max-width: 100%;
    height: auto;
    border-radius: 6px;
    display: block;
  }
  :global(.tiptap-img-handle) {
    position: absolute;
    right: -5px;
    bottom: -5px;
    width: 14px;
    height: 14px;
    border-radius: 50%;
    background: var(--editor-ink, #ffffff);
    border: 2px solid var(--editor-paper, #000000);
    cursor: nwse-resize;
    user-select: none;
    -webkit-user-select: none;
    opacity: 0;
    transition: opacity 0.15s ease;
  }
  /* Stays out of the way until you actually reach for the image. */
  :global(.tiptap-img-wrap:hover .tiptap-img-handle) { opacity: 1; }

  /* The fold-away arrow: the arrow beside its title, what it holds under the
     title, all in the writing's own colour. */
  :global(.tiptap-inner [data-type='details']) {
    display: flex;
    gap: 0.2em;
    align-items: flex-start;
    margin: 0.2em 0;
  }
  :global(.tiptap-inner [data-type='details'] > button) {
    all: unset;
    flex: none;
    width: 1.1em;
    text-align: center;
    cursor: pointer;
    color: inherit;
    opacity: 0.7;
    user-select: none;
    -webkit-user-select: none;
  }
  :global(.tiptap-inner [data-type='details'] > button::before) {
    content: '▸';
    display: inline-block;
    transition: transform 0.15s ease;
  }
  :global(.tiptap-inner [data-type='details'].is-open > button::before) { transform: rotate(90deg); }
  :global(.tiptap-inner [data-type='details'] > button:hover) { opacity: 1; }
  :global(.tiptap-inner [data-type='details'] > div) { flex: 1; min-width: 0; }
  :global(.tiptap-inner [data-type='details'] summary) { display: block; list-style: none; font-weight: 600; }
  :global(.tiptap-inner [data-type='detailsContent'][hidden]) { display: none; }

  :global(.tiptap-inner h1) { font-size: 1.7em; font-weight: 700; margin: 0.6em 0 0.3em; }
  :global(.tiptap-inner h2) { font-size: 1.35em; font-weight: 700; margin: 0.5em 0 0.25em; }
  :global(.tiptap-inner h3) { font-size: 1.15em; font-weight: 600; margin: 0.4em 0 0.2em; }

  :global(.tiptap-inner em) { font-style: italic; }
  :global(.tiptap-inner s) { text-decoration: line-through; }
  :global(.tiptap-inner code) {
    font-family: monospace;
    background: rgba(255,255,255,0.1);
    border-radius: 3px;
    padding: 1px 4px;
    font-size: 0.9em;
  }
  :global(.tiptap-inner pre) {
    background: rgba(255,255,255,0.07);
    border-radius: 6px;
    padding: 10px 12px;
    overflow-x: auto;
    margin: 0.5em 0;
  }
  :global(.tiptap-inner pre code) { background: none; padding: 0; }

  :global(.tiptap-inner ul, .tiptap-inner ol) { padding-left: 1.4em; margin: 0.3em 0; }
  :global(.tiptap-inner li) { margin: 0.15em 0; }

  /* Checkboxes are styled once, for the editor and every read-only copy of
     written text alike, in app.css. */

  /* These three were white, which is a colour that belongs to no theme and was
     invisible on half of them. currentColor is the writing's own colour
     wherever the editor happens to be — a block's, a note's, a mode's — so they
     follow it without being told, which is the rule in CLAUDE.md. */
  :global(.tiptap-inner blockquote) {
    border-left: 3px solid color-mix(in srgb, currentColor 30%, transparent);
    margin: 0.4em 0;
    padding-left: 10px;
    color: color-mix(in srgb, currentColor 70%, transparent);
  }

  :global(.tiptap-inner hr) {
    border: none;
    /* The browser's own stylesheet gives an <hr> `color: gray`, so currentColor
       on one is grey rather than the writing's colour — measured, after this
       rule looked right and came out the wrong colour anyway. */
    color: inherit;
    border-top: 1px solid color-mix(in srgb, currentColor 35%, transparent);
    margin: 0.8em 0;
  }

  /* The separator that shares a line. Its width is written on by the node view
     — it is the room left on the line, which no length can express — so there
     is none here. Centred on the line so it reads as a divider rather than an
     underscore. */
  :global(.tiptap-inline-sep),
  :global([data-inline-separator]) {
    display: inline-block;
    height: 0;
    margin: 0 0 0 0.45em;
    vertical-align: middle;
    border-top: 1px solid color-mix(in srgb, currentColor 35%, transparent);
  }

  /* The bullet takes the weight of what it belongs to: next to a title it is a
     title's bullet. The marker is drawn from the item's own font, so this is
     the whole of it. */
  :global(.tiptap-inner li:has(> h1, > h2, > h3)) {
    font-weight: 700;
  }

  /* A long note, once open: paragraphs off screen are not laid out again on
     every letter, at the height they last had (skipOffscreenOnceSettled).
     The browser records that height only for an element that already asks
     for it while it is drawn, so every paragraph asks from the first layout
     -- which on its own changes nothing -- and the skipping is switched on
     after. Asked on the second only, the heights were guesses: a 11,981px
     note measured 9,297 and reopened 87 paragraphs from where it was left. */
  :global(.tiptap-inner > *) {
    contain-intrinsic-size: auto 1.6em;
  }
  :global(.tiptap-wrap.skip-offscreen .tiptap-inner > *) {
    content-visibility: auto;
  }

  /* Empty placeholder */
  :global(.tiptap-inner p.is-editor-empty:first-child::before) {
    content: attr(data-placeholder);
    color: color-mix(in srgb, currentColor 40%, transparent);
    pointer-events: none;
    float: left;
    height: 0;
  }
</style>

<!-- svelte-ignore a11y-click-events-have-key-events -->
<!-- svelte-ignore a11y-no-static-element-interactions -->
<div class="tiptap-wrap" class:tiptap-inline={variant === 'inline'} bind:this={wrapEl} on:scroll={onScroll}
  data-history-key={historyKey || undefined}
  on:wheel|passive={releasePlace} on:touchstart|passive={releasePlace} on:pointerdown={releasePlace} on:keydown={releasePlace}
  on:click={() => editor?.commands.focus(null, { scrollIntoView: false })}>
  <div class="tiptap-mount" bind:this={element}></div>
</div>
