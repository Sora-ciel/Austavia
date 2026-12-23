<script>
  /**
   * The version, and a newer one when there is one, at the top of Settings.
   * No notice anywhere else -- asked 2026-12-19: "I want people to know that
   * they can just not update. But if they come to settings I want it to show
   * at the place that there's new versions, and the number of the version."
   * What is newer, and which file, is decided in utils/appUpdate.js.
   */
  import { onMount } from 'svelte';
  import { fetchLatest, updatePlatform, updateAction } from '../utils/appUpdate.js';
  import { openUpdateLink } from '../utils/externalLinks.js';

  export let channel = 'production';
  export let label = '';
  /** Said beside the version when there is nothing newer: how things stand (settingsStatus.js). */
  export let note = '';

  const current = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : 'dev';
  const platform = updatePlatform({
    capacitor: typeof window !== 'undefined' ? window.Capacitor?.getPlatform?.() || '' : '',
    isTauri: typeof window !== 'undefined' && Boolean(window.__TAURI_INTERNALS__ || window.__TAURI__),
    userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : ''
  });
  const action = updateAction(platform);
  let latest = null;

  onMount(async () => {
    latest = await fetchLatest({ current, channel });
  });
</script>

<div class="update-line">
  <span class="update-version">Austavia {label || current}</span>
  <span class="update-dot" aria-hidden="true">·</span>
  {#if latest}
    <span class="update-new">{latest} is out</span>
    {#if action.kind === 'download'}
      <a
        class="update-get"
        href={action.url}
        target="_blank"
        rel="noopener noreferrer"
        on:click={(e) => openUpdateLink(e, action.url)}
      >Download {latest}</a>
    {:else}
      <button class="update-get" type="button" on:click={() => location.reload()}>Load {latest}</button>
    {/if}
  {:else}
    <span class="update-same">{note || 'Up to date'}</span>
  {/if}
</div>

<style>
  .update-line {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px 8px;
    font-size: 0.82rem;
  }
  .update-version {
    font-weight: 600;
  }
  .update-dot {
    opacity: 0.5;
  }
  .update-same,
  .update-new {
    opacity: 0.75;
  }
  .update-get {
    display: inline-flex;
    padding: 4px 10px;
    border-radius: 6px;
    color: inherit;
    text-decoration: none;
    background: color-mix(in srgb, currentColor 14%, transparent);
    border: 1px solid color-mix(in srgb, currentColor 30%, transparent);
    cursor: pointer;
    font: inherit;
  }
</style>
