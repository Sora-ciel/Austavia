<script>
  /**
   * Everything a canvas block has regardless of what is inside it: where it
   * sits, how big it is, its two colours, its header, dragging, resizing,
   * focus, and the update it sends when any of that changes.
   *
   * This was written five times over — once in each block component — and the
   * copies were identical in behaviour and different in spelling, which is the
   * state a thing is in just before it starts being different in behaviour
   * too. A fix to dragging had to be made five times, and the fifth was the one
   * that got missed.
   *
   * A block type now supplies only what makes it that type: a label, whatever
   * fields it saves, and a body. The maths is in utils/blockGeometry.js where
   * it can be tested; the listening lives here, where there is a DOM.
   *
   * The body reaches what it needs through slot props rather than reaching back
   * into the shell:
   *
   *   commit(keys, opts)  save these fields — live edits pass
   *                       { pushToHistory: false }, releases pass nothing
   *   ensureFocus()       ask the parent to focus this block
   *   size, position      the live values, for a body that must lay itself out
   */
  import { createEventDispatcher, tick } from 'svelte';
  import { isPrimaryPointer } from '../utils/pointer.js';
  import { shouldPlaceCaret, pointIsInside } from '../utils/blockFocusClick.js';
  import {
    MIN_WIDTH,
    MIN_HEIGHT,
    canvasPoint,
    grabOffset,
    draggedPosition,
    resizedSize,
    aspectSize
  } from '../utils/blockGeometry.js';
  import ColorField from './ColorField.svelte';

  export let id;
  export let initialPosition = { x: 100, y: 100 };
  export let initialSize = { width: 300, height: 200 };
  export let initialBgColor = '#000000';
  export let initialTextColor = '#ffffff';
  export let focused = false;
  export let canvasScale = 1;

  /** Shown in the header. The block's type, in the user's words. */
  export let label = '';
  /**
   * The fields this block type saves beyond the frame's own — `content` for
   * text, `src` for an image, `tasks` for a list. Passed in from the body so
   * that one update carries the whole block, whichever part of it moved.
   */
  export let fields = {};
  /** A type may refuse to be made as small as the default floor allows. */
  export let minWidth = MIN_WIDTH;
  export let minHeight = MIN_HEIGHT;
  /** Extra classes for a type that styles its own frame. */
  export let className = '';
  /**
   * A block that keeps its content's shape as it is resized -- a picture --
   * gives the shape here, width over height; the header is added on top.
   */
  export let aspect = null;
  /**
   * 'canvas': placed where it was dragged, framed, with a header. 'page': in
   * the flow of a page, as wide as its place, nothing drawn round it (PENDING,
   * "Page mode").
   */
  export let placement = 'canvas';
  /**
   * On a page, a block is as tall as what is in it -- except one whose body
   * fills whatever height it is given (a clock's face, an embedded page),
   * which keeps the height it has on the Canvas.
   */
  export let pageKeepsHeight = false;
  /**
   * On a page, the type draws its controls itself rather than over the
   * block's top right: a clock, whose own alarm corner is there.
   */
  export let ownPageTools = false;
  $: onPage = placement === 'page';
  // On a page a block is drawn in the page's colours, not its own: asked
  // 2026-11-04, "text blocks and other blocks and all won't have the colors
  // on the borders". Its own colours stay in the block for the Canvas.
  $: frameStyle = onPage
    ? `--bg: transparent; --text: var(--mode-text-color, currentColor);${pageKeepsHeight ? ` height:${size.height}px;` : ''}`
    : `left:${position.x}px; top:${position.y}px; width:${size.width}px; height:${size.height}px; --bg: ${bgColor}; --text: color-mix(in srgb, ${textColor} var(--block-text-opacity, 100%), transparent);`;

  const dispatch = createEventDispatcher();

  let position = { ...initialPosition };
  let size = { ...initialSize };
  let bgColor = initialBgColor;
  let textColor = initialTextColor;
  // Followed, not only taken once: a theme repaints blocks by changing these,
  // and a block that only read them when it was built had to be rebuilt to
  // show it -- which made text blocks with pictures jump on every theme change
  // (2026-10-05). See utils/blockVersions.js.
  $: bgColor = initialBgColor;
  $: textColor = initialTextColor;

  let dragging = false;
  let resizing = false;
  let offset = { x: 0, y: 0 };
  let resizeStart = {};
  // A drag and a click arrive as the same gesture; without this, letting go
  // after moving a block would also count as clicking it.
  let suppressClick = false;
  let hasDragged = false;
  let hasResized = false;

  /**
   * Sends the block's update. `extra` is for a body calling from its script
   * straight after changing a field, so the update carries the new value
   * whatever the timing of `fields`.
   */
  export function commit(changedKeys, { pushToHistory } = {}, extra = {}) {
    const keys = Array.isArray(changedKeys) && changedKeys.length ? changedKeys : [];
    const detail = { id, position, size, bgColor, textColor, ...fields, ...extra };

    if (keys.length) detail.changedKeys = keys;
    if (pushToHistory !== undefined) detail.pushToHistory = pushToHistory;

    dispatch('update', detail);
  }

  /** The block's own element, for finding the writing slotted inside it. */
  let rootEl;

  export function ensureFocus() {
    if (!focused) dispatch('focusToggle', { id });
  }

  /** For a body that sizes the block itself -- a picture fitting its frame to what was loaded. */
  export function setSize(next) {
    size = { width: next.width, height: next.height };
  }

  /** How tall the header is drawn, for a body that sizes the block round its content. */
  export function headerHeight() {
    return headerEl?.offsetHeight || 30;
  }

  let headerEl;

  function settle() {
    suppressClick = true;
    requestAnimationFrame(() => (suppressClick = false));
  }

  function onDragStart(e) {
    // Right-click is canvas pan, not block drag.
    if (!isPrimaryPointer(e)) return;
    if (dragging) return;
    ensureFocus();
    dragging = true;
    hasDragged = false;

    offset = grabOffset(canvasPoint(e, canvasScale), position);

    // Pointer events cover the mouse; listening to both handled every move
    // twice. Touch stays for its non-passive move, which stops the page
    // scrolling under a finger dragging a block.
    window.addEventListener('touchmove', onDragMove, { passive: false });
    window.addEventListener('touchend', onDragEnd);
    window.addEventListener('pointermove', onDragMove);
    window.addEventListener('pointerup', onDragEnd);

    if (typeof e.pointerId === 'number' && e.currentTarget?.setPointerCapture) {
      e.currentTarget.setPointerCapture(e.pointerId);
    }
  }

  function onDragMove(e) {
    if (!dragging) return;
    position = draggedPosition(canvasPoint(e, canvasScale), offset);
    hasDragged = true;
    if (e.cancelable) e.preventDefault(); // stop the page scrolling on mobile
  }

  function onDragEnd() {
    dragging = false;
    resizing = false;
    document.body.style.userSelect = '';
    window.removeEventListener('mousemove', onDragMove);
    window.removeEventListener('mouseup', onDragEnd);
    window.removeEventListener('touchmove', onDragMove);
    window.removeEventListener('touchend', onDragEnd);
    window.removeEventListener('pointermove', onDragMove);
    window.removeEventListener('pointerup', onDragEnd);
    commit(['position']);
    if (hasDragged) {
      hasDragged = false;
      settle();
    }
  }

  function onResizeStart(e) {
    e.stopPropagation();
    ensureFocus();
    resizing = true;
    hasResized = false;
    document.body.style.userSelect = 'none';

    const point = canvasPoint(e, canvasScale);
    resizeStart = { x: point.x, y: point.y, ...size };

    window.addEventListener('mousemove', onResizeMove);
    window.addEventListener('mouseup', onResizeEnd);
    window.addEventListener('touchmove', onResizeMove, { passive: false });
    window.addEventListener('touchend', onResizeEnd);
  }

  function onResizeMove(e) {
    if (!resizing) return;
    const point = canvasPoint(e, canvasScale);
    if (aspect > 0) {
      const next = aspectSize(resizeStart.width + (point.x - resizeStart.x), aspect, headerHeight());
      if (!next) return;
      size = next;
    } else {
      size = resizedSize(point, resizeStart, { minWidth, minHeight });
    }
    hasResized = true;
    if (e.cancelable) e.preventDefault();
  }

  function onResizeEnd() {
    resizing = false;
    document.body.style.userSelect = '';
    window.removeEventListener('mousemove', onResizeMove);
    window.removeEventListener('mouseup', onResizeEnd);
    window.removeEventListener('touchmove', onResizeMove);
    window.removeEventListener('touchend', onResizeEnd);
    commit(['size']);
    if (hasResized) {
      hasResized = false;
      settle();
    }
  }

  function deleteBlock() {
    dispatch('delete', { id });
  }

  /**
   * Focusing a block also puts the caret where the click landed.
   *
   * An unfocused block's writing is untouchable on purpose -- see the note on
   * `.note:not(.focused) .tiptap-wrap` below -- so the click that focuses it
   * cannot also reach the writing, and the caret used to wait for a second
   * click. The rule stays; this finishes the job the browser would have done
   * if the writing had been reachable.
   *
   * Reached through the DOM rather than through a prop because the writing
   * belongs to whatever was slotted in here, and the shell is the only thing
   * that knows a click happened on a block that was not focused yet.
   */
  function placeCaretWhereClicked(clientX, clientY) {
    const editorEl = rootEl?.querySelector('.ProseMirror');
    const editor = editorEl?.editor;
    if (!editor) return;

    if (!pointIsInside({ x: clientX, y: clientY }, editorEl.getBoundingClientRect())) return;

    const at = editor.view.posAtCoords({ left: clientX, top: clientY });
    // Nowhere to put it: focus without moving, rather than let focus() scroll
    // to wherever the caret was last -- the top, for a note never clicked in.
    if (typeof at?.pos !== 'number') {
      editor.commands.focus(null, { scrollIntoView: false });
      return;
    }
    editor.chain().focus(null, { scrollIntoView: false }).setTextSelection(at.pos).run();
  }

  function handleClick(event) {
    if (suppressClick) return;
    if (event.defaultPrevented) return;

    const wasFocused = focused;
    ensureFocus();

    // `dragged` is not passed: a click that follows a drag has already been
    // turned away by the suppressClick check above, and passing a value that is
    // always false here would read as though this handled the case.
    if (!shouldPlaceCaret({ wasFocused, insideWriting: true })) return;
    // After the focus has been applied, because until then the writing is still
    // untouchable and asking it where a point falls is asking about a box that
    // is about to change.
    tick().then(() => placeCaretWhereClicked(event.clientX, event.clientY));
  }

  function handleKeydown(event) {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    // Only the frame itself; a key pressed inside the body belongs to the body.
    if (event.target !== event.currentTarget) return;
    event.preventDefault();
    handleClick(event);
  }
</script>

<div
  class="note {className}"
  class:focused
  class:on-page={onPage}
  class:moving={dragging || resizing}
  bind:this={rootEl}
  data-block-id={id}
  style={frameStyle}
  role="button"
  tabindex="0"
  aria-pressed={focused}
  on:click={handleClick}
  on:keydown={handleKeydown}
>
  {#if onPage}
    <!-- No header on a page: the type's own controls (a picture's ⏏) show
         over the block's corner while the pointer is on it. -->
    {#if $$slots['header-controls'] && !ownPageTools}
      <div class="page-tools" role="presentation" on:click|stopPropagation on:keydown|stopPropagation>
        <slot name="header-controls" {commit} {ensureFocus} />
      </div>
    {/if}
  {:else}
  <div
    class="header"
    bind:this={headerEl}
    on:mousedown={onDragStart}
    on:pointerdown={onDragStart}
    on:touchstart={onDragStart}
    role="presentation"
  >
    <span>{label}</span>
    <div
      class="header-controls"
      on:mousedown|stopPropagation
      on:pointerdown|stopPropagation
      on:touchstart|stopPropagation
      role="presentation"
    >
      <slot name="header-controls" {commit} {ensureFocus} />
      <ColorField
        value={bgColor}
        title="Background"
        placement="side"
        on:input={(e) => { bgColor = e.detail; commit(['bgColor'], { pushToHistory: false }); }}
        on:change={(e) => { bgColor = e.detail; commit(['bgColor']); }}
      />
      <ColorField
        value={textColor}
        title="Text"
        placement="side"
        on:input={(e) => { textColor = e.detail; commit(['textColor'], { pushToHistory: false }); }}
        on:change={(e) => { textColor = e.detail; commit(['textColor']); }}
      />
      <button class="delete-btn" on:click|stopPropagation={deleteBlock}>×</button>
    </div>
  </div>

  {/if}

  <slot {commit} {ensureFocus} {size} {position} />

  {#if !onPage}
  <div
    class="resize-handle"
    role="presentation"
    on:mousedown={onResizeStart}
    on:touchstart={onResizeStart}
  ></div>
  {/if}
</div>

<style>
  .note {
    /* scrollbars inside the block follow the block's own colors */
    --sb-track: var(--bg);
    --sb-thumb: var(--text);
    position: absolute;
    border: var(--block-border-width, 1px) solid var(--block-border-color, var(--text));
    border-radius: var(--block-border-radius, 12px);
    box-shadow: var(--block-shadow, 0 0 2px 1px var(--text), 0 0 6px 2px var(--text));
    display: flex;
    flex-direction: column;
    overflow: hidden;
    background-color: color-mix(in srgb, var(--block-surface, var(--bg)) var(--block-bg-opacity, 100%), transparent);
    text-shadow: var(--block-text-shadow, none);
    color: var(--text);
    outline: 2px solid transparent;
    transition: box-shadow 0.15s ease, outline 0.15s ease;
    font-family: var(--block-body-font, inherit);
  }
  /* A block on a layer of its own while it is moved or resized, so the move
     does not repaint its glow and the blocks around it -- what made dragging
     lag in the Linux app (benchmark, 2026-11-17). Only then: on its own layer
     a block is drawn once at its normal size and stretched when the Canvas
     is zoomed, so zooming in left the writing blurred, above all in the Linux
     app (reported 2026-11-26, "the resolution doesn't go higher ... it's as
     if it wasn't working as html"). Off a layer it is drawn at the zoom, sharp.
     Safe because everything that floats over a block is moved to the app's
     root (utils/portal.js). */
  .note.moving {
    will-change: transform;
  }
  /* The Linux app only: a picture block keeps its layer at rest too. Off a
     layer, WebKitGTK flashed pictures out while scrolling a Canvas full of
     them; on one, as every block was in the 2026-11-17 build, it does not
     (asked 2026-12-12, "make the linux version go to that slow but no flash
     thing"; PENDING 3b). Pictures only, so writing stays sharp when zoomed;
     a picture may soften a little when zoomed far in. Windows and the phone
     never flashed (utils/linuxApp.js). */
  :global(html.linux-app) .note:global(.picture-block) {
    will-change: transform;
  }
  .note.focused {
    outline: 2px solid var(--block-focus-outline, rgba(110, 168, 255, 0.85));
    box-shadow: var(--block-focus-shadow, 0 0 0 2px rgba(110, 168, 255, 0.35), 0 0 12px rgba(110, 168, 255, 0.5));
  }
  /* On a page: in the flow, as wide as its place, nothing drawn round it --
     the page is the surface (PENDING, "Page mode"). */
  .note.on-page,
  .note.on-page.focused {
    position: relative;
    will-change: auto;
    border: none;
    border-radius: 4px;
    box-shadow: none;
    outline: none;
    background: transparent;
    overflow: visible;
    text-shadow: none;
  }
  .page-tools {
    position: absolute;
    top: 4px;
    right: 4px;
    z-index: 2;
    display: flex;
    gap: 4px;
    opacity: 0;
    transition: opacity 0.15s;
    background: color-mix(in srgb, var(--canvas-inner-bg, #000) 80%, transparent);
    border-radius: 6px;
  }
  .note.on-page:hover .page-tools,
  .note.on-page:focus-within .page-tools {
    opacity: 1;
  }
  /* The writing on a page is always reachable -- a click anywhere in it puts
     the caret there -- and grows with what is written instead of scrolling. */
  :global(.note.on-page .tiptap-wrap) {
    pointer-events: auto !important;
    overflow: visible;
    flex: none;
  }
  :global(.note.on-page .tiptap-wrap:not(.tiptap-inline)) {
    font-size: 1.05rem;
    font-weight: 400;
    line-height: 1.6;
  }
  /* The first line starts at the top of its letters rather than of its
     line box, so writing beside a picture starts level with the picture's
     top edge (asked 2026-11-10). Where text-box-trim is unknown, the line
     box's top is close enough. */
  /* A little below the trimmed top (asked again 2026-11-10: "the
     uppercase letters are still a bit higher than where the image starts"):
     the capitals' flat tops are drawn just above the cap line. */
  /* As tall as its lines and no taller: one line when it holds nothing or
     one line, the number written when more (asked 2026-11-21). The Canvas's
     80px floor -- three lines -- left a gap under a one-line block, and a
     picture below started that much lower. */
  /* And on a page the room between blocks is the same whatever the writing
     is -- a heading or a line of text -- and small: asked 2026-11-22, "the
     same for all h's and for normal text". A heading's own
     margins are kept between lines inside a block, not at its ends; the
     writing is trimmed to its letters at both ends -- the capitals' tops,
     and the bottom of letters that hang below the line (g, y), so those do
     not reach into a picture under it. Then room of its own: 5px of empty
     space above the letters and 4px below them, with the page's 1px a side
     -- 2px was tried first ("not enough"), then 4px, then 5px; Sora settled
     on 5 above and 4 below ("make it 4px on the bottom only"). */
  :global(.note.on-page .tiptap-inner) {
    min-height: 0;
    padding: 3px 2px 2px;
    text-box-trim: trim-both;
    text-box-edge: cap text;
  }
  :global(.note.on-page .tiptap-inner > :first-child) {
    margin-top: 0;
  }
  :global(.note.on-page .tiptap-inner > :last-child) {
    margin-bottom: 0;
  }
  .header {
    padding: 6px 10px;
    background: color-mix(in srgb, var(--block-header-bg, var(--bg)) var(--block-header-opacity, 100%), transparent);
    color: var(--block-header-text, var(--text));
    font-size: 0.85rem;
    cursor: move;
    touch-action: none;
    display: flex;
    justify-content: space-between;
    align-items: center;
    font-family: var(--block-header-font, var(--block-body-font, inherit));
    letter-spacing: var(--block-header-letter-spacing, 0.08em);
    text-transform: var(--block-header-transform, uppercase);
  }
  /* Every control in a header one size, in one line, its sign centred in it
     -- asked 2026-11-11: "align all elements and make elements have the same
     height and center well each element ... on every type of blocks". They
     were 22, 26 and 41 pixels tall (colour, ×, a picture's ⏏), and the
     tallest stretched the others and made that header taller than the rest.
     Set once here for every block type, so a control a block adds later
     takes the same size without being told; a block's own rules only give it
     its look. */
  .header > span {
    line-height: 1;
  }
  .header-controls {
    --header-control: 24px;
    --color-field-width: var(--header-control);
    --color-field-height: var(--header-control);
    display: flex;
    align-items: center;
    gap: 4px;
  }
  .header-controls > :global(*) {
    flex: none;
    box-sizing: border-box;
    height: var(--header-control);
    min-width: var(--header-control);
    margin: 0;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    line-height: 1;
    vertical-align: middle;
  }
  /* No background or colour here any more. Both were overrides of what the
     editor imposed on itself, at the same specificity, so the winner depended
     on stylesheet order — the editor defaults to transparent and inherit now,
     and a block's own colours reach it the ordinary way. */
  /* A block only takes the finger while it is focused.
     The wheel is decided in CanvasMode, which can inspect what is under the
     pointer; touch scrolling is the browser's own and has to be settled here.
     Left scrollable, an unfocused block swallows every drag that begins over
     it — and on a full board that is most of the screen, so the canvas cannot
     be moved at all.

     Inert rather than `overflow: hidden`, which was tried first and is wrong:
     making a scroller unscrollable clamps it to the top, so clicking away from
     a long note threw away where you had read up to. Untouchable leaves the
     scroller exactly as it was — the position is still there when you come
     back. The drag falls through to the canvas, and a tap lands on the block
     itself, which is what focuses it. */
  .note:not(.focused) :global(.tiptap-wrap) {
    pointer-events: none;
  }
  /* A calendar's hours, the same way: they scroll only once its block is
     focused, by finger as by wheel (reported 2026-11-22: in Page mode a
     calendar "still slides on mobile" without being touched first). Simple
     Note draws its cards itself and carries its own copy of this. Not the
     full-size calendar of Calendar mode (`big`), which is the whole mode. */
  .note:not(.focused) :global(.cal-scroll:not(.big)) {
    pointer-events: none;
  }

  /* `:not(.tiptap-inline)` is not a filter, it is specificity.
   *
   * The editor's own `.tiptap-wrap` rule carries Svelte's scoping class, so it
   * weighs the same as a plain `.note .tiptap-wrap` and which of the two wins
   * comes down to the order the stylesheets happen to be in — which differs
   * between the dev server and the build. Blocks were 1.1rem in the app and
   * 1.05rem while working on them, and nothing said so. The same trap is
   * written up over --editor-paper in TipTapEditor; this is the second time.
   *
   * It excludes the inline editor a task row uses, which is right anyway: that
   * one takes its size from the row around it. */
  :global(.note .tiptap-wrap:not(.tiptap-inline)) {
    font-size: 1.1rem;
    font-weight: 500;
    font-family: var(--block-body-font, inherit);
    /* Tighter than the 1.6 an editor has by default.
     *
     * A block raised a scrollbar while its last line was still perfectly
     * readable, which is what was reported. The space it was scrolling to was
     * the last line's own leading: a 1.6 line box is about a third empty, half
     * of it under the glyphs, and a scroller counts that box rather than the
     * writing in it.
     *
     * Margins cannot take it back — a scroller's overflow area is the union of
     * the boxes inside it and ignores margins entirely — so the box itself is
     * smaller. At 1.5 the dead band under the last line is a fifth shorter, and
     * with the top padding trimmed to match, a block of this size fits the line
     * that used to hang half-off. */
    line-height: 1.5;
  }
  :global(.note .tiptap-inner) {
    color: var(--text);
    /* Tighter at the top than the 8px it was, which with the trim below is what
       stops a block raising a scrollbar while its last line is still readable. */
    padding: 6px 8px 8px;
    /* Trims the half-leading off the first and last lines.
     *
     * A line box is taller than the letters in it, split above and below, and a
     * scroller measures boxes rather than letters — so a block whose last line
     * was perfectly readable still reported itself as overflowing and put up a
     * scrollbar for a few pixels of nothing. This is the only thing in CSS that
     * takes that space back: margins cannot, because a scroller's overflow area
     * is the union of the boxes in it and ignores margins entirely.
     *
     * A browser that does not know it ignores it and behaves as it did before,
     * which is why the line height and the padding were tightened as well
     * rather than leaving all of it to this.
     *
     * Blocks only. Single Note mode is one note filling the window, its notes
     * are long enough that the last line is rarely the question, and trimming
     * there would move its first line up for no reason anybody asked for. */
    text-box-trim: trim-both;
    text-box-edge: cap alphabetic;
  }
  .resize-handle {
    position: absolute;
    bottom: 0px;
    right: 0px;
    width: 30px;
    height: 30px;
    cursor: se-resize;
    touch-action: none;
    z-index: 10;
  }
  .delete-btn {
    background: var(--block-accent-color, var(--text));
    border: none;
    font-size: 1.05rem;
    color: var(--block-accent-text, var(--bg));
    cursor: pointer;
    padding: 0;
    border-radius: var(--block-control-radius, 6px);
    transition: transform 0.15s ease, filter 0.2s ease;
  }

  .delete-btn:hover {
    transform: scale(1.05);
    filter: brightness(1.08);
  }
</style>
