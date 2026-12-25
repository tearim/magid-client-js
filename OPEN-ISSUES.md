# Open issues

Problems found by AI agents while working in this repo, left **unfixed on purpose** for the owner to resolve.
Agents add new findings here instead of fixing code they weren't asked to touch (see `CLAUDE.md`).
Issues in the client core belong in its own repo's `OPEN-ISSUES.md`. Delete an entry once it's resolved.
Each entry: what's wrong, where, why it matters, and a suggested fix.

## Accessibility

### A1. Server Stats: an empty table header (2026-12-25)
- `src/ui/stats.ts:168`: the sessions table's last header cell (above the row buttons) is an empty `<th>` (axe-core:
  `empty-table-header`). A screen reader announces the column without a name. Same in all three web sibling clients.
- Fix idea: a visually hidden header text ("Actions"), the same in all three.

### A2. Server Stats: `.mg-stats-capFill.ok` … never match (2026-12-25)
- `src/styles/app.css` ("capFill uses background-color only"): the rules select `.ok`, `.warn`, `.high`, `.crit`, but
  `src/ui/stats.ts` (`capColorClass`) gives the fill `mg-stats-ok` etc. (rct's CSS-module names, translated only in
  part). They only unset the text colour of an element without text, so nothing on screen changes. The card values had
  the same mismatch, which made the capacity value green on green; that was fixed with the contrast fix.
- Fix idea: `.mg-stats-capFill.mg-stats-ok` …, or remove the four rules.

## Rendering

### R1. An async text input loses focus when it sends `update-symbol` (2026-11-08)
- `render/detached.ts` sends `update-symbol` 500 ms after the value rests; the response replaces the elements, and the
  core clears them while the request runs, so `ui/app.ts` rebuilds the screen and the field being typed into is gone.
  magid-client-rct behaves the same (MagidRoot unmounts while `elements` is empty); the JFX client has it as R2.
- Fix idea: remember the focused input's `input-name` and caret when the story screen is torn down, and restore them in
  the next screen; or (core) keep the previous elements during an `update-symbol` request.

## Header

### U1. The header's buttons don't follow the screen (2026-12-17)
- magid-client-rct's header offers only what does something on the screen it is on: on the server lobby Refresh list and
  Disconnect, and neither Restart story nor Refresh (its `App.tsx`: `storyShown`, `lobbyShown`). `ui/app.ts`
  (`renderHeader`) shows Restart story, Refresh and End session on the lobby too, where there is no story to restart.
- Fix idea: port the two conditions and rct's `App.test.tsx`.

## Build / tooling

### B1. Fresh installs with npm 10.8.1 crash on vitest's peer dependencies (2026-11-08)
- `npm install vitest` (also in an empty folder) fails with "Cannot read properties of null (reading 'edgesOut')" in
  arborist's `#loadPeerSet`. npm 11 resolves it; with the resulting lockfile npm 10 installs fine.
- Fix idea: update npm (`npm install -g npm@11`), or keep using `npx -y npm@11 install …` when devDependencies change.
