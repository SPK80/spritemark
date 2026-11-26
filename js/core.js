"use strict";

const SM = (window.SM = window.SM || {});

/* ═══════════ утилиты ═══════════ */
const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const esc = (s) =>
  String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
const debounce = (fn, ms) => {
  let t;
  return (...a) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...a), ms);
  };
};
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

function toast(msg, type = "info", action) {
  const box = $("toasts");
  while (box.children.length >= 4) box.firstChild.remove();
  const t = document.createElement("div");
  t.className = "toast " + type;
  const ic = type === "ok" ? "i-check" : type === "err" ? "i-warn" : "i-info";
  t.innerHTML = `<svg class="ic"><use href="#${ic}"/></svg><span>${esc(msg)}</span>`;
  if (action) {
    const b = document.createElement("button");
    b.className = "act";
    b.textContent = action.label;
    b.onclick = () => {
      action.fn();
      kill();
    };
    t.appendChild(b);
  }
  box.appendChild(t);
  const kill = () => {
    if (!t.parentNode) return;
    t.classList.add("out");
    setTimeout(() => t.remove(), 220);
  };
  setTimeout(kill, action ? 5200 : 2800);
}

/* ═══════════ состояние ═══════════ */
const S = {
  img: null,
  imgName: "",
  imgW: 0,
  imgH: 0,
  frames: [],
  anims: [],
  activeAnim: "all",
  sel: new Set(),
  tool: "select",
  zoom: 1,
  panX: 0,
  panY: 0,
  slice: { cw: 16, ch: 16, mx: 0, my: 0, sx: 0, sy: 0 },
  showGrid: false,
  showLabels: true,
  showChecker: true,
  snap: true,
  q: "",
};
const PV = {
  idx: 0,
  t: 0,
  dir: 1,
  playing: true,
  scale: 6,
  autoFit: true,
  bg: "checker",
  color: "#29366f",
  onion: false,
};
let idc = 0;
const nid = () => ++idc;
let hist = [],
  hi = -1,
  lastLabel = "",
  lastTime = 0;
let vpDirty = true,
  pvDirty = true,
  seqCache = null,
  gesture = null,
  space = false,
  hoverId = 0,
  flash = null,
  va = null,
  lastTs = performance.now();
const ptrs = new Map();

const view = $("view"),
  pv = $("pv"),
  stage = $("stage");
const vctx = view.getContext("2d"),
  pctx = pv.getContext("2d");
const dprOf = () => Math.min(window.devicePixelRatio || 1, 2);
const tile = (() => {
  const c = document.createElement("canvas");
  c.width = c.height = 16;
  const g = c.getContext("2d");
  g.fillStyle = "#12152a";
  g.fillRect(0, 0, 16, 16);
  g.fillStyle = "#1a1f3c";
  g.fillRect(0, 0, 8, 8);
  g.fillRect(8, 8, 8, 8);
  return c;
})();
const vCheck = vctx.createPattern(tile, "repeat"),
  pCheck = pctx.createPattern(tile, "repeat");

function sizeCanvas(cv) {
  const r = cv.parentElement.getBoundingClientRect();
  const d = dprOf();
  const w = Math.max(1, Math.round(r.width)),
    h = Math.max(1, Math.round(r.height));
  if (cv.width !== Math.round(w * d) || cv.height !== Math.round(h * d)) {
    cv.width = Math.round(w * d);
    cv.height = Math.round(h * d);
  }
  cv._w = w;
  cv._h = h;
}
new ResizeObserver(() => {
  sizeCanvas(view);
  vpDirty = true;
}).observe(stage);
new ResizeObserver(() => {
  sizeCanvas(pv);
  pvDirty = true;
}).observe(pv.parentElement);

/* ═══════════ история ═══════════ */
const snap = () =>
  JSON.stringify({
    frames: S.frames,
    anims: S.anims,
    activeAnim: S.activeAnim,
  });
function commit(label) {
  const now = performance.now();
  if (label && label === lastLabel && now - lastTime < 900 && hi >= 0) {
    hist[hi] = snap();
  } else {
    hist = hist.slice(0, hi + 1);
    hist.push(snap());
    if (hist.length > 100) hist.shift();
    hi = hist.length - 1;
  }
  lastLabel = label || "";
  lastTime = now;
  updateUndoBtns();
}
function resetHistory() {
  hist = [snap()];
  hi = 0;
  lastLabel = "";
  updateUndoBtns();
}
function restore(s) {
  const d = JSON.parse(s);
  S.frames = d.frames;
  S.anims = d.anims;
  S.activeAnim = d.activeAnim;
  S.sel = new Set([...S.sel].filter((id) => S.frames.some((f) => f.id === id)));
  if (SM.core.onChange) SM.core.onChange();
}
function undo() {
  if (hi > 0) {
    hi--;
    restore(hist[hi]);
    updateUndoBtns();
  }
}
function redo() {
  if (hi < hist.length - 1) {
    hi++;
    restore(hist[hi]);
    updateUndoBtns();
  }
}
function updateUndoBtns() {
  $("btnUndo").disabled = hi <= 0;
  $("btnRedo").disabled = hi >= hist.length - 1;
}
function mutate(fn, label) {
  fn();
  commit(label);
  if (SM.core.onChange) SM.core.onChange();
}

SM.core = {
  onChange: null,
  state: S,
  preview: PV,
  nid,
  snap,
  commit,
  resetHistory,
  restore,
  undo,
  redo,
  updateUndoBtns,
  mutate,
  util: { $, clamp, esc, debounce, reduced, toast },
  canvas: {
    view,
    pv,
    stage,
    vctx,
    pctx,
    dprOf,
    tile,
    vCheck,
    pCheck,
    sizeCanvas,
  },
};
