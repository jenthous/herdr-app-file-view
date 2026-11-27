# Changelog

## v0.1.1

- **Opens faster on other computers:** a click now makes one trip to the terminal's machine instead of up to five: one script there expands `~`, finds the file (or the closest match, or the same folder below the terminal's), tells a folder apart, and sends a file of up to 256 KB along with the answer, so the viewer shows it without reading again.

## v0.1.0

- **⌘-click a path to read it:** a viewer window with syntax colors, rendered Markdown (Source / Preview), and the clicked `:line` selected.
- **Remote terminals:** the file is read from the computer the terminal runs on.
- **Finds what was meant:** drops words stuck to a path (`foo.sql을`), and looks below the terminal's folder when the agent printed the path from a subfolder.
- **Zed and default app:** open the file in Zed (remote files over SSH) or in the macOS default app (remote files as a temporary copy).
