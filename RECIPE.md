# File View

A Herdr app terminal link handler: ⌘-click (Ctrl-click) a file path in any terminal and a viewer window shows the file, read from the computer that terminal runs on, with buttons to open it in Zed or the default app.

![File View](preview.png)

## Files

- `mods/file-view/mod.json`: `place: none`; `overlay` `{ kind: window, key: file-view, width: 0.62, height: 0.82 }`; `link_handlers: [{ kind: file, pattern: "." }]`.
- `link.js`: `handleLink({ link, source })`.
- `main.js`: the viewer window.

## The click (`link.js`)

1. Only `link.kind === "file"`; URLs pass.
2. `on` is `source.machine` (null: this computer).
3. The path: `link.path` when Herdr resolved one; else the raw text with `file://`, `#L5-L12`, `:5-12`, `:5:7` and trailing `),.;:'"\`` removed, `~` expanded with the machine's `$HOME`, and a relative path joined to `source.cwd`.
4. **Resolve** (one `sh` on the machine): if the path exists, keep it. Else list its folder and pick, in order: the longest entry the clicked name starts with (`foo.sql을` → `foo.sql`); the entry equal to the name without trailing non-ASCII and punctuation; the same ignoring case; the only entry starting with it.
5. **Below:** still missing and the clicked text was relative: `find <cwd> -maxdepth 5` for folders whose path ends with the relative folder (pruning `node_modules`, `.git`, `vendor`), the five shortest, and resolve the name in each; first hit wins.
6. On this computer, pictures, PDFs, media and archives pass (the system opener is better); folders pass.
7. `openOverlay({ mod: "file-view", kind: "window", key: "file-view", width: 0.62, height: 0.82, props: { path, on, line, cwd } })` and `"handled"`. The key makes a new click replace the open window in place.

## The window (`main.js`)

- **Header** 40 px, `border` below: the file name semibold, `:line` in `dim` when given, the folder (`/Users/<you>` as `~`) in `dim` 12 px truncated, a machine chip (`hover` background, 11 px `muted`) for remote files, then 24 px text buttons (`muted`, `hover` background on hover): **Source/Preview** (Markdown only), **Zed**, **Default app** (**Default app (copy)** for remote files), **✕**. Buttons stop mouse-down so they don't drag the window.
- **Body:** `readTextFile(path, { on })` (≤ 1 MiB). Missing: "No such file". A NUL byte: "Binary file · no preview". Over 400,000 characters: cut, with "… (cut short)".
  - Code: `EditorState.new({ language, readonly: true, value, syntax })`; language from the extension (`ts/tsx/jsx/mjs/cjs` → `js`, `yml/toml` → `yaml`, `sh/zsh` → `bash`, `py` → `python`, `rs` → `rust`, `md/mdx` → `markdown`, else the extension); syntax colors from the theme: keyword `ansi5`, string `ansi2`, comment `dim`, function `ansi4`, type `ansi3`, number `ansi1`, constant `ansi6`; the app's terminal font and size.
  - With a line: the cursor at that line's start and the editor focused, so it scrolls there.
  - Markdown starts rendered (`TextView.markdown`, selectable, 22 px sides) unless a line was given.
- **Zed:** `zed <path>[:line]`; remote: `zed ssh://<target><path>[:line]` with `target` from `hc machine ls` (the SSH host of that machine name). Failure: an error toast.
- **Default app:** `open <path>`; remote: write the text read to `mktemp -d /tmp/file-view.XXXXXX/<name>` and open that.
- **Esc** or ✕ closes the window.
- **Language:** English, or Korean when the Mac's first preferred language is Korean (`defaults read -g AppleLanguages`, once per run, not during `herdr-app check`).
