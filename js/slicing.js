"use strict";

/* ═══════════ нарезка / авто-поиск ═══════════ */
const SLICE_IDS = ["cw", "ch", "mx", "my", "sx", "sy"];
function setSliceInputs() {
  for (const k of SLICE_IDS) $(k).value = S.slice[k];
  updateSliceInfo();
}
function sliceRects() {
  const { cw, ch, mx, my, sx, sy } = S.slice;
  if (cw < 1 || ch < 1) return [];
  const cols = Math.floor((S.imgW - mx + sx) / (cw + sx)),
    rows = Math.floor((S.imgH - my + sy) / (ch + sy));
  if (cols < 1 || rows < 1) return [];
  if (cols * rows > 2000) return null;
  const out = [];
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++)
      out.push({ x: mx + c * (cw + sx), y: my + r * (ch + sy), w: cw, h: ch });
  return out;
}
function updateSliceInfo() {
  const el = $("sliceInfo"),
    { cw, ch, mx, my, sx, sy } = S.slice;
  const cols = Math.floor((S.imgW - mx + sx) / (cw + sx)),
    rows = Math.floor((S.imgH - my + sy) / (ch + sy));
  if (cols < 1 || rows < 1) {
    el.textContent = "Сетка не помещается в лист";
    el.classList.add("bad");
    return;
  }
  if (cols * rows > 2000) {
    el.textContent = `${cols} × ${rows} — слишком много (>2000), увеличьте клетку`;
    el.classList.add("bad");
    return;
  }
  el.classList.remove("bad");
  el.textContent = `${cols} × ${rows} = ${cols * rows} клеток`;
}
const fkey = (r) => `${r.x},${r.y},${r.w},${r.h}`;
function doSlice(add) {
  const rects = sliceRects();
  if (rects === null) {
    toast("Слишком много кадров (>2000) — увеличьте клетку", "err");
    return;
  }
  if (!rects.length) {
    toast("Сетка не помещается в лист", "err");
    return;
  }
  if (add) {
    const have = new Set(S.frames.map(fkey));
    const fresh = rects.filter((r) => !have.has(fkey(r)));
    if (!fresh.length) {
      toast("Все клетки уже размечены", "info");
      return;
    }
    mutate(() => {
      for (const r of fresh)
        S.frames.push({ id: nid(), name: "frame_" + S.frames.length, ...r });
    });
    toast(
      `Добавлено ${fresh.length} кадров (${rects.length - fresh.length} пропущено)`,
      "ok",
    );
  } else {
    const old = new Map(S.frames.map((f) => [fkey(f), f.name]));
    mutate(() => {
      S.frames = rects.map((r, i) => ({
        id: nid(),
        name: old.get(fkey(r)) || "frame_" + i,
        ...r,
      }));
      S.sel.clear();
    });
    toast(`Нарезано ${rects.length} кадров`, "ok");
  }
}
function autoDetect() {
  const w = S.imgW,
    h = S.imgH;
  if (w * h > 2048 * 2048) {
    toast("Авто-поиск: лист больше 2048×2048 — используйте сетку", "err");
    return;
  }
  const btn = $("btnAuto");
  btn.disabled = true;
  setTimeout(() => {
    try {
      const tc = document.createElement("canvas");
      tc.width = w;
      tc.height = h;
      const tg = tc.getContext("2d", { willReadFrequently: true });
      tg.drawImage(S.img, 0, 0);
      const d = tg.getImageData(0, 0, w, h).data;
      const seen = new Uint8Array(w * h),
        st = new Int32Array(w * h),
        boxes = [];
      for (let i = 0; i < w * h; i++) {
        if (seen[i] || d[i * 4 + 3] < 12) continue;
        let sp = 0;
        st[sp++] = i;
        seen[i] = 1;
        let x0 = w,
          x1 = 0,
          y0 = h,
          y1 = 0,
          count = 0;
        while (sp > 0) {
          const p = st[--sp],
            x = p % w,
            y = (p - x) / w;
          count++;
          if (x < x0) x0 = x;
          if (x > x1) x1 = x;
          if (y < y0) y0 = y;
          if (y > y1) y1 = y;
          if (x > 0) {
            const q = p - 1;
            if (!seen[q] && d[q * 4 + 3] >= 12) {
              seen[q] = 1;
              st[sp++] = q;
            }
          }
          if (x < w - 1) {
            const q = p + 1;
            if (!seen[q] && d[q * 4 + 3] >= 12) {
              seen[q] = 1;
              st[sp++] = q;
            }
          }
          if (y > 0) {
            const q = p - w;
            if (!seen[q] && d[q * 4 + 3] >= 12) {
              seen[q] = 1;
              st[sp++] = q;
            }
          }
          if (y < h - 1) {
            const q = p + w;
            if (!seen[q] && d[q * 4 + 3] >= 12) {
              seen[q] = 1;
              st[sp++] = q;
            }
          }
        }
        const bw = x1 - x0 + 1,
          bh = y1 - y0 + 1;
        if (bw >= 2 && bh >= 2 && count >= 6)
          boxes.push({ x: x0, y: y0, w: bw, h: bh });
      }
      if (!boxes.length) {
        toast("Спрайты не найдены — нужен прозрачный фон", "err");
        return;
      }
      if (boxes.length === 1 && boxes[0].w * boxes[0].h > w * h * 0.85) {
        toast(
          "Фон непрозрачный: авто-поиск не сработал, используйте сетку",
          "err",
        );
        return;
      }
      boxes.sort((a, b) => a.y - b.y || a.x - b.x);
      mutate(() => {
        S.frames = boxes.map((r, i) => ({
          id: nid(),
          name: "sprite_" + i,
          ...r,
        }));
        S.sel.clear();
      });
      toast(`Найдено ${boxes.length} спрайтов`, "ok");
    } catch (err) {
      toast("Авто-поиск не удался: " + err.message, "err");
    } finally {
      btn.disabled = false;
    }
  }, 30);
}

SM.slicing = {
  setSliceInputs,
  sliceRects,
  updateSliceInfo,
  fkey,
  doSlice,
  autoDetect,
};
