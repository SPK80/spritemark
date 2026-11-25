# AGENTS.md

## Repo shape
- Static files: `index.html` (markup + inline SVG symbol sprite), `styles.css` (all styles), `app.js` (orchestration: `syncAll()`, `tick()`, startup), and `js/*.js` (logic split by responsibility). No package manifest, build, tests, lint/format config, CI, or dependencies; open `index.html` directly in a browser to run it.
- Load order in `index.html` is significant: `js/core.js` → `demo` → `io` → `render` → `interaction` → `slicing` → `panels` → `animations` → `app.js`. They are classic scripts, not modules: top-level `const`/`function` declarations share the global lexical scope. `js/core.js` exposes `SM`; each other file registers its API under `SM.<module>`. `mutate()` calls `SM.core.onChange()`, which `app.js` binds to `syncAll()`, to avoid a direct core→UI dependency.
- All UI text is Russian; keep new labels, tooltips, and messages in Russian.
- Nothing is persisted automatically. Reload rebuilds a procedural 128×64 demo (32 frames, 6 animations); user image/frames are lost unless saved manually as a project. The `Демо-лист` button restores only the built-in demo. `Сохранить проект` / `Открыть проект` work with a `.json` project file that embeds the image as a data URL plus frames, anims, slice settings, view and preview state.

## Editing model
- `S` is document state; `PV` is preview-only state. `syncAll()` rebuilds derived UI (frame list, inspector, animations, export preview); canvas drawing happens in `tick()`.
- Change frames/anims/activeAnim via `mutate(fn, label)` (pointer drags use `commit(label); syncAll()` instead). Direct assignment silently skips undo history and UI refresh.
- Undo snapshots contain only `frames`, `anims`, and `activeAnim` — not image, selection, zoom, or slice settings. Commits with the same label within 900 ms coalesce; history is capped at 100 entries.
- Frames have internal numeric `id`s and animations store those IDs; external JSON identifies frames by `name`. Import resolves animation entries by name, and export generates unique names with `_2`, `_3`, … suffixes. `'all'` is the reserved first pseudo-animation and is never exported.
- `dispatchJSON()` routes any JSON: SpriteMark project files (`app`/`type`/`version` header) go to `importProject()`, which loads the embedded image and restores full state with fresh internal IDs; all other JSON goes to `importJSON()`. Markup import accepts the simple format plus TexturePacker `hash` and Phaser `array` shapes; it replaces markup but never loads an image (only warns if `meta.size` differs from the current image). Only the `simple` markup export includes animations; CSS export references the original image filename.

## Gotchas
- Slicing refuses grids over 2000 cells. Auto-detect refuses images over 2048×2048 and needs a transparent background (alpha ≥ 12, blobs ≥ 2×2 and ≥ 6 px); opaque sheets must use the grid.
- Keyboard shortcuts are ignored while focus is in `input`/`select`/`textarea`; `?` opens the in-app help listing them.
- Frame list shows at most 500 rows and the animation strip 300 chips; the export code preview shows the first 200 frames only, but Download/Copy emit all frames.

## Verification
- No automated suite: open `index.html` in a browser, exercise `Демо-лист`, drag in a PNG, slice/autodetect, preview an animation, export and re-import JSON, save/open a project file (including via drag-and-drop), and check the browser console for errors.
