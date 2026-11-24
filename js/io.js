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
      .then(importJSON)
      .catch(() => toast("Ошибка чтения JSON", "err"));
  } else toast("Нужен PNG/JPG или JSON с разметкой", "err");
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
  const blob = new Blob([txt], {
    type: fmt === "css" ? "text/css" : "application/json",
  });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = base + (fmt === "css" ? ".css" : ".json");
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
  toast(`Сохранено: ${a.download}`, "ok");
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
$("fileJson").addEventListener("change", (e) => {
  const f = e.target.files[0];
  e.target.value = "";
  if (f)
    f.text()
      .then(importJSON)
      .catch(() => toast("Ошибка чтения JSON", "err"));
});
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
  updateExport,
  updateExportD,
  importJSON,
};
