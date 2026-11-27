"use strict";

/* ═══════════ анимации / предпросмотр ═══════════ */
const PV_SCALE_MIN = 0.01,
  PV_SCALE_MAX = 12;
function normScale(v) {
  if (v === "" || v === null || v === undefined) return PV.scale;
  const n = Number(v);
  return Number.isFinite(n)
    ? clamp(Math.round(n * 100) / 100, PV_SCALE_MIN, PV_SCALE_MAX)
    : PV.scale;
}
function setPreviewScale(v) {
  PV.scale = normScale(v);
  $("pvScale").value = PV.scale;
  $("pvScaleNum").value = PV.scale;
  paintRange($("pvScale"));
  pvDirty = true;
}
function currentFitScale() {
  const { frames } = getSeq();
  const f = frames[clamp(PV.idx, 0, frames.length - 1)];
  if (!f || !f.w || !f.h || !pv._w || !pv._h) return PV.scale;
  const raw = Math.min((pv._w - 14) / f.w, (pv._h - 14) / f.h);
  return clamp(Math.floor(raw * 100) / 100, PV_SCALE_MIN, PV_SCALE_MAX);
}
function applyAutoFit() {
  if (!PV.autoFit) return;
  const s = currentFitScale();
  if (s !== PV.scale) setPreviewScale(s);
}
function setAutoFit(on, apply = true) {
  PV.autoFit = !!on;
  $("pvFit").classList.toggle("on", PV.autoFit);
  if (PV.autoFit && apply) applyAutoFit();
  pvDirty = true;
}
function getSeq() {
  if (seqCache) return seqCache;
  const anim = S.anims.find((a) => a.id === S.activeAnim) || S.anims[0];
  const map = new Map(S.frames.map((f) => [f.id, f]));
  const frames =
    anim.id === "all"
      ? S.frames.slice()
      : anim.frames.map((id) => map.get(id)).filter(Boolean);
  seqCache = { anim, frames };
  return seqCache;
}
function setPlaying(v) {
  PV.playing = v;
  const b = $("pvPlay");
  b.querySelector("use").setAttribute("href", v ? "#i-pause" : "#i-play");
  b.querySelector("span").textContent = v ? "Пауза" : "Пуск";
}
function togglePlay() {
  const { anim, frames } = getSeq();
  if (!frames.length) return;
  if (!PV.playing && anim.mode === "once" && PV.idx >= frames.length - 1) {
    PV.idx = 0;
    PV.t = 0;
    PV.dir = 1;
  }
  setPlaying(!PV.playing);
  updatePvMeta();
  pvDirty = true;
}
function advance(dir, anim, n) {
  if (anim.mode === "ping" && n > 1) {
    let ni = PV.idx + dir * PV.dir;
    if (ni >= n) {
      PV.dir = -1;
      ni = n - 2;
    } else if (ni < 0) {
      PV.dir = 1;
      ni = 1;
    }
    PV.idx = ni;
  } else if (anim.mode === "once") {
    if (PV.idx + dir >= n) {
      PV.idx = n - 1;
      setPlaying(false);
    } else PV.idx = Math.max(0, PV.idx + dir);
  } else PV.idx = (PV.idx + dir + n) % n;
  updatePvMeta();
}
function stepManual(d) {
  const { frames } = getSeq();
  if (!frames.length) return;
  setPlaying(false);
  PV.idx = (PV.idx + d + frames.length) % frames.length;
  PV.t = 0;
  PV.dir = 1;
  updatePvMeta();
  pvDirty = true;
}
function updatePvMeta() {
  const { anim, frames } = getSeq();
  $("pvCount").textContent = frames.length
    ? `${PV.idx + 1} / ${frames.length}`
    : "—";
  $("pvName").textContent = anim.name;
  const strip = $("strip");
  strip
    .querySelectorAll(".fchip")
    .forEach((c, i) => c.classList.toggle("cur", i === PV.idx));
  const cur = strip.querySelector(".fchip.cur");
  if (cur && PV.playing) {
    const l = cur.offsetLeft - strip.offsetLeft,
      r = l + cur.offsetWidth;
    if (l < strip.scrollLeft) strip.scrollLeft = l - 4;
    else if (r > strip.scrollLeft + strip.clientWidth)
      strip.scrollLeft = r - strip.clientWidth + 4;
  }
  updateAnimEditUI();
  applyAutoFit();
}
function activeEditableAnim() {
  const anim = S.anims.find((a) => a.id === S.activeAnim);
  return anim && anim.id !== "all" ? anim : null;
}
function animFrameIds(anim) {
  const ids = new Set(S.frames.map((f) => f.id));
  return anim.frames.filter((id) => ids.has(id));
}
function resetPlayhead(i) {
  PV.idx = Math.max(0, i);
  PV.t = 0;
  PV.dir = 1;
}
function updateAnimEditUI() {
  const anim = activeEditableAnim();
  const ids = anim ? animFrameIds(anim) : [];
  const cur = clamp(PV.idx, 0, Math.max(0, ids.length - 1));
  $("animAddSel").disabled = !anim || !S.sel.size;
  $("animDelFrame").disabled = !anim || !ids.length;
  $("animMovePrev").disabled = !anim || cur === 0;
  $("animMoveNext").disabled = !anim || cur >= ids.length - 1;
  $("animEditHint").textContent = !anim
    ? "«Все кадры» — служебный список: выберите обычную анимацию, чтобы править её кадры."
    : !ids.length
      ? "Анимация пуста. Выделите кадры в списке или на холсте и нажмите «Добавить выделенные»."
      : "Клик по чипу выбирает кадр предпросмотра; перетаскивание меняет порядок. Стрелки и корзина работают с текущим кадром.";
}
function rebuildStrip() {
  const { frames } = getSeq();
  const strip = $("strip");
  strip.innerHTML = "";
  const editable = !!activeEditableAnim();
  strip.classList.toggle("editable", editable);
  const cap = Math.min(frames.length, 300);
  const idxOf = new Map(S.frames.map((f, i) => [f.id, i]));
  for (let i = 0; i < cap; i++) {
    const b = document.createElement("button");
    b.className = "fchip";
    b.dataset.i = i;
    b.textContent = idxOf.get(frames[i].id);
    b.title = frames[i].name;
    if (editable) b.draggable = true;
    strip.appendChild(b);
  }
  if (frames.length > cap) {
    const s = document.createElement("span");
    s.className = "more";
    s.textContent = `+${frames.length - cap}`;
    strip.appendChild(s);
  }
  updatePvMeta();
}
let animDragFrom = -1,
  animDragEnded = -1e9;
function clearAnimDrop() {
  $("strip")
    .querySelectorAll(".drop-before,.drop-after")
    .forEach((c) => c.classList.remove("drop-before", "drop-after"));
}
$("strip").addEventListener("click", (e) => {
  if (performance.now() - animDragEnded < 250) return;
  const c = e.target.closest(".fchip");
  if (!c) return;
  setPlaying(false);
  PV.idx = +c.dataset.i;
  PV.t = 0;
  PV.dir = 1;
  updatePvMeta();
  pvDirty = true;
});
$("strip").addEventListener("dragstart", (e) => {
  const c = e.target.closest(".fchip");
  if (!c || !$("strip").classList.contains("editable")) {
    e.preventDefault();
    return;
  }
  setPlaying(false);
  animDragFrom = +c.dataset.i;
  e.dataTransfer.effectAllowed = "move";
  e.dataTransfer.setData("text/plain", String(animDragFrom));
});
$("strip").addEventListener("dragover", (e) => {
  if (animDragFrom < 0) return;
  const c = e.target.closest(".fchip");
  clearAnimDrop();
  if (!c) return;
  e.preventDefault();
  e.dataTransfer.dropEffect = "move";
  const r = c.getBoundingClientRect();
  c.classList.add(
    e.clientX > r.left + r.width / 2 ? "drop-after" : "drop-before",
  );
});
$("strip").addEventListener("drop", (e) => {
  if (animDragFrom < 0) return;
  e.preventDefault();
  const c = e.target.closest(".fchip");
  const from = animDragFrom;
  animDragFrom = -1;
  animDragEnded = performance.now();
  clearAnimDrop();
  if (!c) return;
  const anim = activeEditableAnim();
  if (!anim) return;
  const ids = animFrameIds(anim);
  if (from >= ids.length) return;
  const r = c.getBoundingClientRect();
  let to = +c.dataset.i + (e.clientX > r.left + r.width / 2 ? 1 : 0);
  to = clamp(to, 0, ids.length);
  if (to === from || to === from + 1) return;
  mutate(() => {
    const [moved] = ids.splice(from, 1);
    const insert = to > from ? to - 1 : to;
    ids.splice(insert, 0, moved);
    anim.frames = ids;
    resetPlayhead(insert);
  }, "anim:reorder");
});
$("strip").addEventListener("dragend", () => {
  animDragFrom = -1;
  animDragEnded = performance.now();
  clearAnimDrop();
});
function addSelToAnim() {
  const anim = activeEditableAnim();
  if (!anim) return;
  setPlaying(false);
  const ids = S.frames.filter((f) => S.sel.has(f.id)).map((f) => f.id);
  if (!ids.length) {
    toast("Выделите кадры в списке или на холсте", "info");
    return;
  }
  const current = animFrameIds(anim),
    wasEmpty = !current.length;
  mutate(() => {
    anim.frames = [...current, ...ids];
    if (wasEmpty) resetPlayhead(0);
  });
  toast(`Добавлено кадров: ${ids.length}`, "ok", {
    label: "Отменить",
    fn: undo,
  });
}
function delAnimFrame() {
  const anim = activeEditableAnim();
  if (!anim) return;
  setPlaying(false);
  const ids = animFrameIds(anim);
  if (!ids.length) return;
  const i = clamp(PV.idx, 0, ids.length - 1);
  mutate(() => {
    ids.splice(i, 1);
    anim.frames = ids;
    resetPlayhead(Math.min(i, ids.length - 1));
  });
  toast("Кадр удалён из анимации", "ok", { label: "Отменить", fn: undo });
}
function moveAnimFrame(d) {
  const anim = activeEditableAnim();
  if (!anim) return;
  setPlaying(false);
  const ids = animFrameIds(anim);
  const i = clamp(PV.idx, 0, ids.length - 1),
    j = i + d;
  if (j < 0 || j >= ids.length) return;
  mutate(() => {
    [ids[i], ids[j]] = [ids[j], ids[i]];
    anim.frames = ids;
    resetPlayhead(j);
  }, "anim:move");
}
$("animAddSel").onclick = addSelToAnim;
$("animDelFrame").onclick = delAnimFrame;
$("animMovePrev").onclick = () => moveAnimFrame(-1);
$("animMoveNext").onclick = () => moveAnimFrame(1);
function rebuildAnimUI() {
  const sel = $("animSel");
  sel.innerHTML = "";
  for (const a of S.anims) {
    const o = document.createElement("option");
    o.value = a.id;
    o.textContent = a.name;
    sel.appendChild(o);
  }
  sel.value = S.activeAnim;
  const anim = S.anims.find((a) => a.id === S.activeAnim) || S.anims[0];
  const nameInp = $("animName");
  if (document.activeElement !== nameInp) {
    nameInp.value = anim.id === "all" ? "" : anim.name;
  }
  nameInp.disabled = anim.id === "all";
  nameInp.placeholder =
    anim.id === "all" ? "Все кадры листа" : "Название анимации";
  $("animDel").disabled = anim.id === "all";
  $("fps").value = anim.fps;
  paintRange($("fps"));
  $("fpsOut").textContent = anim.fps + " fps";
  document
    .querySelectorAll("#modeSeg button")
    .forEach((b) => b.classList.toggle("on", b.dataset.mode === anim.mode));
  const { frames } = getSeq();
  PV.idx = clamp(PV.idx, 0, Math.max(0, frames.length - 1));
  $("pvPlay").disabled = !frames.length;
  $("pvPrev").disabled = !frames.length;
  $("pvNext").disabled = !frames.length;
  $("pvReset").disabled = !frames.length;
  rebuildStrip();
}
$("animSel").addEventListener("change", (e) => {
  S.activeAnim = isNaN(+e.target.value) ? e.target.value : +e.target.value;
  seqCache = null;
  PV.idx = 0;
  PV.t = 0;
  PV.dir = 1;
  rebuildAnimUI();
  pvDirty = true;
});
$("animNew").onclick = () => {
  if (!S.sel.size) {
    toast(
      "Выделите кадры на холсте или в списке — из них соберётся анимация",
      "info",
    );
    return;
  }
  const ordered = S.frames.filter((f) => S.sel.has(f.id)).map((f) => f.id);
  let n = S.anims.length,
    name = "Анимация " + n;
  while (S.anims.some((a) => a.name === name)) name += "′";
  mutate(() => {
    const a = { id: nid(), name, fps: 10, mode: "loop", frames: ordered };
    S.anims.push(a);
    S.activeAnim = a.id;
  });
  PV.idx = 0;
  PV.t = 0;
  setPlaying(true);
  toast(`Анимация «${name}»: ${ordered.length} кадров`, "ok");
};
$("animDel").onclick = () => {
  const anim = S.anims.find((a) => a.id === S.activeAnim);
  if (!anim || anim.id === "all") return;
  mutate(() => {
    S.anims = S.anims.filter((a) => a.id !== anim.id);
    S.activeAnim = "all";
  });
  toast(`Анимация «${anim.name}» удалена`, "ok", {
    label: "Отменить",
    fn: undo,
  });
};
$("animName").addEventListener("change", (e) => {
  const anim = S.anims.find((a) => a.id === S.activeAnim);
  if (!anim || anim.id === "all") return;
  const v = e.target.value.trim();
  if (v && v !== anim.name)
    mutate(() => {
      anim.name = v;
    });
  else e.target.value = anim.name;
});
$("animName").addEventListener(
  "focus",
  (e) => (e.target.dataset.orig = e.target.value),
);
$("animName").addEventListener("keydown", (e) => {
  if (e.key === "Enter") e.target.blur();
  if (e.key === "Escape") {
    e.target.value = e.target.dataset.orig || "";
    e.target.blur();
  }
});
$("fps").addEventListener("input", (e) => {
  const anim = S.anims.find((a) => a.id === S.activeAnim) || S.anims[0];
  anim.fps = +e.target.value;
  $("fpsOut").textContent = anim.fps + " fps";
  paintRange(e.target);
});
$("fps").addEventListener("change", () => {
  commit("fps");
  updateExport();
});
$("pvScale").addEventListener("input", (e) => {
  setAutoFit(false);
  setPreviewScale(e.target.value);
});
$("pvScaleNum").addEventListener("input", (e) => {
  const n = Number(e.target.value);
  if (e.target.value === "" || !Number.isFinite(n)) return;
  if (n < PV_SCALE_MIN || n > PV_SCALE_MAX) return;
  setAutoFit(false);
  PV.scale = Math.round(n * 100) / 100;
  $("pvScale").value = PV.scale;
  paintRange($("pvScale"));
  pvDirty = true;
});
$("pvScaleNum").addEventListener("change", (e) => {
  setAutoFit(false);
  setPreviewScale(e.target.value);
});
$("pvFit").onclick = () => setAutoFit(!PV.autoFit);
document.querySelectorAll("#modeSeg button").forEach(
  (b) =>
    (b.onclick = () => {
      const anim = S.anims.find((a) => a.id === S.activeAnim) || S.anims[0];
      if (anim.mode === b.dataset.mode) return;
      mutate(() => {
        anim.mode = b.dataset.mode;
        PV.dir = 1;
      });
    }),
);
function setBg(bg) {
  PV.bg = bg;
  pvDirty = true;
  document
    .querySelectorAll("#bgSeg button")
    .forEach((b) => b.classList.toggle("on", b.dataset.bg === bg));
  $("colorWell").classList.toggle("on", bg === "color");
}
document
  .querySelectorAll("#bgSeg button")
  .forEach((b) => (b.onclick = () => setBg(b.dataset.bg)));
$("pvColor").addEventListener("input", (e) => {
  PV.color = e.target.value;
  setBg("color");
});
$("onion").addEventListener("change", (e) => {
  PV.onion = e.target.checked;
  pvDirty = true;
});
$("pvPlay").onclick = togglePlay;
$("pvPrev").onclick = () => stepManual(-1);
$("pvNext").onclick = () => stepManual(1);
$("pvReset").onclick = () => {
  PV.idx = 0;
  PV.t = 0;
  PV.dir = 1;
  updatePvMeta();
  pvDirty = true;
};
function drawPreview() {
  const w = pv._w || 0,
    h = pv._h || 0;
  if (!w || !h) return;
  const d = dprOf();
  pctx.setTransform(d, 0, 0, d, 0, 0);
  if (PV.bg === "checker") {
    pctx.fillStyle = pCheck;
    pctx.fillRect(0, 0, w, h);
  } else {
    pctx.fillStyle = PV.bg === "dark" ? "#0b0d18" : PV.color;
    pctx.fillRect(0, 0, w, h);
  }
  const { frames } = getSeq();
  pctx.imageSmoothingEnabled = false;
  if (!frames.length) {
    pctx.fillStyle = "#5b6890";
    pctx.font = "600 12px Consolas,monospace";
    pctx.textAlign = "center";
    pctx.fillText("нет кадров", w / 2, h / 2 + 4);
    pctx.textAlign = "left";
    return;
  }
  const f = frames[clamp(PV.idx, 0, frames.length - 1)];
  applyAutoFit();
  const fit = Math.floor(Math.min((w - 14) / f.w, (h - 14) / f.h)) || 1;
  const scale = PV.autoFit ? PV.scale : Math.min(PV.scale, fit);
  const dw = f.w * scale,
    dh = f.h * scale,
    dx = Math.round((w - dw) / 2),
    dy = Math.round((h - dh) / 2);
  if (PV.onion && frames.length > 1) {
    const pf = frames[(PV.idx - 1 + frames.length) % frames.length];
    pctx.globalAlpha = 0.28;
    pctx.drawImage(
      S.img,
      pf.x,
      pf.y,
      pf.w,
      pf.h,
      Math.round((w - pf.w * scale) / 2),
      Math.round((h - pf.h * scale) / 2),
      pf.w * scale,
      pf.h * scale,
    );
    pctx.globalAlpha = 1;
  }
  try {
    pctx.drawImage(S.img, f.x, f.y, f.w, f.h, dx, dy, dw, dh);
  } catch (_) {}
}
function paintRange(r) {
  const p = ((r.value - r.min) / (r.max - r.min)) * 100;
  r.style.background = `linear-gradient(90deg,var(--cyan) 0%,var(--deep) ${p}%,var(--bg3) ${p}%) center/100% 4px no-repeat`;
}

SM.animations = {
  setPreviewScale,
  setAutoFit,
  applyAutoFit,
  getSeq,
  setPlaying,
  togglePlay,
  advance,
  stepManual,
  updatePvMeta,
  rebuildStrip,
  rebuildAnimUI,
  updateAnimEditUI,
  setBg,
  drawPreview,
  paintRange,
};
