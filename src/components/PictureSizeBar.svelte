<script>
  /**
   * The size slider shown after pictures land on the Canvas.
   *
   * Asked by Sora, 2026-12-09: "after sliding the images we might have a
   * scroll that shows ... how big we want the images to be. and it shows in
   * reall time the different positions it gets ... so that the person can
   * kind of see through a bunch of algorithmic suggestins and stay one the
   * one it likes the most". Design:
   * docs/superpowers/specs/2026-12-09-canvas-placement-design.md.
   *
   * It only reports where the slider is; App.svelte places the pictures again
   * (utils/canvasPacking.js) and decides when the bar goes.
   *
   * Colours are the app's own (--app-bg, --app-text, --app-border), so it
   * follows the theme; use:portal puts it in `.app`, where they are set, and
   * out of the Canvas's zoom.
   */
  import { createEventDispatcher } from 'svelte';
  import { portal } from '../utils/portal.js';

  /** Where the slider is, from 0 (smallest) to 1 (the height of the view). */
  export let value = 0.5;

  const dispatch = createEventDispatcher();
  const STEPS = 100;

  function key(event) {
    if (event.key === 'Escape') dispatch('done');
  }

  function input(event) {
    value = Number(event.currentTarget.value) / STEPS;
    dispatch('input', value);
  }
</script>

<svelte:window on:keydown={key} />

<div class="picture-size-bar" use:portal role="group" aria-label="Picture size">
  <span class="picture-size-label" aria-hidden="true">Smaller</span>
  <input
    type="range"
    min="0"
    max={STEPS}
    step="1"
    value={Math.round(value * STEPS)}
    aria-label="Picture size"
    on:input={input}
  />
  <span class="picture-size-label" aria-hidden="true">Bigger</span>
  <button type="button" on:click={() => dispatch('done')}>Done</button>
</div>

<style>
  .picture-size-bar {
    position: fixed;
    left: 50%;
    bottom: calc(env(safe-area-inset-bottom, 0px) + 20px);
    transform: translateX(-50%);
    z-index: 1050;
    display: flex;
    align-items: center;
    gap: 12px;
    max-width: calc(100vw - 32px);
    padding: 8px 12px;
    border: 1px solid var(--app-border);
    border-radius: 12px;
    background: var(--app-bg);
    color: var(--app-text);
    box-shadow: 0 6px 24px color-mix(in srgb, var(--app-text) 18%, transparent);
  }

  .picture-size-label {
    font-size: 0.85rem;
    opacity: 0.8;
    white-space: nowrap;
  }

  input[type='range'] {
    width: min(320px, 40vw);
    accent-color: var(--app-text);
  }
</style>
