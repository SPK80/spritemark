"use strict";

/* ═══════════ синхронизация ═══════════ */
function syncAll() {
  seqCache = null;
  $("fileName").textContent = S.imgName;
  $("fileName").title = S.imgName;
  $("fileDims").textContent = `${S.imgW}×${S.imgH}`;
  $("fileFrames").textContent = S.frames.length + " кадр.";
  rebuildList();
  rebuildInspector();
  updateBulk();
  updateStSel();
  rebuildAnimUI();
  updateSliceInfo();
  updateExportD();
  updateUndoBtns();
  vpDirty = true;
  pvDirty = true;
}
SM.core.onChange = syncAll;

/* ═══════════ главный цикл ═══════════ */
function tick(ts) {
  const dt = Math.min((ts - lastTs) / 1000 || 0, 0.1);
  lastTs = ts;
  if (va) {
    let t = (ts - va.t0) / va.dur;
    if (t >= 1) {
      S.zoom = va.to.z;
      S.panX = va.to.px;
      S.panY = va.to.py;
      va = null;
    } else {
      const e = 1 - Math.pow(1 - t, 3);
      S.zoom = va.from.z + (va.to.z - va.from.z) * e;
      S.panX = va.from.px + (va.to.px - va.from.px) * e;
      S.panY = va.from.py + (va.to.py - va.from.py) * e;
    }
    vpDirty = true;
    zoomUI();
  }
  if (PV.playing) {
    const { anim, frames } = getSeq();
    if (frames.length) {
      PV.t += dt;
      const spf = 1 / Math.max(1, anim.fps);
      let guard = 0;
      while (PV.t >= spf && guard++ < 8 && PV.playing) {
        PV.t -= spf;
        advance(1, anim, frames.length);
      }
      pvDirty = true;
    }
  }
  if (vpDirty) {
    vpDirty = false;
    drawView();
  }
  if (pvDirty) {
    pvDirty = false;
    drawPreview();
  }
  requestAnimationFrame(tick);
}

/* ═══════════ старт ═══════════ */
sizeCanvas(view);
sizeCanvas(pv);
paintRange($("fps"));
paintRange($("pvScale"));
setTool("select");
setBg("checker");
const demo = makeDemo();
loadImage(demo.canvas, demo.name, demo);
toast(
  "Демо-лист: 32 кадра · 6 анимаций. Откройте свой PNG или перетащите файл сюда.",
  "info",
);
requestAnimationFrame(tick);

SM.app = { syncAll, tick };
