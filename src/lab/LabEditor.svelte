<script>
  /**
   * The real editor as a block holds it: every change it sends is handed
   * straight back in as its content, which is what the editor expects of
   * whoever holds it (it puts itself back to `content` whenever the two
   * differ). Without this the lab's editors snapped back to where they
   * started on every undo. Markdown lab only (staging and dev builds).
   */
  import TipTapEditor from '../components/TipTapEditor.svelte';

  export let content = '';
  export let historyKey = '';
  let editor;

  export function editorForLab() {
    return editor?.editorForLab();
  }
</script>

<TipTapEditor bind:this={editor} {content} {historyKey} on:change={e => (content = e.detail)} />
