// Cmd-click a file path in a terminal: show it in a viewer window, on whichever
// machine the terminal runs. Pictures, PDFs and media on this computer go to
// the usual opener; folders go to the next handler.
import { exec, openOverlay } from "herdr";

const NATIVE = /\.(png|jpe?g|gif|webp|heic|bmp|tiff?|ico|pdf|mp4|mov|m4v|webm|mp3|wav|m4a|zip|gz|dmg|app)$/i;

function strip(raw) {
  let s = raw.trim().replace(/^file:\/\/(localhost)?/, "");
  try { s = decodeURIComponent(s); } catch {}
  return s.replace(/#L\d+(-L?\d+)?$/, "").replace(/:\d+(-\d+)?(:\d+)?$/, "").replace(/[),.;:'"`]+$/, "");
}

// Text around a path often sticks to it ("foo.sql을", "foo.sql),"). When the
// exact path is missing, pick the folder entry the clicked name best matches:
// the longest entry the name starts with, else one entry starting with the name.
async function resolve(path, on) {
  const r = await exec("sh", ["-c", 'if [ -e "$1" ]; then echo "="; else ls -1a "$(dirname "$1")" 2>/dev/null; fi', "sh", path], { on, timeout: 5000 }).catch(() => null);
  if (!r) return null;
  if (r.stdout.startsWith("=\n") || r.stdout === "=") return path;
  const cut = path.lastIndexOf("/"), dir = path.slice(0, cut), name = path.slice(cut + 1);
  const entries = r.stdout.split("\n").filter((e) => e && e !== "." && e !== "..");
  const bare = name.replace(/[^\x00-\x7f]+$/, "").replace(/[),.;:'"`\]]+$/, "");
  const prefix = entries.filter((e) => name.startsWith(e)).sort((a, b) => b.length - a.length)[0];
  const lower = (s) => s.toLowerCase();
  const pick = prefix
    ?? entries.find((e) => e === bare)
    ?? entries.find((e) => lower(e) === lower(bare))
    ?? (() => { const m = entries.filter((e) => bare && lower(e).startsWith(lower(bare))); return m.length === 1 ? m[0] : null; })();
  return pick ? `${dir}/${pick}` : null;
}

// The agent may have moved below the terminal's folder (cwd ~/wt, path printed
// from ~/wt/api): look for the relative path's folder a few levels down.
async function below(cwd, rel, on) {
  const cut = rel.lastIndexOf("/");
  if (cut <= 0) return null;
  const sub = rel.slice(0, cut).replace(/^\.\//, ""), name = rel.slice(cut + 1);
  const r = await exec("find", [cwd, "-maxdepth", "5", "(", "-name", "node_modules", "-o", "-name", ".git", "-o", "-name", "vendor", ")", "-prune", "-o", "-type", "d", "-path", `*/${sub}`, "-print"], { on, timeout: 8000 }).catch(() => null);
  const dirs = (r?.stdout ?? "").split("\n").filter(Boolean).sort((a, b) => a.length - b.length).slice(0, 5);
  for (const d of dirs) { const hit = await resolve(`${d}/${name}`, on); if (hit) return hit; }
  return null;
}

export async function handleLink({ link, source }) {
  if (link.kind !== "file") return "pass";
  const on = source.machine || null;
  let path = link.path;
  const raw = strip(link.raw);
  let rel = /^[\/~]/.test(raw) ? null : raw;
  if (!path) {
    path = strip(link.raw);
    if (path.startsWith("~")) {
      const home = (await exec("sh", ["-c", "printf %s \"$HOME\""], { on, timeout: 5000 }).catch(() => null))?.stdout;
      if (home) path = home + path.slice(1);
    } else if (!path.startsWith("/") && source.cwd) path = `${source.cwd.replace(/\/$/, "")}/${path.replace(/^\.\//, "")}`;
  }
  path = (await resolve(path, on)) ?? (rel && source.cwd && (await below(source.cwd, rel, on))) ?? path;
  if (!on && NATIVE.test(path)) return "pass";
  const dir = await exec("test", ["-d", path], { on, timeout: 5000 }).then((r) => r.code === 0).catch(() => false);
  if (dir) return "pass";
  openOverlay({
    mod: "file-view", kind: "window", key: "file-view", width: 0.62, height: 0.82,
    props: { path, on, line: link.line ?? null, cwd: source.cwd ?? null },
  });
  return "handled";
}
