<script>
  import { createEventDispatcher } from 'svelte';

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

  function toCssVarName(key) {
    return key
      .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
      .replace(/_/g, '-')
      .toLowerCase();
  }

  function buildPreviewStyle(theme) {
    const entries = Object.entries(theme?.blockTheme || {});
    const blockVars = entries
      .map(([key, value]) => `--block-${toCssVarName(key)}: ${value}`)
      .join('; ');
    const previewBg = theme?.previewBg ?? 'rgba(20, 20, 24, 0.8)';
    const previewText = theme?.blockTheme?.headerText ?? '#ffffff';
    return `${blockVars}; --bg: ${previewBg}; --text: ${previewText};`;
  }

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
  .preset-grid.compact .preview-body-row {
    display: none;
  }
  /* Room for a finger and no more (asked 2026-12-23: taller, then "lose a
     bit of height again ... it's just to aim for easy clicks"). */
  .preset-grid.compact .preview-header {
    min-height: 38px;
    box-sizing: border-box;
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

  .card-preview {
    border-radius: var(--block-border-radius, 12px);
    border: var(--block-border-width, 1px) solid var(--block-border-color, rgba(255, 255, 255, 0.22));
    box-shadow: var(--block-shadow, 0 12px 32px rgba(0, 0, 0, 0.4));
    overflow: hidden;
    background: var(--bg, rgba(10, 10, 10, 0.55));
  }

  .preview-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    background: var(--block-header-bg, rgba(28, 28, 28, 0.85));
    color: var(--block-header-text, #ffffff);
    font-family: var(--block-header-font, 'Inter', sans-serif);
    letter-spacing: var(--block-header-letter-spacing, 0.08em);
    text-transform: var(--block-header-transform, uppercase);
    font-size: 0.7rem;
    padding: 5px 9px;
  }

  .preview-theme-name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  /* A custom theme is marked on the card itself, now there is no row above
     it to hold a tag. */
  .tag {
    flex: none;
    padding: 1px 6px;
    border-radius: 999px;
    border: 1px solid currentColor;
    font-size: 0.58rem;
    letter-spacing: 0.08em;
    opacity: 0.8;
  }

  .preview-body-row {
    display: flex;
    align-items: center;
    min-height: 30px;
    padding: 0 9px;
  }

  .preview-body {
    font-family: var(--block-body-font, 'Inter', sans-serif);
    color: var(--block-header-text, #ffffff);
    text-shadow: var(--block-text-shadow, none);
    font-size: 0.72rem;
    opacity: 0.9;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .preset-card.active .card-preview {
    outline: 2px solid var(--right-accent, #8bb7ff);
    outline-offset: 1px;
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
      style={buildPreviewStyle(theme)}
      title={theme.description || theme.name}
      aria-pressed={selectedThemeId === theme.id}
      on:click={() => applyTheme(theme)}
    >
      <div class="card-preview">
        <div class="preview-header">
          <span class="preview-theme-name">{theme.name}</span>
          {#if theme.isCustom}<span class="tag">Custom</span>{/if}
        </div>
        <div class="preview-body-row">
          <div class="preview-body">Aa · 123 · Lorem</div>
        </div>
      </div>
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
