"use strict";

/* ═══════════ загрузка ═══════════ */
function loadImage(src, name, preset) {
  S.img = src;
  S.imgName = name;
  S.imgW = src.width;
  S.imgH = src.height;
  idc = 0;
  S.frames = preset ? preset.frames.map((f) => ({ id: nid(), ...f })) : [];
  S.anims = [
    { id: "all", name: "Все кадры", fps: 10, mode: "loop", frames: [] },
  ];
  if (preset)
    for (const a of preset.anims)
      S.anims.push({
        id: nid(),
        name: a.name,
        fps: a.fps,
        mode: a.mode,
        frames: a.names
          .map((n) => {
            const f = S.frames.find((f) => f.name === n);
            return f ? f.id : 0;
          })
          .filter(Boolean),
      });
  S.activeAnim = preset ? S.anims[1].id : "all";
  S.sel = new Set();
  S.q = "";
  $("fsearch").value = "";
  let cell = 32;
  if (preset) cell = 16;
  else {
    const m = Math.min(S.imgW, S.imgH);
    cell =
      [64, 48, 32, 24, 16, 8].find(
        (v) => S.imgW % v === 0 && S.imgH % v === 0,
      ) || (m >= 128 ? 32 : m >= 48 ? 16 : 8);
  }
  S.slice = { cw: cell, ch: cell, mx: 0, my: 0, sx: 0, sy: 0 };
  setSliceInputs();
  PV.idx = 0;
  PV.t = 0;
  PV.dir = 1;
  setPlaying(true);
  resetHistory();
  fitView(false);
  syncAll();
}
function loadFile(file) {
  if (!file) return;
  if (file.type.startsWith("image/")) {
    const fr = new FileReader();
    fr.onload = () => {
      const img = new Image();
      img.onload = () => {
        loadImage(img, file.name);
        toast(`Загружено: ${file.name} (${img.width}×${img.height})`, "ok");
      };
      img.onerror = () => toast("Не удалось прочитать изображение", "err");
      img.src = fr.result;
    };
    fr.onerror = () => toast("Ошибка чтения файла", "err");
    fr.readAsDataURL(file);
  } else if (/\.json$/i.test(file.name) || file.type === "application/json") {
    file
      .text()
      .then(dispatchJSON)
      .catch(() => toast("Ошибка чтения JSON", "err"));
  } else toast("Нужен PNG/JPG или JSON с разметкой/проектом", "err");
}

/* ═══════════ экспорт / импорт ═══════════ */
function uniqueNames(frames) {
  const used = new Set();
  return frames.map((f, i) => {
    let n = (f.name || "").trim() || "frame_" + i;
    const base = n;
    let k = 2;
    while (used.has(n)) n = base + "_" + k++;
    used.add(n);
    return n;
  });
}
function downloadText(txt, filename, mime) {
  const blob = new Blob([txt], { type: mime });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
  return filename;
}
function imageDataURL() {
  const img = S.img;
  if (!img) throw new Error("нет изображения");
  if (img instanceof HTMLCanvasElement) return img.toDataURL("image/png");
  if (img instanceof HTMLImageElement && /^data:image\//i.test(img.src))
    return img.src;
  const c = document.createElement("canvas");
  c.width = S.imgW;
  c.height = S.imgH;
  c.getContext("2d").drawImage(img, 0, 0, S.imgW, S.imgH);
  return c.toDataURL("image/png");
}
function buildProject() {
  return {
    app: "SpriteMark",
    type: "project",
    version: 1,
    savedAt: new Date().toISOString(),
    image: {
      name: S.imgName,
      width: S.imgW,
      height: S.imgH,
      data: imageDataURL(),
    },
    state: {
      frames: S.frames.map((f) => ({ ...f })),
      anims: S.anims.map((a) => ({ ...a, frames: a.frames.slice() })),
      activeAnim: S.activeAnim,
      selection: [...S.sel],
      slice: { ...S.slice },
      view: {
        tool: S.tool,
        zoom: S.zoom,
        panX: S.panX,
        panY: S.panY,
        showGrid: S.showGrid,
        showLabels: S.showLabels,
        showChecker: S.showChecker,
        snap: S.snap,
        q: S.q,
      },
      preview: {
        scale: PV.scale,
        bg: PV.bg,
        color: PV.color,
        onion: PV.onion,
      },
    },
  };
}
function saveProject() {
  try {
    const txt = JSON.stringify(buildProject(), null, 2);
    const base =
      (S.imgName.replace(/\.[^.]+$/, "") || "spritemark") + ".project.json";
    downloadText(txt, base, "application/json");
    toast(`Проект сохранён: ${base}`, "ok");
  } catch (err) {
    toast("Не удалось сохранить проект: " + err.message, "err");
  }
}
function buildExport(fmt, subset) {
  const names = uniqueNames(S.frames);
  const nameOf = new Map(S.frames.map((f, i) => [f.id, names[i]]));
  const idxs = subset.map((f) => S.frames.indexOf(f));
  const meta = {
    app: "SpriteMark",
    version: "1.0",
    image: S.imgName,
    size: { w: S.imgW, h: S.imgH },
    format: "RGBA8888",
    scale: "1",
  };
  if (fmt === "hash") {
    const fr = {};
    subset.forEach((f, k) => {
      fr[names[idxs[k]]] = {
        frame: { x: f.x, y: f.y, w: f.w, h: f.h },
        rotated: false,
        trimmed: false,
        spriteSourceSize: { x: 0, y: 0, w: f.w, h: f.h },
        sourceSize: { w: f.w, h: f.h },
        pivot: { x: 0.5, y: 0.5 },
      };
    });
    return JSON.stringify({ frames: fr, meta }, null, 2);
  }
  if (fmt === "array") {
    const fr = subset.map((f, k) => ({
      filename: names[idxs[k]],
      frame: { x: f.x, y: f.y, w: f.w, h: f.h },
      rotated: false,
      trimmed: false,
      spriteSourceSize: { x: 0, y: 0, w: f.w, h: f.h },
      sourceSize: { w: f.w, h: f.h },
    }));
    return JSON.stringify({ frames: fr, meta }, null, 2);
  }
  if (fmt === "css") {
    const used = new Set();
    let out = `/* SpriteMark · ${S.imgName} · ${S.imgW}×${S.imgH} */\n.sm-sprite{background-image:url('${S.imgName}');background-repeat:no-repeat;display:inline-block;}\n`;
    subset.forEach((f, k) => {
      let n = "sm-" + names[idxs[k]].replace(/[^a-zA-Z0-9_-]+/g, "-");
      const base = n;
      let c = 2;
      while (used.has(n)) n = base + "-" + c++;
      used.add(n);
      out += `.${n}{width:${f.w}px;height:${f.h}px;background-position:-${f.x}px -${f.y}px;}\n`;
    });
    return out;
  }
  const animations = {};
  for (const a of S.anims) {
    if (a.id === "all" || !a.frames.length) continue;
    animations[a.name] = {
      frames: a.frames.map((id) => nameOf.get(id)).filter(Boolean),
      fps: a.fps,
      mode: a.mode,
    };
  }
  return JSON.stringify(
    {
      image: S.imgName,
      size: { w: S.imgW, h: S.imgH },
      frames: subset.map((f, k) => ({
        name: names[idxs[k]],
        x: f.x,
        y: f.y,
        w: f.w,
        h: f.h,
      })),
      animations,
    },
    null,
    2,
  );
}
function hlJSON(src) {
  const re =
    /("(?:\\.|[^"\\])*")(\s*:)?|(-?\d+(?:\.\d+)?)|\b(true|false|null)\b/g;
  let out = "",
    last = 0,
    m;
  while ((m = re.exec(src))) {
    out += esc(src.slice(last, m.index));
    if (m[1] !== undefined)
      out +=
        m[2] !== undefined
          ? `<span class="jk">${esc(m[1])}</span>${esc(m[2])}`
          : `<span class="js">${esc(m[1])}</span>`;
    else if (m[3] !== undefined) out += `<span class="jn">${m[3]}</span>`;
    else out += `<span class="jb">${m[0]}</span>`;
    last = re.lastIndex;
  }
  return out + esc(src.slice(last));
}
function updateExport() {
  const fmt = $("fmtSel").value;
  const LIM = 200,
    full = S.frames.length,
    subset = full > LIM ? S.frames.slice(0, LIM) : S.frames;
  const txt = buildExport(fmt, subset);
  $("codeOut").innerHTML = fmt === "css" ? esc(txt) : hlJSON(txt);
  const note = $("codeNote");
  if (full > LIM) {
    note.hidden = false;
    note.textContent = `Предпросмотр: первые ${LIM} из ${full} кадров. «Скачать» и «Копировать» отдают полный файл.`;
  } else note.hidden = true;
}
const updateExportD = debounce(updateExport, 120);
$("fmtSel").addEventListener("change", updateExport);
$("btnDownload").onclick = () => {
  const fmt = $("fmtSel").value;
  const txt = buildExport(fmt, S.frames);
  const base = S.imgName.replace(/\.[^.]+$/, "") || "sprites";
  const file = downloadText(
    txt,
    base + (fmt === "css" ? ".css" : ".json"),
    fmt === "css" ? "text/css" : "application/json",
  );
  toast(`Сохранено: ${file}`, "ok");
};
$("btnCopy").onclick = async () => {
  const txt = buildExport($("fmtSel").value, S.frames);
  try {
    await navigator.clipboard.writeText(txt);
    toast("Разметка скопирована в буфер", "ok");
  } catch (_) {
    try {
      const ta = document.createElement("textarea");
      ta.value = txt;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
      toast("Разметка скопирована в буфер", "ok");
    } catch (e) {
      toast("Не удалось скопировать — используйте «Скачать»", "err");
    }
  }
};
$("btnImport").onclick = () => $("fileJson").click();
$("btnSaveProject").onclick = saveProject;
$("btnOpenProject").onclick = () => $("fileProject").click();
for (const id of ["fileJson", "fileProject"])
  $(id).addEventListener("change", (e) => {
    const f = e.target.files[0];
    e.target.value = "";
    if (f)
      f.text()
        .then(dispatchJSON)
        .catch(() => toast("Ошибка чтения JSON", "err"));
  });
function dispatchJSON(text) {
  let j = null;
  try {
    j = JSON.parse(text);
  } catch (_) {}
  if (j && j.app === "SpriteMark" && j.type === "project")
    importProject(text, j);
  else importJSON(text);
}
function num(v, def) {
  const n = Number(v);
  return Number.isFinite(n) ? n : def;
}
function flag(v, def) {
  return v === undefined ? def : !!v;
}
function prepareProjectState(p) {
  const st = p.state || {};
  if (!Array.isArray(st.frames)) throw new Error("нет списка кадров");
  const w = Math.max(1, Math.round(num(p.image.width, 1)));
  const h = Math.max(1, Math.round(num(p.image.height, 1)));
  const frames = [],
    idMap = new Map(),
    nameMap = new Map();
  for (const [i, f] of st.frames.entries()) {
    if (!f || typeof f !== "object") continue;
    const old = Number(f.id);
    const id = nid();
    if (Number.isInteger(old)) idMap.set(old, id);
    const name = String(f.name || "frame_" + i).slice(0, 48);
    const x = clamp(Math.round(num(f.x, 0)), 0, w - 1);
    const y = clamp(Math.round(num(f.y, 0)), 0, h - 1);
    frames.push({
      id,
      name,
      x,
      y,
      w: clamp(Math.round(num(f.w, 1)), 1, w - x),
      h: clamp(Math.round(num(f.h, 1)), 1, h - y),
    });
    nameMap.set(name, id);
  }
  const anims = [
    { id: "all", name: "Все кадры", fps: 10, mode: "loop", frames: [] },
  ];
  const animMap = new Map();
  for (const a of Array.isArray(st.anims) ? st.anims : []) {
    if (!a || typeof a !== "object" || String(a.id) === "all") continue;
    const refs = (Array.isArray(a.frames) ? a.frames : [])
      .map((v) => idMap.get(Number(v)) || nameMap.get(String(v)) || 0)
      .filter(Boolean);
    const id = nid();
    animMap.set(String(a.id), id);
    anims.push({
      id,
      name: String(a.name || "Анимация " + anims.length).slice(0, 40),
      fps: clamp(Math.round(num(a.fps, 10)), 1, 60),
      mode: ["loop", "ping", "once"].includes(a.mode) ? a.mode : "loop",
      frames: refs,
    });
  }
  const activeAnim = animMap.has(String(st.activeAnim))
    ? animMap.get(String(st.activeAnim))
    : "all";
  const selection = Array.isArray(st.selection)
    ? st.selection.map((v) => idMap.get(Number(v))).filter(Boolean)
    : [];
  return { frames, anims, activeAnim, selection };
}
function applyProject(p, img, prep) {
  const st = p.state || {};
  loadImage(img, String(p.image.name || "project.png"));
  S.frames = prep.frames;
  for (const f of S.frames) {
    f.x = clamp(f.x, 0, Math.max(0, S.imgW - 1));
    f.y = clamp(f.y, 0, Math.max(0, S.imgH - 1));
    f.w = clamp(f.w, 1, Math.max(1, S.imgW - f.x));
    f.h = clamp(f.h, 1, Math.max(1, S.imgH - f.y));
  }
  S.anims = prep.anims;
  S.activeAnim = prep.activeAnim;
  S.sel = new Set(prep.selection);
  idc = Math.max(
    idc,
    ...prep.frames.map((f) => f.id),
    ...prep.anims.filter((a) => typeof a.id === "number").map((a) => a.id),
  );

  const sl = st.slice || {};
  for (const k of SLICE_IDS) {
    const el = $(k),
      min = Number(el.min) || 0,
      max = Number(el.max) || 4096;
    S.slice[k] = clamp(Math.round(num(sl[k], S.slice[k])), min, max);
  }
  const vw = st.view || {};
  if (["select", "draw", "hand"].includes(vw.tool)) S.tool = vw.tool;
  S.showGrid = flag(vw.showGrid, false);
  S.showLabels = flag(vw.showLabels, true);
  S.showChecker = flag(vw.showChecker, true);
  S.snap = flag(vw.snap, true);
  S.q = String(vw.q || "");
  $("fsearch").value = S.q;
  const z = num(vw.zoom, 0);
  if (z > 0) {
    S.zoom = clamp(z, 0.05, 40);
    S.panX = num(vw.panX, 0);
    S.panY = num(vw.panY, 0);
  }

  const pr = st.preview || {};
  PV.scale = clamp(Math.round(num(pr.scale, PV.scale)), 1, 12);
  PV.bg = ["checker", "dark", "color"].includes(pr.bg) ? pr.bg : "checker";
  PV.color = /^#[0-9a-f]{6}$/i.test(pr.color) ? pr.color : "#29366f";
  PV.onion = !!pr.onion;
  PV.idx = 0;
  PV.t = 0;
  PV.dir = 1;

  setSliceInputs();
  setTool(S.tool);
  for (const [id, key] of [
    ["tGrid", "showGrid"],
    ["tLabels", "showLabels"],
    ["tChecker", "showChecker"],
    ["tSnap", "snap"],
  ])
    $(id).classList.toggle("on", !!S[key]);
  $("pvScale").value = PV.scale;
  $("scaleOut").textContent = "×" + PV.scale;
  paintRange($("pvScale"));
  $("pvColor").value = PV.color;
  $("onion").checked = PV.onion;
  setBg(PV.bg);
  setPlaying(true);
  zoomUI();

  if (SM.core.onChange) SM.core.onChange();
  resetHistory();
  toast(
    `Проект загружен: ${S.frames.length} кадр., ${S.anims.length - 1} аним.`,
    "ok",
  );
}
function importProject(text, parsed) {
  let p = parsed;
  try {
    p = p || JSON.parse(text);
  } catch (_) {
    toast("Проект: некорректный JSON", "err");
    return;
  }
  if (!p || p.app !== "SpriteMark" || p.type !== "project") {
    toast("Это не проект SpriteMark (.project.json)", "err");
    return;
  }
  if (Number(p.version) !== 1) {
    toast(`Неподдерживаемая версия проекта: ${p.version}`, "err");
    return;
  }
  const data = p.image && p.image.data;
  if (typeof data !== "string" || !/^data:image\//i.test(data)) {
    toast("В проекте нет изображения", "err");
    return;
  }
  let prep;
  try {
    prep = prepareProjectState(p);
  } catch (err) {
    toast("Проект повреждён: " + err.message, "err");
    return;
  }
  const img = new Image();
  img.onload = () => {
    try {
      applyProject(p, img, prep);
    } catch (err) {
      toast("Не удалось открыть проект: " + err.message, "err");
    }
  };
  img.onerror = () => toast("Не удалось прочитать изображение из проекта", "err");
  img.src = data;
}
function importJSON(text) {
  try {
    const j = JSON.parse(text);
    let items = null;
    if (Array.isArray(j.frames))
      items = j.frames.map((f) => ({
        name: f.filename || f.name,
        r: f.frame || f,
      }));
    else if (j.frames && typeof j.frames === "object")
      items = Object.entries(j.frames).map(([k, v]) => ({
        name: k,
        r: v.frame || v,
      }));
    if (!items) throw new Error("не найден блок frames");
    const frames = [];
    for (const it of items) {
      const r = it.r;
      const x = Math.round(+r.x),
        y = Math.round(+r.y),
        w = Math.round(+r.w),
        h = Math.round(+r.h);
      if (![x, y, w, h].every(Number.isFinite) || w < 1 || h < 1) continue;
      frames.push({
        id: nid(),
        name: String(it.name || "frame_" + frames.length),
        x: Math.max(0, x),
        y: Math.max(0, y),
        w,
        h,
      });
    }
    if (!frames.length) throw new Error("нет корректных кадров");
    const byName = new Map(frames.map((f) => [f.name, f.id]));
    const anims = [S.anims[0]];
    const src = j.animations;
    if (src) {
      const entries = Array.isArray(src)
        ? src.map((a) => [a.name, a])
        : Object.entries(src);
      for (const [nm, a] of entries) {
        if (!a || !Array.isArray(a.frames)) continue;
        const ids = a.frames.map((n) => byName.get(n)).filter(Boolean);
        if (ids.length)
          anims.push({
            id: nid(),
            name: String(nm || "anim"),
            fps: clamp(Math.round(+a.fps) || 10, 1, 60),
            mode: ["loop", "ping", "once"].includes(a.mode) ? a.mode : "loop",
            frames: ids,
          });
      }
    }
    mutate(() => {
      S.frames = frames;
      S.anims = anims;
      S.activeAnim = anims.length > 1 ? anims[1].id : "all";
      S.sel.clear();
    });
    PV.idx = 0;
    PV.t = 0;
    if (
      j.meta &&
      j.meta.size &&
      (j.meta.size.w !== S.imgW || j.meta.size.h !== S.imgH)
    )
      toast(
        `Внимание: размер листа в JSON (${j.meta.size.w}×${j.meta.size.h}) ≠ текущему (${S.imgW}×${S.imgH})`,
        "info",
      );
    toast(`Импортировано кадров: ${frames.length}`, "ok");
  } catch (err) {
    toast("Импорт не удался: " + err.message, "err");
  }
}

SM.io = {
  loadImage,
  loadFile,
  buildExport,
  uniqueNames,
  hlJSON,
  buildProject,
  saveProject,
  downloadText,
  updateExport,
  updateExportD,
  dispatchJSON,
  importProject,
  importJSON,
};
