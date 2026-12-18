<script>
  /**
   * Done, beside a task being rewritten, on a touch screen: what Enter does on
   * a computer, since a phone's Enter is a new line there (utils/taskEnter.js,
   * asked 2026-12-17). One button for Task mode, the task block and Simple
   * Note. It shows only on a touch screen; a computer has Enter.
   *
   * Pressed, the writing loses its focus, and that alone keeps the task in
   * every place (each commits on blur); the click says so as well, in case a
   * browser keeps the focus.
   */
  import { createEventDispatcher } from 'svelte';
  import { releaseWriting } from '../utils/taskEnter.js';
  const dispatch = createEventDispatcher();
</script>

<button
  type="button"
  class="task-done-btn"
  data-focus-guard
  aria-label="Done"
  on:click|stopPropagation={(e) => { releaseWriting(e.currentTarget.parentElement); dispatch('done'); }}
>Done</button>

<style>
  .task-done-btn {
    display: none;
    align-self: flex-end;
    margin-top: 4px;
    padding: 4px 12px;
    font-size: 0.85rem;
    color: inherit;
    background: color-mix(in srgb, currentColor 14%, transparent);
    border: 1px solid color-mix(in srgb, currentColor 30%, transparent);
    border-radius: 8px;
  }
  @media (pointer: coarse) {
    .task-done-btn { display: inline-block; }
  }
</style>
