<script>
  import { createEventDispatcher } from 'svelte';
  import ThemeSample from './ThemeSample.svelte';

  export let themes = [];
  export let selectedThemeId = 'default-dark';
  /**
   * Small samples, the name only, wrapping onto lines, with a + at the end
   * to make one (`create`): Settings' Themes page since 2026-12-23. Not one
   * sideways row on the main page: with every theme there, scrolling sideways
   * was "even worse than scrolling vertically" (Sora, same day).
   */
  export let compact = false;

  const dispatch = createEventDispatcher();

  function applyTheme(theme) {
    if (!theme?.id) return;
    dispatch('selectTheme', { id: theme.id });
  }
</script>

<style>
  /* One layout on every screen: the card *is* a sample block, and its header
     carries the theme's name. This was the phone layout; asked for on
     2026-09-27 on the desktop too -- "make the preview of the themes like the
     mobile one on PC, so it takes less space and we can have more" -- since
     the larger desktop card showed a third as many themes for the same
     height. The description is still there, as the card's tooltip. */
  .preset-grid {
    display: flex;
    flex-direction: column;
    gap: 7px;
  }
  /* Settings (2026-12-23): small samples wrapping onto lines. */
  .preset-grid.compact {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(140px, 1fr));
    gap: 4px;
  }
  .preset-grid.compact .preset-new {
    min-height: 38px;
  }
  .preset-new {
    min-height: 32px;
    border-radius: 10px;
    border: 1px dashed color-mix(in srgb, currentColor 45%, transparent);
    background: transparent;
    color: inherit;
    font-size: 1.3rem;
    cursor: pointer;
  }

  .preset-card {
    width: 100%;
    display: flex;
    flex-direction: column;
    padding: 0;
    border: none;
    background: none;
    border-radius: 0;
    text-align: left;
    cursor: pointer;
    transition: transform 0.2s ease;
  }

  .preset-card:hover {
    transform: translateY(-1px);
  }

  .family-label {
    margin: 8px 2px 0;
    font-size: 0.66rem;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    opacity: 0.6;
  }

  .custom-note {
    margin-top: 6px;
    font-size: 0.68rem;
    line-height: 1.3;
    opacity: 0.7;
    text-align: center;
  }
</style>

<div class="preset-grid" class:compact>
  {#each themes as theme, index (theme.id)}
    <!-- The see-through family is listed last and together; a label where it
         starts makes the two groups findable at a glance. -->
    {#if !compact && theme.family === 'see-through' && themes[index - 1]?.family !== 'see-through'}
      <div class="family-label">See-through</div>
    {/if}
    <button
      type="button"
      class="preset-card"
      class:active={selectedThemeId === theme.id}
      title={theme.description || theme.name}
      aria-pressed={selectedThemeId === theme.id}
      on:click={() => applyTheme(theme)}
    >
      <ThemeSample {theme} {compact} active={selectedThemeId === theme.id} />
    </button>
  {/each}
  {#if compact}
    <button type="button" class="preset-new" aria-label="Make a theme of your own" title="Make a theme of your own" on:click={() => dispatch('create')}>+</button>
  {/if}
</div>

{#if selectedThemeId === 'custom'}
  <p class="custom-note">
    Using a custom style — choose a preset above to replace it.
  </p>
{/if}
