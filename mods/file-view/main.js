// A viewer window for a file Cmd-clicked in a terminal: syntax-highlighted
// source (Markdown also rendered), on this computer or the terminal's machine.
// Props: { path, on, line, overlay }.
import { View, div, image } from "gpui-kit";
import { v_flex, h_flex, Editor, EditorState, TextView } from "gpui-base";
import { exec, readTextFile, writeTextFile, theme, settings, props, closeOverlay, notify, checking, appHome } from "herdr";

const LANG = { ts: "js", tsx: "js", mts: "js", cts: "js", jsx: "js", mjs: "js", cjs: "js", toml: "yaml", yml: "yaml", jsonc: "json", svelte: "html", vue: "html", htm: "html", kt: "java", kts: "java", sh: "bash", zsh: "bash", py: "python", rs: "rust", rb: "ruby", md: "markdown", mdx: "markdown" };
const MAX = 400000;
const IMAGE = /\.(png|jpe?g|gif|webp|bmp|svg|ico|tiff?)$/i;
// Pictures are shown from a copy in the mod's folder (the image loader reads
// from the app's folder); hidden, so changes in it don't reload the mod.
const CACHE = "mods/file-view/.cache";

const STR = {
  en: { noPath: "No file path", missing: "No such file", binary: "Binary file · no preview", cut: "cut short", unreadable: "Can't read it (too big or not text)",
    loading: "Loading…", source: "Source", preview: "Preview", app: "Default app", appCopy: "Default app (copy)",
    fit: "Fit", actual: "Actual size",
    zedFail: "Couldn't open it in Zed", openFail: "Couldn't open it in the default app", notRead: "The file isn't read yet" },
  ko: { noPath: "파일 경로가 없습니다", missing: "파일이 없습니다", binary: "바이너리 파일이라 미리볼 수 없습니다", cut: "잘림", unreadable: "읽을 수 없습니다 (너무 크거나 텍스트가 아님)",
    loading: "불러오는 중…", source: "원문", preview: "미리보기", app: "기본 앱", appCopy: "기본 앱 (사본)",
    fit: "맞춤", actual: "원래 크기",
    zedFail: "Zed로 열지 못했습니다", openFail: "기본 앱으로 열지 못했습니다", notRead: "파일을 아직 못 읽었습니다" },
};
let lang = "en";
const T = () => STR[lang];
// The Mac's first preferred language, once per app run (English unless it's Korean).
const detect = () => globalThis[Symbol.for("file-view.lang")] ??= exec("defaults", ["read", "-g", "AppleLanguages"])
  .then((r) => { const l = r.stdout.match(/"?([a-z]{2})[-_"\s,]/i)?.[1]?.toLowerCase(); if (STR[l]) lang = l; return lang; })
  .catch(() => lang);

function ext(path) {
  const name = path.split("/").pop() ?? "";
  return name.includes(".") ? name.split(".").pop().toLowerCase() : "txt";
}

export default class FileView extends View {
  init(_props, cx) {
    this.handle = cx.focus_handle();
    this.handle.focus();
    this.key = null;
    if (!checking()) cx.spawn(async (cx) => { lang = await detect(); cx.notify(); });
    this.load(cx);
  }

  load(cx) {
    const p = props() ?? {};
    const key = `${p.on ?? ""}:${p.path}:${p.line ?? ""}`;
    if (key === this.key) return;
    this.key = key;
    this.code?.release(); this.code = null; this.text = null; this.error = null; this.img = null;
    this.rendered = ext(p.path ?? "") in { md: 1, mdx: 1, markdown: 1 };
    if (!p.path) { this.error = T().noPath; return; }
    if (IMAGE.test(p.path)) { this.loadImage(p, key, cx); return; }
    cx.spawn(async (cx) => {
      try {
        // The link handler sends small files with the click; bigger ones are read here.
        const text = typeof p.text === "string" ? p.text : await readTextFile(p.path, { on: p.on ?? null });
        if (this.key !== key) return;
        if (text === null) { this.error = T().missing; return; }
        if (text.includes("\0")) { this.error = T().binary; return; }
        this.text = text.length > MAX ? text.slice(0, MAX) + `\n… (${T().cut})` : text;
        const t = theme(), e = ext(p.path);
        this.code = EditorState.new({
          language: LANG[e] ?? e, readonly: true, value: this.text,
          syntax: { keyword: t.ansi5, string: t.ansi2, comment: t.dim, function: t.ansi4, type: t.ansi3, number: t.ansi1, constant: t.ansi6 },
        });
        if (p.line > 1) {
          this.rendered = false;
          let at = 0;
          for (let n = 1; n < p.line && at >= 0; n++) at = this.text.indexOf("\n", at) + 1 || -1;
          if (at > 0) { this.code.set_selected_range({ start: at, end: at }); this.code.focus(); }
        }
      } catch (err) {
        if (this.key === key) this.error = `${T().unreadable}: ${String(err?.message ?? err).slice(0, 120)}`;
      } finally { cx.notify(); }
    });
  }

  // Copy the picture into the cache (from another machine through hc, byte for
  // byte), read its size, and keep the last 30 copies.
  loadImage(p, key, cx) {
    cx.spawn(async (cx) => {
      try {
        const dir = `${appHome()}/${CACHE}`, name = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext(p.path)}`;
        const r = await exec("sh", ["-c", `mkdir -p "$3" && cd "$3" && ls -1t | tail -n +30 | xargs rm -f;
if [ -n "$1" ]; then hc exec --on "$1" cat "$2" > "$4" || { rm -f "$4"; exit 3; }; else cp "$2" "$4" || exit 3; fi
[ -s "$4" ] || { rm -f "$4"; exit 3; }
sips -g pixelWidth -g pixelHeight "$4" 2>/dev/null | awk '/pixelWidth/{w=$2}/pixelHeight/{h=$2}END{print w+0, h+0}'`,
          "sh", p.on ?? "", p.path, dir, name], { timeout: 60000 });
        if (this.key !== key) return;
        if (r.code !== 0) { this.error = T().missing; return; }
        const [w, h] = r.stdout.trim().split(" ").map(Number);
        this.img = { rel: `${CACHE}/${name}`, abs: `${dir}/${name}`, w: w || 800, h: h || 600, fit: true };
      } catch (err) {
        if (this.key === key) this.error = `${T().unreadable}: ${String(err?.message ?? err).slice(0, 120)}`;
      } finally { cx.notify(); }
    });
  }

  imageBody(t) {
    // Fit: as wide as the window at most (never enlarged); tall captures scroll down.
    const g = this.img, room = Math.max(100, (this.bodyW ?? 900) - 32);
    const k = g.fit ? Math.min(1, room / g.w) : 1;
    return div().id("fv-img").flex_1().min_h(0).overflow_scroll().bg(t.surface ?? t.background)
      .on_size_change((size, cx) => { if (size.width !== this.bodyW) { this.bodyW = size.width; cx.notify(); } })
      .child(div().p(16).flex().justify_center().min_w(g.w * k + 32)
        .child(image(g.rel).w(Math.round(g.w * k)).h(Math.round(g.h * k)).flex_none()));
  }

  async host(on) {
    const list = JSON.parse((await exec("hc", ["machine", "ls"])).stdout).machines ?? [];
    return list.find((m) => m.name === on)?.target ?? on;
  }

  // Zed: this computer's file directly, another machine's over Zed's SSH remoting.
  async openZed() {
    const p = props() ?? {};
    const spot = p.line ? `${p.path}:${p.line}` : p.path;
    try {
      const target = p.on ? `ssh://${await this.host(p.on)}${spot}` : spot;
      const r = await exec("/usr/local/bin/zed", [target]).catch(() => exec("zed", [target]));
      if (r.code !== 0) throw new Error(r.stderr || `zed exited ${r.code}`);
    } catch (err) {
      notify({ title: T().zedFail, body: String(err?.message ?? err), level: "error" });
    }
  }

  // The Mac's default app for this kind of file; another machine's file is
  // copied to a temporary folder first (a copy: edits there don't go back).
  async openDefault() {
    const p = props() ?? {};
    try {
      let path = p.path;
      if (p.on && this.img) path = this.img.abs;
      else if (p.on) {
        if (this.text === null) throw new Error(T().notRead);
        const dir = (await exec("mktemp", ["-d", "/tmp/file-view.XXXXXX"])).stdout.trim();
        path = `${dir}/${p.path.split("/").pop()}`;
        await writeTextFile(path, this.text, null);
      }
      const r = await exec("open", [path]);
      if (r.code !== 0) throw new Error(r.stderr || `open exited ${r.code}`);
    } catch (err) {
      notify({ title: T().openFail, body: String(err?.message ?? err), level: "error" });
    }
  }

  close() { this.code?.release(); this.code = null; closeOverlay(props().overlay); }

  button(id, label, t, onClick) {
    return div().id(id).px(9).h(24).flex().items_center().rounded(6).text_size(12).cursor_pointer()
      .text_color(t.muted).hover((s) => s.bg(t.hover).text_color(t.foreground))
      .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
      .on_click((_e, cx) => { onClick(cx); cx.notify(); })
      .child(label);
  }

  render(cx) {
    this.load(cx);
    const p = props() ?? {}, t = theme(), font = settings();
    const name = (p.path ?? "").split("/").pop();
    const dir = (p.path ?? "").slice(0, -(name.length + 1)).replace(/^\/Users\/[^/]+/, "~");
    const md = ext(p.path ?? "") in { md: 1, mdx: 1, markdown: 1 };
    let body;
    if (this.error) body = div().p(16).text_color(t.dim).child(this.error);
    else if (this.img) body = this.imageBody(t);
    else if (!this.code) body = div().p(16).text_color(t.dim).child(T().loading);
    else if (md && this.rendered) body = div().id("fv-md").flex_1().min_h(0).overflow_y_scrollbar().px(22).py(14)
      .child(TextView.markdown(`fv-${this.key}`, this.text).selectable(true));
    else body = Editor.new(this.code).font_family(font.font_family).text_size(font.font_size).flex_1().min_h(0);
    return v_flex().id("file-view").track_focus(this.handle).size_full().min_h(0).bg(t.background).text_color(t.foreground).text_size(13)
      .on_key_down((e, cx) => { if (e.key === "escape") this.close(); })
      .child(h_flex().h(40).flex_none().pl(14).pr(8).gap(8).items_center().border_b(1).border_color(t.border)
        .child(div().font_semibold().flex_none().child(name))
        .when(p.line > 0, (el) => el.child(div().text_size(12).text_color(t.dim).child(`:${p.line}`)))
        .child(div().flex_1().min_w(0).truncate().text_size(12).text_color(t.dim).child(dir))
        .when(Boolean(p.on), (el) => el.child(div().px(7).h(20).flex().items_center().rounded(5).bg(t.hover).text_size(11).text_color(t.muted).child(p.on)))
        .when(md && Boolean(this.code), (el) => el.child(this.button("fv-md-toggle", this.rendered ? T().source : T().preview, t, () => { this.rendered = !this.rendered; })))
        .when(Boolean(this.img), (el) => el.child(div().text_size(11.5).text_color(t.dim).child(`${this.img.w}×${this.img.h}`))
          .child(this.button("fv-fit", this.img.fit ? T().actual : T().fit, t, () => { this.img.fit = !this.img.fit; })))
        .when(!this.img, (el) => el.child(this.button("fv-zed", "Zed", t, () => this.openZed())))
        .child(this.button("fv-open", p.on ? T().appCopy : T().app, t, () => this.openDefault()))
        .child(this.button("fv-close", "✕", t, () => this.close())))
      .child(body);
  }
}
