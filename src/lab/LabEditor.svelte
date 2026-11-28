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
  /** The line editor, or today's (the squares written for today's). */
  export let lines = false;
  let editor;

  let changes = 0;
  export function editorForLab() {
    return editor?.editorForLab();
  }
  /** How many changes the editor has sent: opening a note must send none. */
  export function changesForLab() {
    return changes;
  }
  /** Writing arriving from outside, as a download does. */
  export function arriveForLab(html) {
    content = html;
  }
</script>

<TipTapEditor bind:this={editor} {content} {historyKey} {lines} on:change={e => { changes += 1; content = e.detail; }} />
