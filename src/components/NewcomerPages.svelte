<script>
  /**
   * The newcomer pages, over the mode, between the bars (asked 2026-12-17;
   * the pages and what each press does: utils/newcomerPages.js). The bars
   * stay usable: changing mode closes the pages, Settings opens over them.
   * In the theme's own colours (CLAUDE.md).
   */
  import { createEventDispatcher } from 'svelte';
  import { NEWCOMER_PAGES } from '../utils/newcomerPages.js';

  export let index = 0;

  const dispatch = createEventDispatcher();
  let bodyEl;
  $: page = NEWCOMER_PAGES[Math.min(index, NEWCOMER_PAGES.length - 1)];
  $: last = index >= NEWCOMER_PAGES.length - 1;
  // Each page starts from its top.
  function next() {
    dispatch('next');
    if (bodyEl) bodyEl.scrollTop = 0;
  }

  function onKey(event) {
    if (event.key === 'Escape') dispatch('skip');
  }
</script>

<svelte:window on:keydown={onKey} />

<div class="newcomer-pages" role="dialog" aria-modal="false" aria-label="Newcomer pages">
  <div class="np-body" bind:this={bodyEl}>
    <h2 class="np-title">{page.title}</h2>
    <!-- The guide's own writing, bundled with the app (newcomerPages.js). -->
    <div class="np-text">{@html page.html}</div>
  </div>
  <div class="np-bar">
    <span class="np-count">{index + 1} / {NEWCOMER_PAGES.length}</span>
    <span class="np-gap"></span>
    <button type="button" class="np-skip" on:click={() => dispatch('skip')}>Skip</button>
    <button type="button" class="np-next" on:click={next}>{last ? 'Done' : 'Next'}</button>
  </div>
</div>

<style>
  .newcomer-pages {
    position: fixed;
    left: 0;
    right: 0;
    top: var(--bar-top, 56px);
    bottom: var(--bar-bottom, 0px);
    z-index: 800;
    display: flex;
    flex-direction: column;
    background: var(--app-bg);
    color: var(--app-text);
    border-top: 1px solid var(--app-border);
    --sb-thumb: var(--app-text);
    --sb-track: var(--app-bg);
  }
  .np-body {
    flex: 1 1 auto;
    overflow-y: auto;
    padding: 20px 16px 8px;
    /* Clear of a phone's status bar when the bar is at the bottom. */
    padding-top: calc(20px + var(--safe-top, 0px));
  }
  .np-title,
  .np-text {
    max-width: 820px;
    margin-left: auto;
    margin-right: auto;
  }
  .np-title {
    margin-top: 0;
    font-size: 1.5rem;
  }
  .np-text {
    font-size: 1rem;
    line-height: 1.5;
  }
  .np-text :global(img) {
    display: block;
    max-width: 100%;
    max-height: 60vh;
    margin: 8px auto;
    border-radius: 8px;
    border: 1px solid var(--app-border);
  }
  .np-bar {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 10px 16px max(10px, env(safe-area-inset-bottom));
    border-top: 1px solid var(--app-border);
  }
  .np-gap { flex: 1; }
  .np-count { opacity: 0.6; font-size: 0.85rem; }
  .np-skip,
  .np-next {
    padding: 8px 16px;
    border-radius: 8px;
    font: inherit;
    color: inherit;
    cursor: pointer;
    border: 1px solid color-mix(in srgb, var(--app-text) 30%, transparent);
    background: transparent;
  }
  .np-next {
    background: color-mix(in srgb, var(--app-text) 18%, transparent);
    font-weight: 600;
  }
</style>
