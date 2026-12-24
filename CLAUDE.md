# CLAUDE.md

Guidance for Claude Code (claude.ai/code) in this repository.

## What this is

A framework-free browser client for the Magid server (TypeScript → plain JS, no framework at runtime), on
`@magiden/client-core`. It **mirrors magid-client-rct** (`C:\developer\magid-client-rct`, React): same screens, story
rendering, options, embedding API and look. When rct changes behaviour, this client follows, and the other way round;
note deliberate differences here.

- **Protocol, parsing and presentation semantics live in the core** (`C:\developer\magid-client-core`, own repo, npm
  `@magiden/client-core`): transport, session/recovery, `ParsedElement`s, typing (`typingSchedule`,
  `getConsequentalTypingConfig`), implied classes, inline CSS, HTML (`prepareDisplayText`/`truncateHtml`), stylesheet
  scoping. Never re-implement them here; if something new is needed by any renderer, it goes into the core first.
- **The server** (`C:\developer\com.zarterstein`) is the source of truth for the wire protocol; don't change it from here.

## Working with the owner

- **Report problems; don't fix them unasked.** Bugs, smells or doc/code mismatches outside the task go to
  `OPEN-ISSUES.md` (where, why it matters, suggested fix) and into your reply. Fix only what the task covers.
- **Assess requests before implementing**; say why if something looks like a bad idea.
- **Tests specify correct behaviour**, with neutral names (no "BUG", "currently fails", …). Check a failing test's own
  premise before trusting it.
- **Don't commit or push unless asked.** Publishing to npm is the owner's step (the package is `private` for now).
- **No new lint or type errors** (`npm run lint`, `npm run typecheck` are clean).

## Commands

```sh
npm install           # see below if it fails with "Cannot read properties of null (reading 'edgesOut')"
npm run dev           # full app at /, embedding example at /examples/embed.html
npm run build         # dist/
npm run build:embed   # dist-embed/magid-embed.js (one ES module, CSS inlined)
npm test              # vitest + jsdom, through scripts/vitest.mjs (see below)
npm run typecheck && npm run lint
```

`npm test` starts Vitest through `scripts/vitest.mjs`, from the project's real path: a terminal on Windows may spell the drive `c:\`, and Vitest started there directly (`npx vitest`, an IDE runner) loads itself twice and fails every suite ("reading 'config'"). Use `npm test -- <args>` to pass arguments.

npm 10.8.1 crashes resolving vitest's peer dependencies in a fresh install (`edgesOut`). With the committed
`package-lock.json` a plain `npm install` works; to change devDependencies, run the install with a newer npm:
`npx -y npm@11 install …`.

## Architecture (`src/`)

- `main.ts` → `startApp.ts`: the full app's entry. Reads `config.json` beside the page (`runtimeConfig.ts`, written by
  `magid package`) and the page's link (`pageLink.ts`: `server`, `story`, `menus`, `theme`) into `MagidMountOptions`; the
  configuration wins. These modules and their tests are rct's, with only the import paths changed: change them there and
  copy them here. `instance.ts` enforces the freedoms (`setBaseUrl`, `selectStory`, `beginStory`).
- `mount.ts`: `mountMagid(element, options)` (options in `options.ts`, as in rct). Builds the instance's `MagidHost`
  (keys, fullscreen, `-mg-window-*`, overlay and stylesheet targets: the page for `mode: 'app'`, the element when
  embedded; shadow root by default) and injects the app CSS (`styles/app.css`, imported `?inline`) into the shadow
  root or `<head>`. `main.ts` mounts the full app; `index.ts` is the embed build's entry.
- `instance.ts`: one `MagidInstance` per mount: the core's `MagidClient` (`clientType` `browser`), a `Store` mirroring
  its state plus toasts (`store.ts`, a tiny zustand stand-in with `select`), prefs with the storage prefix
  (`prefs.ts`), stylesheet sync, `notice` → toast, `viewport` → fullscreen.
- `scope.ts`: `Scope`, the lifetime of a piece of UI (timers, listeners, store subscriptions, child scopes) — what
  React effect cleanups are in rct. Every renderer gets a `Ctx` (`{ magid, scope }`, `render/common.ts`); use
  `watch`/`watchAll`/`watchImpliedClasses` for state, `scope.timeout`/`listen` for the rest. Nothing may outlive its
  scope. They run their callbacks through `scope.run`: an exception goes to the nearest `catchErrors` handler up the
  scopes (React's error boundary), so it can't stop the store from telling the other watchers.
- `render/`: the story. `root.ts` (`renderMagidRoot`, `renderElement`, the narration queue and blocking visuals, as
  rct's MagidRoot/ResponsesContainer), `narration.ts`, `menu.ts`, `command.ts`, `image.ts`, `visual.ts`,
  `detached.ts` (`DETACHED_ELEMENT_RENDERERS`, `INPUT_TYPES`: add new types there), `stream.ts` (streamed texts: the
  core's `stream` nodes as one reused span per stream, plain text kept current from `state.streams`; classes from the core's `streamClassName`, as rct's `StreamText`; the instance's client runs with `streams: true` and `dispose()` closes the connection). Typed texts re-render their DOM on
  every typing step; detached elements and images are built once and reused, so inputs keep focus and state.
- `ui/`: the app around the story: `app.ts` (shell, header, screens, startup, story-only chrome; `serverFreedom: 'bound'` connects by itself and has no End session; the menu toggle and reading mode, `menu.ts`, and the
  shortcuts, `shortcuts.ts`: magid-ui-kit.md §13, §14), `pages.ts` (the
  client lobby: servers; the server lobby: stories with ▶ Begin, as rct), `options.ts`, `stats.ts`, `toasts.ts`. The
  instance's `lobby`, `opening`, `connect`, `beginStory`, `beginLinkedStory`, `beginOperatorStory` and `endSession` follow rct's store (an ended session stays ended). The screen is built once per scene (the core's `sceneSerial`), like rct.
  An update of the scene (an async input's `update-symbol`) is shown in place by `render/root.ts`: only the elements
  the core reports changed are drawn again, at once (`ctx.settled`), and the fields are the scene's (`ctx.scene`,
  by name), so the one being typed into keeps its value and focus. An exception in the scene, while it is built or
  later, shows an error line with "Show the scene again" in its place (`showStoryError`); the header stays.
- `hotkeys.ts`: a copy of rct's `lib/hotkeys.ts` (a choice's `command-hotkeys`, matched against key events); change it
  there and copy it here, with its test. `render/command.ts` listens to them while the button is shown, as rct's
  `CommandButton`.
- `dom/`: framework-free DOM helpers — `h` (element builder), `html.ts` (core HTML tree → DOM), `text.ts` (line breaks
  and typing-style spans, a port of rct's `renderText.tsx`), `typewriter.ts` (plays `typingSchedule`),
  `stylesheets.ts`, `audio.ts`. Owner's decision (2026-11-08): they stay here for now and may move to
  `@magiden/client-core/dom` once settled and rct uses them too.
- `styles/app.css`: generated from rct's `index.css` and CSS modules (classes prefixed `mg-<component>-`, keyframes
  `mg-…`), plus a few rules of its own at the end. When rct's CSS changes, regenerate or port the change.
- `styles/magid-ui.css`: a copy of rct's `src/ui/magid-ui.css`, the Magid UI kit (`magid-ui-kit.md` in rct: tokens on
  `:root` and `:host`, the `mg-` components such as `.mg-btn`, `.mg-modal`, `.mg-header`). `mount.ts` injects it before
  `app.css`. Change it in rct and copy it here. The theme (`ui/theme.ts`, rct's) is set before the first paint by
  `index.html`; `ui/logo.ts` is rct's `MagidLogo`; `ui/dialogFocus.ts` is rct's `useDialogFocus` for a `Scope`.
  `public/` holds rct's icons (the owner's ready-made files, magid-ui-kit.md §9).
- Tests: `startup.test.ts` and `menu.test.ts` are rct's, without React; `render/render.test.ts` (renderers with fake timers), `mount.test.ts` (mounting against a fake server);
  helpers in `test/helpers.ts`.
