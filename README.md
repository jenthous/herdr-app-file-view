# File View for Herdr

**⌘-click a file path in a terminal and read it right there, even when the terminal runs on another computer.** A viewer window in the [Herdr app](https://herdr.dev) with syntax colors, rendered Markdown and a jump to the clicked line, plus one click on to Zed or your default app.

![File View: link.js opened at line 20](preview.png)

## Why

Agents end their work with lists of files: "migrations/2026-11-26-…sql을 운영에 적용", "see src/auth.ts:42". Herdr can open a path from a terminal on this computer with the system opener, but a path printed in a terminal on another machine opens nothing, and a path the agent printed from a subfolder, or with a word stuck to it, isn't found. File View reads the file where the terminal runs and finds what was meant.

## Features

- **⌘-click (Ctrl-click) a path** in any terminal: a window opens over the app with the file. Click another path and the same window shows it.
- **Any machine.** The file is read from the terminal's computer (`hc` machines), so remote paths work like local ones; the header names the machine.
- **Syntax colors** from the app's code view (SQL, shell, Python, Go, JS/TS, Rust, JSON, YAML and more), with line numbers and folding. Read-only; select and copy as usual.
- **Pictures** (png, jpg, gif, webp, bmp, svg, ico, tiff) fitted to the window's width, tall captures scrolling, with **Actual size** / **Fit**; remote ones are copied over byte for byte.
- **Markdown rendered**, with a **Source** / **Preview** switch.
- **The clicked line.** `file.ts:42`, `file.ts:42:7`, `#L42` jump to that line.
- **Finds what was meant.**
  - Words stuck to the path (`foo.sql을`, `foo.sql),`) are dropped: the longest file in that folder the clicked text starts with wins.
  - A path printed from below the terminal's folder (terminal in `~/wt`, agent in `~/wt/api` printing `migrations/x.sql`) is looked for up to five folders down (skipping `node_modules`, `.git`, `vendor`).
- **Zed** opens the file at its line; a remote file opens over Zed's SSH remoting (`ssh://<host>/path`), so edits go back to that computer.
- **Default app** opens it with whatever macOS uses for that kind of file. A remote file is copied to a temporary folder first (the button says "copy": edits there stay local).
- **Leaves the rest alone.** PDFs, media, HEIC and archives on this computer, and folders, go on to Herdr's usual opener.
- **English and Korean**, from the Mac's language.

## Install

Ask the agent in your Herdr terminal: *"add herdr.dev/mods/jenthous/herdr-app-file-view"*.

Or by hand: copy `mods/file-view` into `~/.config/herdr-app/mods/`, then `herdr-app check ~/.config/herdr-app/mods/file-view`. Herdr adds it to your personal layout's `link_handlers` the first time; on a shipped layout, clone it first (`layout.clone`).

## Keys

| Key | Does |
|---|---|
| `⌘`-click a path | open it in the viewer |
| `Esc` | close the viewer |

## Needs

- Herdr app 0.1.17 or newer (terminal link handlers).
- For **Zed**: the `zed` command (Zed → Install CLI). Remote files need SSH access to the host Herdr uses for that machine.

## License

MIT
