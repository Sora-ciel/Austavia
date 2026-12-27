# Releasing Austavia

Every step, in order, because a release that skips one is not obviously wrong
until later. The first two releases done from a session missed the GitHub
release entirely — the tag was pushed, the site went out, the installers were
built and filed, and nothing on the releases page changed. Nobody watching the
repository would have known either had happened.

## Two kinds of release

There is a **full release** and there is a **test release**, and the difference
is not a label on the GitHub page — it is which of the steps below you run.

| | Full release | Test release |
| --- | --- | --- |
| The live site | `firebase deploy --only hosting:app` | **not touched** |
| The web app | — | an unlisted preview channel, 30 days |
| The apps | built and attached | built and attached |
| GitHub | a release | `gh release create --prerelease` |
| Marked `Latest` | yes | **never** |

The GitHub flag is the small half. **The live site is the half that reaches
people**, and it does not care what the release was labelled, so a test release
that runs `firebase deploy --only hosting:app` has shipped to everybody no matter
what the page says. Skipping that one command is what makes a test release a
test release.

Nothing in the app polls GitHub for a new version — there is no updater in
`src/`, `src-tauri/` or `tauri.conf.json` — so a prerelease cannot arrive on
somebody's device on its own.

## Telling them apart

Asked 2026-10-26: "can we follow a certain convention to see the difference
between the staging version and the production one? We should probably have
the same convention for pre-releases of the site even if it doesn't have a
build." One convention, everywhere a build or a site can be seen:

| | Production | Staging | Preview | Local |
| --- | --- | --- | --- | --- |
| What it is | the real app | `arial-staging`, separate data | a test of the site on a preview channel -- **real data** | the dev server |
| Name (window, tab, launcher) | Austavia | Arial Staging | Austavia Preview | Austavia Local |
| Badge, bottom left | none | STAGING | PREVIEW · REAL DATA | LOCAL |
| Version in diagnostics | 0.8.662 | 0.8.662 · staging | 0.8.662 · preview | 0.8.662 · local |
| Installer files | `Austavia_0.8.662…` | `Arial-Staging_0.8.662…` | none | none |
| GitHub release title | `v0.8.66 — <phrase>` | `Staging v0.8.662 — <phrase>` | `Preview v0.8.662 — <phrase>` | none |

The app works out which it is by itself (`utils/releaseChannel.js`), from the
project it talks to and the address it is served from -- so a preview of the
site labels itself with no build of its own, and the real app can never be
labelled by mistake. The version numbers are the same scheme for all of them
(a test build adds a digit); the label is what says which kind it is.

## A staging pre-release

**Named "Arial Staging"** -- except under the icon on Android, which reads
"Austavia Staging" (changed the same day: "I made a mistake to the name, but
just the name that shows when you're looking at the app on Android") --
asked 2026-10-28, "so that it's easy to see the difference with the normal
app": the app's old name, which nobody outside
uses any more, so it can never be mistaken for Austavia on a launcher or a
home screen. Only the name a person sees; the identifier stays
`com.sora.austavia.staging`, since changing it would make it a new app to
Android and to Linux, with its folders left behind.

Asked for on 2026-10-26: "a pre-release for staging, and package the deb and
apk too for staging, so that I have the staging one for pre-releases and can
test the devices' versions." A test release, as above, whose web app and apps
all point at **`arial-staging`** -- a separate Firebase project, so nothing a
pre-release does can reach a real note (see the staging note in `CLAUDE.md`).

| | Staging pre-release |
| --- | --- |
| Version | a test build's: 0.8.661 → 0.8.662 |
| Rules and functions | to **staging** only, if they changed |
| The web app | staging's own site, `firebase deploy --only hosting:app --project staging` after `npm run build:staging` |
| The apps | `./build_electron.sh --staging` (the .deb), `./build_apk.sh --staging` |
| GitHub | `--prerelease`, title says *staging*, never `Latest` |
| Production | **not touched** -- not its site, rules or functions |

The staging apps are **separate apps**, not a setting: "Arial Staging",
`com.sora.austavia.staging`, its own binary (`arial-staging`) and its own
local storage. They install beside the real Austavia and can neither replace
it nor see its folders. That is also why going back is free here: the
`versionCode` rule below applies to each app on its own.

**Signing in on the staging phone app** needs the staging project to know it:
an Android app `com.sora.austavia.staging` in arial-staging's Firebase
console, with the release key's SHA-1, its `google-services.json` saved as
`android/app/google-services.staging.json` (gitignored), and
`VITE_GOOGLE_WEB_CLIENT_ID` in `.env.staging` set to arial-staging's web
client. Without them the APK still builds -- loudly -- and everything but
signing in can be tried.

Once a pre-release has proved itself on staging, the same commit goes out as a
full release with the steps below, pointed at production.

## The version

**One step at a time, whatever the size of the release: `0.0.001`, full
releases and test builds alike** (decided 2026-11-12: "even releases should
still be 0.0.001 ... they won't see all the hundreds of versions"). The number
says what came after what and nothing else; it is not a claim about how much
changed. Do not open a new minor line without being asked.

| | |
| --- | --- |
| 0.8.70 | the last release under the old rule |
| 0.8.701 | the next build, full or test |
| 0.8.702, 0.8.703, … | every build after it, in order |
| 0.8.709 → **0.8.710** | never 0.8.71, which is lower than 0.8.701 |

Which kind a build is lives in the release itself -- `--prerelease` on GitHub,
staging's name and badge, the live site deployed or not (above) -- not in the
number. The patch is just a larger number, ordinary semver, and fits the MSI's
version fields (255 / 255 / 65535).

Until 2026-11-12 a full release stepped by `0.0.01` and a test build added a
digit (0.8.64, 0.8.641, 0.8.642, 0.8.65); older tags follow that.

**Going back is not free on Android.** `versionCode` only ever rises, so once a
test build is on the phone, returning to the last full release means
uninstalling first — and uninstalling takes the folders with it. Anything not
synced to the cloud is gone. Either stay on test builds until the next full
release, or make sure everything has synced before going back.

Two files carry it, and both must agree:

| File | Field |
| --- | --- |
| `src-tauri/tauri.conf.json` | `version` |
| `android/app/build.gradle` | `versionName`, and `versionCode` +1 |

`versionCode` is a separate counter that only ever goes up — Android refuses an
install that moves it backwards. `package.json` stays at `0.0.0`; it has for
every release so far and nothing reads it. The app reports its own version from
`tauri.conf.json`, read at build time in `vite.config.js`, so there is no third
place to forget.

## Before anything ships

```bash
npm run build          # runs the tests first; a failing test stops the build
```

Then work out what actually changed, because it decides how much of the
following is needed:

```bash
git diff --name-only <last tag>..HEAD -- storage.rules database.rules.json functions/
```

Empty means the release is client-only: **hosting and the apps, nothing else.**
Deploying rules or functions that did not change is not harmless — it is a
chance to ship something half-finished that was sitting in the working tree.

## The order

Ship the things that can be rolled back last, and the things everything else
depends on first.

### 1. Rules — only if they changed

```bash
npm run deploy:rules
```

Runs the emulator suite before deploying. Rules are the one thing that can lock
every user out of their own files, so they are never deployed without it.

### 2. Functions — only if they changed

```bash
firebase deploy --only functions
```

Deployed to production since 2026-10-05. The CLI resolves every secret in
the codebase before working out which functions were asked for, so all three
must exist in Secret Manager or nothing deploys, targeted deploys included:
`ARIAL_SMTP_PASS` (the monitoring mail), `POLAR_WEBHOOK_SECRET` and
`POLAR_ACCESS_TOKEN` (the payment webhook -- placeholders until Polar goes
live). Set each from a file outside the repository, never by pasting:

```bash
firebase functions:secrets:set ARIAL_SMTP_PASS --data-file E:\secrets\smtp.txt --project arial-473c1
```

If it fails with *"User code failed to load. Cannot determine backend
specification. Timeout after 10000"*, nothing is wrong with the code: the CLI
gives it ten seconds to load, and a cold machine can take longer. Give it more
rather than retrying -- two retries in a row failed the same way on
2026-09-28, and this went through first time:

```bash
FUNCTIONS_DISCOVERY_TIMEOUT=60 firebase deploy --only functions
```

The payment webhook declares `POLAR_WEBHOOK_SECRET` and blocks a deploy the
same way, for the same reason. Unlike the monitoring one it cannot be commented
out and still work — an endpoint that cannot check a signature is an endpoint
anybody can grant themselves a subscription through. Set it. See
[`POLAR.md`](POLAR.md).

### 3. Commit and tag

The commit is the version bump. The tag is annotated, so it carries a date and
a message of its own.

```bash
git add -A
git commit                       # "Austavia 0.8.51" + what is in it
git tag -a v0.8.51 -m "Austavia 0.8.51"
git push origin main
git push origin v0.8.51
```

### 4. The site

**Full release only.**

```bash
firebase deploy --only hosting:app
```

**`:app`, always** (since 2026-11-11): the project has two hosting sites --
`app` is Austavia itself (austavia.app), `site` is the website at
austavia.com (`site/`, `firebase deploy --only hosting:site`). A bare
`--only hosting` deploys both, and on staging, which has no website, fails.

**Deploying the site is also what tells every app there is a new version**
(since 2026-12-19): each build puts `version.json` beside the app, and
Settings in the apps reads it from austavia.app and offers the newer version
with a Download button pointing at the GitHub release's fixed-name files
(utils/appUpdate.js). So the GitHub release, with those files (step 6), must
be up **before** the site goes live -- otherwise the button hands out the
previous version's file. Do step 6 first, then this one.

Then **open it and confirm it is the build you just made** — the diagnostics
button reports the version, which is the quickest way to be sure the upload was
not a no-op.

#### 4b. A test release goes to a channel instead

Never to `live`. A preview channel is a separate, unguessable URL on the same
project, and production is untouched:

```bash
firebase hosting:channel:deploy testing --only app --expires 30d
```

Thirty days is the maximum the CLI allows, and deploying to the same channel
again resets the clock. The command prints the URL; it is not guessable and not
listed anywhere, but it is not a secret either — treat it as unlisted rather
than private.

It adds the channel's domain to Firebase Auth's authorised domains by default,
so **signing in works there**, which is the point: most of the faults worth
chasing only exist with an account attached. Two tabs on it are two devices
arguing — see the staging note in `CLAUDE.md`.

### Putting it back

Hosting keeps every version it has served, so the site can be returned to an
earlier one at any time. There is no `firebase hosting:rollback`; it was
written here once and does not exist in the CLI. Two ways that do:

- **The console.** Hosting → the site's release history → the ⋮ beside an
  earlier release → *Rollback*. One click, takes effect immediately, and the
  rollback is itself recorded as a new release.
- **The CLI**, for a version that is on a channel:
  `firebase hosting:clone <site>:<channel> <site>:live`.

The apps do not roll back the same way. Every installer stays on its GitHub
release, so going back means installing the older one — and on Android that
needs the app uninstalled first, because `versionCode` only ever goes up and
the installer refuses to move it backwards. Uninstalling takes the folders
with it; anything not synced to the cloud is gone with them.

### 5. The apps

```bash
npx cap sync android
```

Then Gradle, which needs two things set that a plain shell does not have:
`TEMP`/`TMP` pointed at `E:\gradle-tmp` (the accented user folder breaks the
socket path it opens) and `JAVA_HOME` on JDK 21. `build_apk.bat` does both.

```bash
cd android && ./gradlew.bat assembleRelease
npx tauri build --bundles msi,nsis
```

**The Linux .deb is Electron's**, staging and full releases alike (decided
2026-12-27: "when we build the deb it is from the electron version every
time now it will be from that too that we full release"). Not
`build_tauri.sh`, which stays the Windows app's:

```bash
./build_electron.sh            # electron/out/austavia_<version>_amd64.deb
./build_electron.sh --staging  # electron/out-staging/arial-staging-chromium_<version>_amd64.deb
```

It is the same package, `austavia`, so it replaces the Tauri app in place --
but Electron keeps its storage in `~/.config/Austavia`, not where WebKitGTK
kept the Tauri app's. **What a Linux computer has not synced stays behind.**
The first release with it says so in its notes: sign in and let it sync, or
Export, before updating.

Check the APK's metadata says the version you meant
(`android/app/build/outputs/apk/release/output-metadata.json`), then copy all
three into `release/`, named for the app and the version:

```
release/Austavia_0.8.51.apk
release/Austavia_0.8.51_x64-setup.exe
release/Austavia_0.8.51_x64_en-US.msi
```

`release/` is not tracked by git. The copies that are published live on the
GitHub release, which is the next step and the one that gets forgotten.

### 6. The GitHub release — the step that gets missed

A pushed tag is not a release. Nothing appears on the releases page and nobody
gets a notification.

```bash
gh release create v0.8.51 --verify-tag \
  --title "v0.8.51 — <a short phrase, not a version restated>" \
  --notes-file <notes> \
  release/Austavia_0.8.51.apk \
  release/Austavia_0.8.51_x64-setup.exe \
  release/Austavia_0.8.51_x64_en-US.msi
```

`--verify-tag` refuses rather than inventing a tag if the push was forgotten.

**Then the same three files again under fixed names** -- full releases only.
austavia.com's download buttons point at
`https://github.com/Sora-ciel/Austavia/releases/latest/download/<name>`, which
GitHub resolves to the newest release's file of that name, so one click
downloads it (asked 2026-11-13: "clicking on the button to download the apk
should instantly download the apk"). A release without them leaves the buttons
broken -- the newest release has no such file:

```bash
d=$(mktemp -d)
cp release/Austavia_0.8.51.apk "$d/Austavia.apk"
cp release/Austavia_0.8.51_amd64.deb "$d/Austavia_amd64.deb"
cp release/Austavia_0.8.51_x64-setup.exe "$d/Austavia_x64-setup.exe"
gh release upload v0.8.51 "$d/Austavia.apk" "$d/Austavia_amd64.deb" "$d/Austavia_x64-setup.exe"
```

Check each opens a download:
`curl -sIL -o /dev/null -w '%{http_code}\n' https://github.com/Sora-ciel/Austavia/releases/latest/download/Austavia.apk`
says 200. A test release (`--prerelease`) is never "latest", so it needs none.

Check afterwards that the newest release is the one marked `Latest`; a release
created out of order is not, and `gh release edit <tag> --latest` fixes it.

**A test release adds `--prerelease`**, and then the opposite check applies: it
must *not* be `Latest`, and `/releases/latest` must still point at the last full
release.

```bash
gh release create v0.8.641 --verify-tag --prerelease \
  --title "v0.8.641 — <what is in it to try>" \
  --notes-file <notes> \
  release/Austavia_0.8.641.apk \
  release/Austavia_0.8.641_x64-setup.exe \
  release/Austavia_0.8.641_x64_en-US.msi
```

It still appears on the releases page, badged *Pre-release*. That is as hidden
as a public repository gets while keeping a link that installs on a phone; a
draft would be invisible but its downloads need a token, which is the one thing
the link is for.

If a test build turns out to be the one worth keeping, promote it rather than
rebuilding it:

```bash
gh release edit v0.8.641 --prerelease=false --latest
```

**Never pass a placeholder title or notes meaning to edit them after.** A
release is public and notified the moment it is created.

## Writing the notes

Follow what is already on the releases page. They are written for somebody
using Austavia, not reading its source:

- A title that says what the release is: *"Two windows that leave each other
  alone"*, *"Arial is now Austavia"*. Not a restated version number.
- Headings per theme, not per commit. Nobody wants the log.
- Say what was wrong from the outside — what it looked like — then what it does
  now. Where a bug had a cause worth knowing, say it plainly; where a fix
  changes what people should expect, say that too.
- Call out anything that touches saved data, even when the answer is "nothing
  changes". That is the question a reader has.
- **A test release is written for the one person installing it**, so it says
  what to try and what would count as it going wrong, rather than what was
  added. Open it by saying it is a test build and that the live site is still
  on the last full release — otherwise the first question is whether everybody
  just got this.
- End with the standing Android note:

  > **Android:** the build is unlisted, so Android will warn about installing
  > outside the Play Store. Music plays with the screen off, which needs the
  > notification permission.

## Afterwards

Update [`PENDING.md`](PENDING.md) as part of the release, not later:

- Anything that went out and can only be judged on a real device goes into
  section 0, with what to look for. Nobody remembers this a day later, and every
  one of those has been mentioned once in a message and then lost.
- Anything fixed has its entry deleted, if that did not already happen in the
  commit that fixed it.
- Anything learned on the way in — a thing tried and rejected, a measurement —
  goes in beside the item it belongs to, so the next attempt starts from it
  rather than from nothing.


Send the APK and the installer to whoever is waiting on them, and say plainly
what did **not** go out — an undeployed function or a known bug left in is
worth a sentence, because silence reads as "everything shipped".
