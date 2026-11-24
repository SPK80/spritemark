"use strict";

/* ═══════════ вид: трансформации ═══════════ */
const toImg = (p) => ({
  x: (p.x - S.panX) / S.zoom,
  y: (p.y - S.panY) / S.zoom,
});
const imgRect = () => ({
  x: S.panX,
  y: S.panY,
  w: S.imgW * S.zoom,
  h: S.imgH * S.zoom,
});
const fRect = (f) => ({
  x: f.x * S.zoom + S.panX,
  y: f.y * S.zoom + S.panY,
  w: f.w * S.zoom,
  h: f.h * S.zoom,
});
function zoomUI() {
  $("zoomPct").textContent = Math.round(S.zoom * 100) + "%";
}
function animateView(to, dur = 260) {
  if (reduced) dur = 0;
  if (dur <= 0) {
    S.zoom = to.z;
    S.panX = to.px;
    S.panY = to.py;
    va = null;
    vpDirty = true;
    zoomUI();
    return;
  }
  va = {
    t0: performance.now(),
    dur,
    from: { z: S.zoom, px: S.panX, py: S.panY },
    to,
  };
}
function fitView(anim = true) {
  const vw = view._w || stage.clientWidth,
    vh = view._h || stage.clientHeight;
  const z = clamp(Math.min((vw - 70) / S.imgW, (vh - 110) / S.imgH), 0.05, 16);
  const to = { z, px: (vw - S.imgW * z) / 2, py: (vh - S.imgH * z) / 2 + 14 };
  anim
    ? animateView(to)
    : (Object.assign(S, { zoom: to.z, panX: to.px, panY: to.py }),
      (vpDirty = true),
      zoomUI());
}
function zoomAt(factor, cx, cy) {
  va = null;
  const nz = clamp(S.zoom * factor, 0.05, 40);
  const ix = (cx - S.panX) / S.zoom,
    iy = (cy - S.panY) / S.zoom;
  S.panX = cx - ix * nz;
  S.panY = cy - iy * nz;
  S.zoom = nz;
  vpDirty = true;
  zoomUI();
}
function zoom100() {
  const cx = (view._w || 1) / 2,
    cy = (view._h || 1) / 2;
  const ix = (cx - S.panX) / S.zoom,
    iy = (cy - S.panY) / S.zoom;
  animateView({ z: 1, px: cx - ix, py: cy - iy });
}
function centerOnFrame(f) {
  const r = fRect(f),
    vw = view._w,
    vh = view._h;
  if (r.x >= 0 && r.y >= 0 && r.x + r.w <= vw && r.y + r.h <= vh) return;
  let z = S.zoom;
  if (f.w * z > vw - 120 || f.h * z > vh - 160)
    z = clamp(Math.min((vw - 120) / f.w, (vh - 160) / f.h), 0.05, 40);
  animateView(
    { z, px: vw / 2 - (f.x + f.w / 2) * z, py: vh / 2 - (f.y + f.h / 2) * z },
    220,
  );
}

/* ═══════════ привязка ═══════════ */
function snapPos(v, axis) {
  if (!S.snap) return Math.round(v);
  const m = axis === "x" ? S.slice.mx : S.slice.my,
    sz = axis === "x" ? S.slice.cw : S.slice.ch,
    sp = axis === "x" ? S.slice.sx : S.slice.sy;
  const step = sz + sp;
  if (step < 1) return Math.round(v);
  return Math.round(m + Math.round((v - m) / step) * step);
}
function snapEdge(v, axis) {
  if (!S.snap) return Math.round(v);
  const m = axis === "x" ? S.slice.mx : S.slice.my,
    sz = axis === "x" ? S.slice.cw : S.slice.ch,
    sp = axis === "x" ? S.slice.sx : S.slice.sy;
  const step = sz + sp;
  if (step < 1) return Math.round(v);
  const k = Math.round((v - m) / step);
  const cands = [
    m + k * step,
    m + k * step + sz,
    m + (k - 1) * step + sz,
    m + (k + 1) * step,
  ];
  let best = cands[0];
  for (const c of cands) if (Math.abs(c - v) < Math.abs(best - v)) best = c;
  return Math.round(best);
}

/* ═══════════ отрисовка холста ═══════════ */
const HANDLES = ["nw", "n", "ne", "e", "se", "s", "sw", "w"];
const HCUR = {
  nw: "nwse-resize",
  se: "nwse-resize",
  ne: "nesw-resize",
  sw: "nesw-resize",
  n: "ns-resize",
  s: "ns-resize",
  e: "ew-resize",
  w: "ew-resize",
};
function handlePts(r) {
  const mx = r.x + r.w / 2,
    my = r.y + r.h / 2,
    x2 = r.x + r.w,
    y2 = r.y + r.h;
  return {
    nw: [r.x, r.y],
    n: [mx, r.y],
    ne: [x2, r.y],
    e: [x2, my],
    se: [x2, y2],
    s: [mx, y2],
    sw: [r.x, y2],
    w: [r.x, my],
  };
}
function drawView() {
  const w = view._w || 0,
    h = view._h || 0;
  if (!w || !h) return;
  const d = dprOf();
  vctx.setTransform(d, 0, 0, d, 0, 0);
  vctx.clearRect(0, 0, w, h);
  if (!S.img) return;
  const r = imgRect();
  vctx.fillStyle = S.showChecker ? vCheck : "#12152a";
  vctx.fillRect(r.x, r.y, r.w, r.h);
  vctx.imageSmoothingEnabled = S.zoom < 1;
  vctx.drawImage(S.img, r.x, r.y, r.w, r.h);
  vctx.imageSmoothingEnabled = false;
  vctx.strokeStyle = "rgba(148,176,194,.35)";
  vctx.lineWidth = 1;
  vctx.strokeRect(r.x - 0.5, r.y - 0.5, r.w + 1, r.h + 1);
  const { cw, ch, mx, my, sx, sy } = S.slice;
  const cols = Math.floor((S.imgW - mx + sx) / (cw + sx)),
    rows = Math.floor((S.imgH - my + sy) / (ch + sy));
  if (S.showGrid && cols > 0 && rows > 0 && cols * rows <= 2000) {
    vctx.strokeStyle = "rgba(167,240,112,.55)";
    vctx.lineWidth = 1;
    vctx.setLineDash([4, 3]);
    for (let ry = 0; ry < rows; ry++)
      for (let cx = 0; cx < cols; cx++) {
        const gr = fRect({
          x: mx + cx * (cw + sx),
          y: my + ry * (ch + sy),
          w: cw,
          h: ch,
        });
        vctx.strokeRect(gr.x + 0.5, gr.y + 0.5, gr.w - 1, gr.h - 1);
      }
    vctx.setLineDash([]);
  }
  const im = new Map(S.frames.map((f, i) => [f.id, i]));
  const pass = (f) => {
    const sr = fRect(f),
      sel = S.sel.has(f.id),
      hov = hoverId === f.id && !sel;
    vctx.fillStyle = sel
      ? "rgba(255,205,117,.14)"
      : hov
        ? "rgba(115,239,247,.13)"
        : "rgba(115,239,247,.06)";
    vctx.fillRect(sr.x, sr.y, sr.w, sr.h);
    vctx.strokeStyle = sel
      ? "#ffcd75"
      : hov
        ? "#a9f7fc"
        : "rgba(115,239,247,.85)";
    vctx.lineWidth = sel ? 2 : 1;
    vctx.strokeRect(sr.x + 0.5, sr.y + 0.5, sr.w - 1, sr.h - 1);
    if (S.showLabels && sr.w > 26 && sr.h > 18) {
      const txt = String(im.get(f.id));
      vctx.font = "700 10px Consolas,monospace";
      const tw = vctx.measureText(txt).width;
      vctx.fillStyle = "rgba(7,9,18,.82)";
      vctx.fillRect(sr.x + 2, sr.y + 2, tw + 8, 14);
      vctx.fillStyle = sel ? "#ffcd75" : "#73eff7";
      vctx.fillText(txt, sr.x + 6, sr.y + 13);
    }
  };
  for (const f of S.frames) if (!S.sel.has(f.id)) pass(f);
  for (const f of S.frames) if (S.sel.has(f.id)) pass(f);
  if (S.sel.size === 1) {
    const f = S.frames.find((f) => S.sel.has(f.id));
    if (f) {
      const pts = handlePts(fRect(f));
      for (const k of HANDLES) {
        const [hx, hy] = pts[k];
        vctx.fillStyle = "#f4f4f4";
        vctx.fillRect(hx - 3.5, hy - 3.5, 7, 7);
        vctx.strokeStyle = "#1a1c2c";
        vctx.lineWidth = 1;
        vctx.strokeRect(hx - 3.5, hy - 3.5, 7, 7);
      }
    }
  }
  let draft = null,
    ddims = null;
  if (gesture && gesture.type === "draw" && gesture.bx !== undefined) {
    draft = normRect(gesture.ax, gesture.ay, gesture.bx, gesture.by);
    ddims = true;
  } else if (
    gesture &&
    gesture.type === "marquee" &&
    gesture.bx !== undefined
  ) {
    draft = normRect(gesture.ax, gesture.ay, gesture.bx, gesture.by);
  }
  if (draft) {
    const dr = fRect(draft);
    vctx.strokeStyle = "#ffcd75";
    vctx.lineWidth = 1.5;
    vctx.setLineDash([5, 4]);
    vctx.strokeRect(dr.x, dr.y, dr.w, dr.h);
    vctx.setLineDash([]);
    vctx.fillStyle = "rgba(255,205,117,.08)";
    vctx.fillRect(dr.x, dr.y, dr.w, dr.h);
    if (ddims) {
      const txt = `${draft.w}×${draft.h}`;
      vctx.font = "700 11px Consolas,monospace";
      const tw = vctx.measureText(txt).width;
      vctx.fillStyle = "#ffcd75";
      vctx.fillRect(dr.x + dr.w + 6, dr.y + dr.h + 6, tw + 10, 17);
      vctx.fillStyle = "#241304";
      vctx.fillText(txt, dr.x + dr.w + 11, dr.y + dr.h + 19);
    }
  }
  if (flash) {
    const t = (performance.now() - flash.t0) / 350;
    if (t >= 1) flash = null;
    else {
      const f = S.frames.find((f) => f.id === flash.id);
      if (f) {
        const sr = fRect(f),
          e = 5 * t;
        vctx.strokeStyle = `rgba(255,205,117,${1 - t})`;
        vctx.lineWidth = 2 + 2 * t;
        vctx.strokeRect(sr.x - e, sr.y - e, sr.w + 2 * e, sr.h + 2 * e);
        vpDirty = true;
      } else flash = null;
    }
  }
}
function normRect(ax, ay, bx, by) {
  const x = Math.min(ax, bx),
    y = Math.min(ay, by);
  return { x, y, w: Math.abs(bx - ax), h: Math.abs(by - ay) };
}

SM.render = {
  toImg,
  imgRect,
  fRect,
  zoomUI,
  animateView,
  fitView,
  zoomAt,
  zoom100,
  centerOnFrame,
  snapPos,
  snapEdge,
  handlePts,
  drawView,
  normRect,
};
