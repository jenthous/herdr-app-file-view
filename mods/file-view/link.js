// Cmd-click a file path in a terminal: show it in a viewer window, on whichever
// machine the terminal runs. Pictures, PDFs and media on this computer go to
// the usual opener; folders go to the next handler.
import { exec, openOverlay } from "herdr";

// Shown by the system opener on this computer (pictures are shown in the viewer).
const NATIVE = /\.(heic|pdf|mp4|mov|m4v|webm|mp3|wav|m4a|zip|gz|dmg|app)$/i;
const PICTURE = /\.(png|jpe?g|gif|webp|bmp|svg|ico|tiff?)$/i;

function strip(raw) {
  let s = raw.trim().replace(/^file:\/\/(localhost)?/, "");
  try { s = decodeURIComponent(s); } catch {}
  return s.replace(/#L\d+(-L?\d+)?$/, "").replace(/:\d+(-\d+)?(:\d+)?$/, "").replace(/[),.;:'"`]+$/, "");
}

const TEXT_MAX = 262144;

// One trip to the terminal's machine: expand ~; a folder says D; a file says
// F, its path and size, then its text when small; otherwise L and, for the
// path's folder and (for a relative path) same-named folders up to five levels
// below the terminal's folder, "@folder" and its entries.
const LOOKUP = `
p=$1; rel=$2; cwd=$3; max=$4
case "$p" in "~"|"~/"*) p="$HOME\${p#\\~}";; esac
if [ -d "$p" ]; then echo D; exit 0; fi
if [ -f "$p" ]; then
  n=$(wc -c < "$p" | tr -d ' '); printf 'F\\t%s\\t%s\\n' "$p" "$n"
  [ "$n" -le "$max" ] && cat "$p"; exit 0
fi
echo L
d=$(dirname "$p"); echo "@$d"; ls -1a "$d" 2>/dev/null
case "$rel" in */*) [ -n "$cwd" ] || exit 0
  sub=\${rel%/*}; sub=\${sub#./}
  find "$cwd" -maxdepth 5 \\( -name node_modules -o -name .git -o -name vendor \\) -prune -o -type d -path "*/$sub" -print 2>/dev/null \\
    | awk '{ print length, $0 }' | sort -n | head -5 | cut -d' ' -f2- \\
    | while IFS= read -r x; do [ "$x" = "$d" ] && continue; echo "@$x"; ls -1a "$x" 2>/dev/null; done;;
esac`;

// Text around a path often sticks to it ("foo.sql을", "foo.sql),"). Pick the
// folder entry the clicked name best matches: the longest entry the name
// starts with, else the name without trailing words, else one entry starting
// with it.
function pick(name, entries) {
  const bare = name.replace(/[^\x00-\x7f]+$/, "").replace(/[),.;:'"`\]]+$/, "");
  const lower = (s) => s.toLowerCase();
  return entries.filter((e) => name.startsWith(e)).sort((a, b) => b.length - a.length)[0]
    ?? entries.find((e) => e === bare)
    ?? entries.find((e) => lower(e) === lower(bare))
    ?? (() => { const m = entries.filter((e) => bare && lower(e).startsWith(lower(bare))); return m.length === 1 ? m[0] : null; })();
}

async function lookup(path, rel, cwd, on) {
  const r = await exec("sh", ["-c", LOOKUP, "sh", path, rel ?? "", cwd ?? "", PICTURE.test(path) ? "-1" : String(TEXT_MAX)], { on, timeout: 10000 }).catch(() => null);
  const out = r?.stdout ?? "";
  if (out.startsWith("D\n")) return { dir: true };
  if (out.startsWith("F\t")) {
    const nl = out.indexOf("\n"), [, found, size] = out.slice(0, nl).split("\t");
    return { path: found, text: Number(size) <= TEXT_MAX && !PICTURE.test(found) ? out.slice(nl + 1) : null };
  }
  const name = path.slice(path.lastIndexOf("/") + 1);
  let dir = null, entries = [];
  const blocks = [];
  for (const line of out.split("\n").slice(1)) {
    if (line.startsWith("@")) { if (dir) blocks.push([dir, entries]); dir = line.slice(1); entries = []; }
    else if (line && line !== "." && line !== "..") entries.push(line);
  }
  if (dir) blocks.push([dir, entries]);
  for (const [d, list] of blocks) { const hit = pick(name, list); if (hit) return { path: `${d}/${hit}`, text: null }; }
  return { path, text: null };
}

export async function handleLink({ link, source }) {
  if (link.kind !== "file") return "pass";
  const on = source.machine || null;
  const raw = strip(link.raw);
  const rel = /^[\/~]/.test(raw) ? null : raw;
  let path = link.path ?? raw;
  if (!path.startsWith("/") && !path.startsWith("~") && source.cwd) path = `${source.cwd.replace(/\/$/, "")}/${path.replace(/^\.\//, "")}`;
  if (!on && NATIVE.test(path)) return "pass";
  const hit = await lookup(path, rel, source.cwd, on);
  if (hit.dir) return "pass";
  if (!on && NATIVE.test(hit.path)) return "pass";
  openOverlay({
    mod: "file-view", kind: "window", key: "file-view", width: 0.62, height: 0.82,
    props: { path: hit.path, on, line: link.line ?? null, cwd: source.cwd ?? null, text: hit.text },
  });
  return "handled";
}
