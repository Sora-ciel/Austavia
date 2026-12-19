<script>
  /**
   * A page of its own on a phone: it slides in over the app, with a back
   * button and a name at the top, and what is set below it.
   *
   * Asked 2026-12-02 for the calendar's time blocks: touching one "should
   * make open a page from the block with animation. a new page where you can
   * set the things. and have the name of the block above so that when the
   * keyboard opens it doesn't block". The name is at the top because the
   * keyboard comes up from the bottom; the page is fixed to the screen, so
   * when the keyboard shortens it, it is the body that scrolls.
   *
   * Made shared when it was made (CLAUDE.md, "One of everything"): any block
   * whose settings want a page on a phone uses this one.
   *
   * Colours are the app's own (--app-bg, --app-text, --app-border), so it
   * follows the theme; use:portal moves it to `.app`, where they are set, and
   * out of the Canvas's zoom.
   */
  import { createEventDispatcher, getContext } from 'svelte';
  import { readable } from 'svelte/store';
  import ModeWallpaper from './ModeWallpaper.svelte';
  import { fly, fade } from 'svelte/transition';
  import { cubicOut } from 'svelte/easing';
  import { portal } from '../utils/portal.js';

  /** Read to a screen reader as the page's name. */
  export let label = '';

  // The folder's background behind the page, as the modes show it (asked
  // 2026-12-19 for a time block's page: "that page will show the background
  // like the calendar mode"). App.svelte shares it.
  const wallpaper = getContext('folderWallpaper') || readable({});

  const dispatch = createEventDispatcher();
  const close = () => dispatch('close');

  // In from the right edge, as a page opened from something; only a fade
  // where the system asks for less motion.
  const still = typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  function slide(node) {
    return still
      ? fade(node, { duration: 120 })
      : fly(node, { x: Math.max(window.innerWidth, 320), opacity: 1, duration: 260, easing: cubicOut });
  }

  function key(event) {
    if (event.key === 'Escape') {
      event.preventDefault();
      close();
    }
  }
</script>

<svelte:window on:keydown={key} />

<div class="phone-page" use:portal role="dialog" aria-modal="true" aria-label={label} in:slide>
  <ModeWallpaper settings={$wallpaper} />
  <header class="phone-page-head">
    <button type="button" class="phone-page-back" aria-label="Back" on:click={close}>
      <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" /></svg>
    </button>
    <div class="phone-page-title"><slot name="title" /></div>
  </header>
  <div class="phone-page-body"><slot /></div>
</div>

<style>
  .phone-page {
    position: fixed;
    inset: 0;
    z-index: 1100;
    display: flex;
    flex-direction: column;
    background: var(--app-bg);
    color: var(--app-text);
    --sb-thumb: var(--app-text);
    --sb-track: var(--app-bg);
  }

  .phone-page-head {
    flex: 0 0 auto;
    display: flex;
    align-items: center;
    gap: 8px;
    padding: calc(env(safe-area-inset-top, 0px) + 8px) 16px 8px 8px;
    border-bottom: 1px solid var(--app-border);
  }

  .phone-page-back {
    flex: 0 0 auto;
    width: 44px;
    height: 44px;
    border: none;
    background: none;
    display: grid;
    place-items: center;
    padding: 0;
    color: inherit;
    cursor: pointer;
  }

  .phone-page-title {
    flex: 1 1 auto;
    min-width: 0;
    display: flex;
  }

  /* Above the background (ModeWallpaper sits at z-index 0). */
  .phone-page-head,
  .phone-page-body {
    position: relative;
    z-index: 1;
  }
  .phone-page-body {
    flex: 1 1 auto;
    min-height: 0;
    overflow-y: auto;
    padding: 16px 16px calc(env(safe-area-inset-bottom, 0px) + 16px);
  }
</style>
