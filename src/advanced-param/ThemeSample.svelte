<script>
  /**
   * A theme drawn as a small block in its own colours: its header carries
   * the name. One for every place a theme is shown -- the Themes page
   * (StylePresetPage.svelte) and Settings' Theme button, which shows the
   * theme in use this way (asked 2026-12-23).
   */
  export let theme = null;
  /** The header alone, at a height a finger can take. */
  export let compact = false;
  export let active = false;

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
</script>

<div class="card-preview" class:compact class:active style={buildPreviewStyle(theme)}>
  <div class="preview-header">
    <span class="preview-theme-name">{theme?.name || ''}</span>
    {#if theme?.isCustom}<span class="tag">Custom</span>{/if}
  </div>
  {#if !compact}
    <div class="preview-body-row">
      <div class="preview-body">Aa · 123 · Lorem</div>
    </div>
  {/if}
</div>

<style>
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

  .card-preview.active {
    outline: 2px solid var(--right-accent, #8bb7ff);
    outline-offset: 1px;
  }

  /* Room for a finger and no more (asked 2026-12-23: taller, then "lose a
     bit of height again ... it's just to aim for easy clicks"). */
  .compact .preview-header {
    min-height: 38px;
    box-sizing: border-box;
  }
</style>
