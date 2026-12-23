<script>
  /**
   * The top of a page inside Settings: Back, and its name. One for every such
   * page (Account, Help -- asked 2026-12-23), the arrow drawn in the panel's
   * own text colour.
   */
  import { createEventDispatcher } from 'svelte';
  export let title = '';
  const dispatch = createEventDispatcher();
</script>

<header class="set-head">
  <button type="button" class="set-back" aria-label="Back to Settings" on:click={() => dispatch('back')}>
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" /></svg>
  </button>
  <h3>{title}</h3>
</header>

<style>
  .set-head {
    display: flex;
    align-items: center;
    gap: 6px;
    margin: -4px 0 2px -6px;
  }
  .set-head h3 {
    margin: 0;
    font-size: 1rem;
  }
  .set-back {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 36px;
    height: 36px;
    padding: 0;
    border: none;
    border-radius: 8px;
    background: transparent;
    color: inherit;
    cursor: pointer;
  }
  .set-back:hover {
    background: color-mix(in srgb, currentColor 12%, transparent);
  }
</style>
