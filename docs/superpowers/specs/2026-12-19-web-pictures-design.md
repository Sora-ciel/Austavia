# Pictures from the web: the link and a copy, both kept -- design

Asked 2026-12-19. Sora: "we should be able to want [it] from the link,
because it might be a way to change that image everywhere ... but you should
also be able to choose to have it permanent." Then: "a toggle in settings
where you untoggle for images added from links to follow the link, but on
default it creates the downloaded image ... we keep both the link and the
copy ... later on we'll be able to make it an option on every image."

## Intent

A picture that came in as a web link (pasted, dropped, or already in a note)
never depends on the site alone. Both the link and our own copy are kept on
the picture, so every later choice -- per picture, per folder -- is a matter
of which one to show, never of data that was not kept.

## What it is

- **Stored:** the picture keeps its web link as its `src`, and our copy beside
  it -- `data-austavia-copy` on a picture in writing, `copy` on a picture
  block -- a device reference at first, a link into our
  cloud once uploaded (the upload already swaps references inside writing).
- **Shown:** Settings > "Pictures from the web: keep a copy" (on by default).
  On: the copy. Off: the link, falling back to the copy when the link does not
  load (offline, or the site dropped it).
- **Copied in:** when a web picture is pasted or dropped into writing, and,
  for those already in notes, when their folder opens. Through the apps'
  native side (Pinterest refuses the page itself): Android's own HTTP
  (CapacitorHttp), the desktop apps' Rust. The website keeps the link until a
  device with an app copies it; the copy then syncs to it like any picture.
- **Offline:** the copy is a picture of ours, so the device keeps it as every
  other (pictureStore.js keepCloudPictures).

## Calls (Claude's, to check)

- The toggle is **this device's** (how this device shows things), listed in
  test/deviceOnlyState.test.js. Both link and copy sync either way.
- **Older versions** (0.8.703 and before) do not know the copy and drop it
  when they save that note: the link stays, and the next updated app to open
  the folder copies it again. Nothing breaks, so nothing is announced (Sora,
  2026-12-19: "it wasn't really a bug ... now it works differently and
  better").
- **Picture blocks too** (Sora: "we would do it for even picture blocks"):
  a picture block whose `src` is a web link keeps its copy in a `copy` field.

## Approaches considered

- **Both kept, a toggle picks (chosen).**
- Replace the link with the copy: permanent, but no way back to following.
- Keep the link only and cache it: what failed.
