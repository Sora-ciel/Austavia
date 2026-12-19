# Newcomer pages -- design

Agreed with Sora 2026-12-17 / 2026-12-19 ("how you saw everything was the way
I saw it").

## Intent

The guide that explains Austavia moves out of a long text block in the
newcomer folder and into pages that sit over the mode, one subject at a
time, with Skip and Next. The folder stays as a place to try things.

## What it is

- A pop-up page as wide as the mode, between the bars, in the theme's
  colours (`--app-bg`, `--app-text`, `--app-border`).
- Pages, from the guide's existing writing and screens (public/guide/):
  Welcome, Adding blocks, Modes, one page per mode, On a phone, Folders and
  your devices, Themes, And.
- Bottom right: Skip (closes) and Next (next page; on the last, Done).
- The Welcome page says the pages are always in Settings > Newcomer pages.
- Changing mode closes the pages, showing the folder (for a newcomer, the
  starting folder). Opening Settings leaves them as they are.
- They open by themselves once: on a device's first start, when the
  starting folder is made. Settings > Newcomer pages opens them again from
  the first page; the "Newcomer folder" button is replaced by it.

## The starting folder

Option (a): it stays, with its things to try in every mode -- the task
list, the clock, the habits, the calendar -- without the guide block. A
short note in its place says where the guide is, so Simple Note and Single
Note still have writing to show. Whether the calendar stays is asked of
Sora ("but again no calendar" -- kept until confirmed; one line either way).

## Approaches considered

- **Pages fed from the guide's pieces, one component (chosen).** Sits over
  the mode, can close on a mode change, reuses the writing and screens.
- **The guide kept as a block, styled as a pop-up.** Rejected: a block lives
  inside a mode and cannot sit over it or close when the mode changes.

## Where the deciding lives

- `utils/newcomerPages.js`: the pages, and what Next / Skip / a mode change
  / Settings do to them (tested in Sora's words).
- `components/NewcomerPages.svelte` draws them; App.svelte opens and closes.
