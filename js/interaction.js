"use strict";

/* ═══════════ указатель ═══════════ */
const evPos = (e) => {
  const r = view.getBoundingClientRect();
  return { x: e.clientX - r.left, y: e.clientY - r.top };
};
function hitFrame(ip) {
  for (let i = S.frames.length - 1; i >= 0; i--) {
    const f = S.frames[i];
    if (ip.x >= f.x && ip.x < f.x + f.w && ip.y >= f.y && ip.y < f.y + f.h)
      return f;
  }
  return null;
}
function hitHandle(p) {
  if (S.sel.size !== 1) return null;
  const f = S.frames.find((f) => S.sel.has(f.id));
  if (!f) return null;
  const pts = handlePts(fRect(f));
  for (const k of HANDLES) {
    const [hx, hy] = pts[k];
    if (Math.abs(p.x - hx) <= 6 && Math.abs(p.y - hy) <= 6) return k;
  }
  return null;
}
function setCursor(p) {
  let c = "default";
  if (space || S.tool === "hand")
    c = gesture && gesture.type === "pan" ? "grabbing" : "grab";
  else if (S.tool === "draw") c = "crosshair";
  else if (p) {
    const h = hitHandle(p);
    if (h) c = HCUR[h];
    else if (gesture && gesture.type === "move") c = "move";
    else if (hitFrame(toImg(p))) c = "move";
  }
  view.style.cursor = c;
}
function startPinch() {
  const [a, b] = [...ptrs.values()];
  gesture = {
    type: "pinch",
    d0: Math.hypot(a.x - b.x, a.y - b.y) || 1,
    z0: S.zoom,
    mid0: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
  };
  const ip = toImg(gesture.mid0);
  gesture.ix = ip.x;
  gesture.iy = ip.y;
}
view.addEventListener("pointerdown", (e) => {
  try {
    view.setPointerCapture(e.pointerId);
  } catch (_) {}
  const p = evPos(e);
  ptrs.set(e.pointerId, p);
  va = null;
  if (ptrs.size === 2) {
    if (gesture && gesture.type === "move")
      for (const [id, o] of gesture.orig) {
        const f = S.frames.find((f) => f.id === id);
        if (f) {
          f.x = o.x;
          f.y = o.y;
        }
      }
    startPinch();
    vpDirty = true;
    return;
  }
  if (e.button === 1 || e.button === 2 || S.tool === "hand" || space) {
    gesture = { type: "pan", sx: p.x, sy: p.y, px: S.panX, py: S.panY };
    setCursor(p);
    return;
  }
  if (e.button !== 0) return;
  const ip = toImg(p);
  if (S.tool === "draw") {
    const ax = clamp(snapEdge(ip.x, "x"), 0, S.imgW),
      ay = clamp(snapEdge(ip.y, "y"), 0, S.imgH);
    gesture = { type: "draw", ax, ay };
    vpDirty = true;
    return;
  }
  const h = hitHandle(p);
  if (h) {
    const f = S.frames.find((f) => S.sel.has(f.id));
    gesture = { type: "resize", h, orig: { ...f }, id: f.id, moved: false };
    return;
  }
  const f = hitFrame(ip);
  if (f) {
    let toggleOff = 0,
      soloOnUp = 0;
    if (e.shiftKey) {
      if (S.sel.has(f.id)) toggleOff = f.id;
      else S.sel.add(f.id);
    } else if (!S.sel.has(f.id)) {
      S.sel = new Set([f.id]);
    } else soloOnUp = f.id;
    selUI();
    const orig = new Map();
    for (const id of S.sel) {
      const fr = S.frames.find((x) => x.id === id);
      if (fr) orig.set(id, { x: fr.x, y: fr.y });
    }
    gesture = {
      type: "move",
      start: ip,
      orig,
      moved: false,
      toggleOff,
      soloOnUp,
      primary: f.id,
    };
  } else {
    gesture = {
      type: "marquee",
      ax: ip.x,
      ay: ip.y,
      add: e.shiftKey,
      base: new Set(S.sel),
    };
    if (!e.shiftKey) {
      S.sel.clear();
      selUI();
    }
  }
  vpDirty = true;
});
view.addEventListener("pointermove", (e) => {
  const p = evPos(e);
  if (ptrs.has(e.pointerId)) ptrs.set(e.pointerId, p);
  const ip = toImg(p);
  $("stCoords").textContent =
    ip.x >= 0 && ip.y >= 0 && ip.x < S.imgW && ip.y < S.imgH
      ? `x ${Math.floor(ip.x)} · y ${Math.floor(ip.y)}`
      : "x — · y —";
  if (!gesture) {
    const f = S.tool === "select" ? hitFrame(ip) : null;
    const nh = f ? f.id : 0;
    if (nh !== hoverId) {
      hoverId = nh;
      vpDirty = true;
    }
    setCursor(p);
    return;
  }
  switch (gesture.type) {
    case "pan":
      S.panX = gesture.px + (p.x - gesture.sx);
      S.panY = gesture.py + (p.y - gesture.sy);
      vpDirty = true;
      break;
    case "pinch": {
      if (ptrs.size < 2) break;
      const [a, b] = [...ptrs.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y) || 1,
        mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const nz = clamp((gesture.z0 * d) / gesture.d0, 0.05, 40);
      S.zoom = nz;
      S.panX = mid.x - gesture.ix * nz;
      S.panY = mid.y - gesture.iy * nz;
      vpDirty = true;
      zoomUI();
      break;
    }
    case "draw": {
      gesture.bx = clamp(snapEdge(ip.x, "x"), 0, S.imgW);
      gesture.by = clamp(snapEdge(ip.y, "y"), 0, S.imgH);
      vpDirty = true;
      break;
    }
    case "marquee": {
      gesture.bx = ip.x;
      gesture.by = ip.y;
      const r = normRect(gesture.ax, gesture.ay, gesture.bx, gesture.by);
      const ns = new Set(gesture.add ? gesture.base : []);
      for (const f of S.frames)
        if (
          r.x < f.x + f.w &&
          r.x + r.w > f.x &&
          r.y < f.y + f.h &&
          r.y + r.h > f.y
        )
          ns.add(f.id);
      S.sel = ns;
      updateRowSel();
      updateBulk();
      updateStSel();
      if (SM.animations && SM.animations.updateAnimEditUI)
        SM.animations.updateAnimEditUI();
      vpDirty = true;
      break;
    }
    case "move": {
      let dx = ip.x - gesture.start.x,
        dy = ip.y - gesture.start.y;
      const po = gesture.orig.get(gesture.primary);
      if (po) {
        if (S.snap) {
          dx = snapPos(po.x + dx, "x") - po.x;
          dy = snapPos(po.y + dy, "y") - po.y;
        } else {
          dx = Math.round(dx);
          dy = Math.round(dy);
        }
      }
      let lo = -Infinity,
        hiX = Infinity,
        loY = -Infinity,
        hiY = Infinity;
      for (const [id, o] of gesture.orig) {
        const f = S.frames.find((f) => f.id === id);
        if (!f) continue;
        lo = Math.max(lo, -o.x);
        hiX = Math.min(hiX, S.imgW - o.x - f.w);
        loY = Math.max(loY, -o.y);
        hiY = Math.min(hiY, S.imgH - o.y - f.h);
      }
      dx = clamp(dx, lo, hiX);
      dy = clamp(dy, loY, hiY);
      if (dx || dy) gesture.moved = true;
      for (const [id, o] of gesture.orig) {
        const f = S.frames.find((f) => f.id === id);
        if (f) {
          f.x = o.x + dx;
          f.y = o.y + dy;
        }
      }
      updateInspectorLive();
      updateStSel();
      vpDirty = true;
      break;
    }
    case "resize": {
      const f = S.frames.find((f) => f.id === gesture.id);
      if (!f) break;
      const o = gesture.orig,
        hh = gesture.h;
      let l = o.x,
        t = o.y,
        r = o.x + o.w,
        b = o.y + o.h;
      if (hh.includes("w")) l = clamp(snapEdge(ip.x, "x"), 0, S.imgW);
      if (hh.includes("e")) r = clamp(snapEdge(ip.x, "x"), 0, S.imgW);
      if (hh.includes("n")) t = clamp(snapEdge(ip.y, "y"), 0, S.imgH);
      if (hh.includes("s")) b = clamp(snapEdge(ip.y, "y"), 0, S.imgH);
      let x = Math.min(l, r),
        y = Math.min(t, b),
        w = Math.abs(r - l),
        h = Math.abs(b - t);
      if (w < 1) {
        w = 1;
        if (x >= S.imgW) x = S.imgW - 1;
      }
      if (h < 1) {
        h = 1;
        if (y >= S.imgH) y = S.imgH - 1;
      }
      f.x = x;
      f.y = y;
      f.w = w;
      f.h = h;
      gesture.moved = true;
      updateInspectorLive();
      updateStSel();
      vpDirty = true;
      break;
    }
  }
});
function endPointer(e) {
  ptrs.delete(e.pointerId);
  if (!gesture) return;
  if (gesture.type === "pinch") {
    if (ptrs.size === 1) {
      const p = [...ptrs.values()][0];
      gesture = { type: "pan", sx: p.x, sy: p.y, px: S.panX, py: S.panY };
    } else gesture = null;
    return;
  }
  const g = gesture;
  gesture = null;
  switch (g.type) {
    case "draw": {
      if (g.bx !== undefined) {
        const r = normRect(g.ax, g.ay, g.bx, g.by);
        if (r.w >= 2 && r.h >= 2) {
          const nf = {
            id: nid(),
            name: "frame_" + S.frames.length,
            x: r.x,
            y: r.y,
            w: r.w,
            h: r.h,
          };
          mutate(() => {
            S.frames.push(nf);
            S.sel = new Set([nf.id]);
          });
          flash = { id: nf.id, t0: performance.now() };
        }
      }
      vpDirty = true;
      break;
    }
    case "marquee":
      selUI();
      vpDirty = true;
      break;
    case "move": {
      if (g.moved) {
        commit("move");
        syncAll();
      } else {
        if (g.toggleOff) {
          S.sel.delete(g.toggleOff);
          selUI();
        } else if (g.soloOnUp) {
          S.sel = new Set([g.soloOnUp]);
          selUI();
        }
      }
      vpDirty = true;
      break;
    }
    case "resize":
      if (g.moved) {
        commit("resize");
        syncAll();
      }
      vpDirty = true;
      break;
  }
  setCursor(evPos(e));
}
view.addEventListener("pointerup", endPointer);
view.addEventListener("pointercancel", (e) => {
  ptrs.delete(e.pointerId);
  cancelGesture(false);
});
view.addEventListener("pointerleave", () => {
  if (!gesture) {
    hoverId = 0;
    vpDirty = true;
    $("stCoords").textContent = "x — · y —";
  }
});
view.addEventListener(
  "wheel",
  (e) => {
    e.preventDefault();
    va = null;
    const p = evPos(e);
    zoomAt(Math.exp(-e.deltaY * 0.0012), p.x, p.y);
  },
  { passive: false },
);
view.addEventListener("contextmenu", (e) => e.preventDefault());
view.addEventListener("dblclick", (e) => {
  const f = hitFrame(toImg(evPos(e)));
  if (!f) return;
  S.sel = new Set([f.id]);
  selUI();
  const row = document.querySelector(`.frow[data-id="${f.id}"]`);
  if (row) {
    row.scrollIntoView({ block: "nearest" });
    const inp = row.querySelector(".fname");
    inp.focus();
    inp.select();
  }
});
function cancelGesture(keepChanges) {
  if (!gesture) return;
  const g = gesture;
  gesture = null;
  if (!keepChanges) {
    if (g.type === "move")
      for (const [id, o] of g.orig) {
        const f = S.frames.find((f) => f.id === id);
        if (f) {
          f.x = o.x;
          f.y = o.y;
        }
      }
    if (g.type === "resize") {
      const f = S.frames.find((f) => f.id === g.id);
      if (f) Object.assign(f, g.orig);
    }
    if (g.type === "marquee") {
      S.sel = new Set(g.base);
      selUI();
    }
  }
  vpDirty = true;
}

/* ═══════════ клавиатура ═══════════ */
const HINTS = {
  select:
    "ЛКМ — выбор · тяга по пустому — рамка · Shift — добавить · Space — панорама",
  draw: "Растяните прямоугольник нового кадра · Esc — отмена",
  hand: "Перетаскивайте вид · колесо — масштаб",
};
function setTool(t) {
  S.tool = t;
  cancelGesture(false);
  document
    .querySelectorAll("[data-tool]")
    .forEach((b) => b.classList.toggle("on", b.dataset.tool === t));
  $("stHint").textContent = HINTS[t];
  setCursor(null);
}
window.addEventListener("keydown", (e) => {
  if (!$("modal").hidden) {
    if (e.key === "Escape") closeModal();
    return;
  }
  const inField = e.target.closest("input,select,textarea");
  if (inField) {
    if (e.key === "Escape") inField.blur();
    if (
      e.key === "Enter" &&
      inField.matches("input[type=text],input:not([type])")
    )
      inField.blur();
    return;
  }
  if (e.code === "Space") {
    e.preventDefault();
    if (!space) {
      space = true;
      setCursor(null);
    }
    return;
  }
  if (e.ctrlKey || e.metaKey) {
    if (e.code === "KeyZ") {
      e.preventDefault();
      e.shiftKey ? redo() : undo();
      return;
    }
    if (e.code === "KeyY") {
      e.preventDefault();
      redo();
      return;
    }
    if (e.code === "KeyD") {
      e.preventDefault();
      duplicateSel();
      return;
    }
    if (e.code === "KeyA") {
      e.preventDefault();
      selectAll();
      return;
    }
    return;
  }
  switch (e.code) {
    case "KeyV":
      setTool("select");
      break;
    case "KeyB":
      setTool("draw");
      break;
    case "KeyH":
      setTool("hand");
      break;
    case "KeyP":
      togglePlay();
      break;
    case "Delete":
    case "Backspace":
      e.preventDefault();
      deleteSel();
      break;
    case "Escape":
      cancelGesture(false);
      S.sel.clear();
      selUI();
      vpDirty = true;
      break;
    case "Equal":
    case "NumpadAdd":
      zoomAt(1.25, (view._w || 1) / 2, (view._h || 1) / 2);
      break;
    case "Minus":
    case "NumpadSubtract":
      zoomAt(0.8, (view._w || 1) / 2, (view._h || 1) / 2);
      break;
    case "Digit0":
      fitView();
      break;
    case "Digit1":
      zoom100();
      break;
    case "ArrowLeft":
    case "ArrowRight":
    case "ArrowUp":
    case "ArrowDown": {
      if (!S.sel.size) break;
      e.preventDefault();
      const st = e.shiftKey ? 10 : 1;
      const dx =
        e.code === "ArrowLeft" ? -st : e.code === "ArrowRight" ? st : 0;
      const dy = e.code === "ArrowUp" ? -st : e.code === "ArrowDown" ? st : 0;
      mutate(() => {
        for (const id of S.sel) {
          const f = S.frames.find((f) => f.id === id);
          if (f) {
            f.x = clamp(f.x + dx, 0, S.imgW - f.w);
            f.y = clamp(f.y + dy, 0, S.imgH - f.h);
          }
        }
      }, "nudge");
      break;
    }
    default:
      if (e.key === "?") openModal();
  }
});
window.addEventListener("keyup", (e) => {
  if (e.code === "Space") {
    space = false;
    setCursor(null);
  }
});
window.addEventListener("blur", () => {
  space = false;
  ptrs.clear();
  if (
    gesture &&
    (gesture.type === "move" || gesture.type === "resize") &&
    gesture.moved
  ) {
    commit("edit");
    syncAll();
  }
  gesture = null;
  setCursor(null);
});

/* ═══════════ панель инструментов / шапка ═══════════ */
document
  .querySelectorAll("[data-tool]")
  .forEach((b) => (b.onclick = () => setTool(b.dataset.tool)));
$("zoomIn").onclick = () =>
  zoomAt(1.25, (view._w || 1) / 2, (view._h || 1) / 2);
$("zoomOut").onclick = () =>
  zoomAt(0.8, (view._w || 1) / 2, (view._h || 1) / 2);
$("zoomFit").onclick = () => fitView();
$("zoomPct").onclick = zoom100;
function bindToggle(id, key) {
  $(id).onclick = () => {
    S[key] = !S[key];
    $(id).classList.toggle("on", S[key]);
    vpDirty = true;
  };
}
bindToggle("tGrid", "showGrid");
bindToggle("tLabels", "showLabels");
bindToggle("tChecker", "showChecker");
bindToggle("tSnap", "snap");
$("btnUndo").onclick = undo;
$("btnRedo").onclick = redo;
$("btnOpen").onclick = () => $("fileImg").click();
$("fileImg").addEventListener("change", (e) => {
  const f = e.target.files[0];
  e.target.value = "";
  loadFile(f);
});
$("btnDemo").onclick = () => {
  const d = makeDemo();
  loadImage(d.canvas, d.name, d);
  toast("Демо-лист восстановлен: 32 кадра, 6 анимаций", "ok");
};
/* модалка */
let lastFocus = null;
function openModal() {
  lastFocus = document.activeElement;
  $("modal").hidden = false;
  $("modalClose").focus();
}
function closeModal() {
  $("modal").hidden = true;
  if (lastFocus && lastFocus.focus) lastFocus.focus();
}
$("btnHelp").onclick = openModal;
$("modalClose").onclick = closeModal;
$("mback").onclick = closeModal;
/* drag & drop */
let dragDepth = 0;
window.addEventListener("dragenter", (e) => {
  if (![...e.dataTransfer.types].includes("Files")) return;
  dragDepth++;
  $("dropOverlay").hidden = false;
});
window.addEventListener("dragleave", () => {
  dragDepth = Math.max(0, dragDepth - 1);
  if (!dragDepth) $("dropOverlay").hidden = true;
});
window.addEventListener("dragover", (e) => e.preventDefault());
window.addEventListener("drop", (e) => {
  e.preventDefault();
  dragDepth = 0;
  $("dropOverlay").hidden = true;
  const f = e.dataTransfer.files[0];
  if (f) loadFile(f);
});

SM.interaction = { setTool, openModal, closeModal, cancelGesture };
