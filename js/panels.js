"use strict";

/* ═══════════ список кадров / инспектор ═══════════ */
function drawThumb(cv, f) {
  const g = cv.getContext("2d");
  g.imageSmoothingEnabled = false;
  g.clearRect(0, 0, 60, 60);
  const sx = clamp(f.x, 0, S.imgW),
    sy = clamp(f.y, 0, S.imgH);
  const sw = clamp(f.w, 1, S.imgW - sx),
    sh = clamp(f.h, 1, S.imgH - sy);
  if (sw < 1 || sh < 1) return;
  let s = Math.min(56 / sw, 56 / sh);
  if (s >= 1) s = Math.floor(s);
  const dw = sw * s,
    dh = sh * s;
  try {
    g.drawImage(S.img, sx, sy, sw, sh, (60 - dw) / 2, (60 - dh) / 2, dw, dh);
  } catch (_) {}
}
function rebuildList() {
  const list = $("flist");
  list.innerHTML = "";
  const q = S.q.trim().toLowerCase();
  const items = S.frames
    .map((f, i) => ({ f, i }))
    .filter(
      ({ f, i }) => !q || f.name.toLowerCase().includes(q) || String(i) === q,
    );
  $("frameCount").textContent = q
    ? `${items.length}/${S.frames.length}`
    : String(S.frames.length);
  if (!items.length) {
    const d = document.createElement("div");
    d.className = "fempty";
    d.textContent = S.frames.length
      ? "Ничего не найдено"
      : "Кадров пока нет — нарежьте сеткой или нарисуйте (B)";
    list.appendChild(d);
    return;
  }
  const frag = document.createDocumentFragment();
  const cap = Math.min(items.length, 500);
  for (let k = 0; k < cap; k++) {
    const { f, i } = items[k];
    const row = document.createElement("div");
    row.className = "frow" + (S.sel.has(f.id) ? " sel" : "");
    row.dataset.id = f.id;
    row.dataset.idx = i;
    row.innerHTML = `<span class="grip${q ? " off" : ""}" ${q ? "" : 'draggable="true"'} data-tip="${q ? "Сортировка отключена при поиске" : "Перетащить"}"><svg class="ic"><use href="#i-grip"/></svg></span>
      <canvas class="thumb" width="60" height="60"></canvas>
      <span class="fidx">${i}</span>
      <div class="fmeta"><input class="fname" value="${esc(f.name)}" maxlength="48" aria-label="Имя кадра"><span class="fsize">${f.w}×${f.h} · ${f.x},${f.y}</span></div>
      <button class="ibtn danger fdel" data-tip="Удалить кадр" aria-label="Удалить кадр"><svg class="ic"><use href="#i-x"/></svg></button>`;
    drawThumb(row.querySelector(".thumb"), f);
    frag.appendChild(row);
  }
  if (items.length > cap) {
    const d = document.createElement("div");
    d.className = "fempty";
    d.textContent = `… показаны первые ${cap} из ${items.length}`;
    frag.appendChild(d);
  }
  list.appendChild(frag);
}
function updateRowSel() {
  document
    .querySelectorAll(".frow")
    .forEach((r) => r.classList.toggle("sel", S.sel.has(+r.dataset.id)));
}
function updateBulk() {
  $("delSel").disabled = !S.sel.size;
  $("clearAll").disabled = !S.frames.length;
  $("selNone").disabled = !S.sel.size;
  $("selAll").disabled = !S.frames.length;
  $("sortNames").disabled = S.frames.length < 2;
}
function updateStSel() {
  const el = $("stSel");
  if (S.sel.size === 1) {
    const f = S.frames.find((f) => S.sel.has(f.id));
    if (f) {
      const i = S.frames.indexOf(f);
      el.textContent = `#${i} ${f.name} · ${f.w}×${f.h} @ ${f.x},${f.y}`;
      return;
    }
  }
  el.textContent = S.sel.size ? `Выбрано: ${S.sel.size}` : "Ничего не выделено";
}
function selUI() {
  updateRowSel();
  rebuildInspector();
  updateBulk();
  updateStSel();
  if (SM.animations && SM.animations.updateAnimEditUI)
    SM.animations.updateAnimEditUI();
  vpDirty = true;
}
function rebuildInspector() {
  const ins = $("inspector");
  const ae = document.activeElement;
  if (S.sel.size === 1) {
    const f = S.frames.find((f) => S.sel.has(f.id));
    if (!f) {
      ins.innerHTML = "";
      return;
    }
    if (
      ins.dataset.fid === String(f.id) &&
      ins.contains(ae) &&
      ae.matches("button[data-d],input")
    ) {
      updateInspectorLive();
      return;
    }
    ins.dataset.fid = f.id;
    const stp = (k, lbl, v, min, max) =>
      `<div class="field"><span class="lbl">${lbl}</span><div class="stepper"><button type="button" data-d="-1" data-k="${k}" aria-label="меньше">−</button><input type="number" data-k="${k}" id="ins${k.toUpperCase()}" min="${min}" max="${max}" value="${v}"><button type="button" data-d="1" data-k="${k}" aria-label="больше">+</button></div></div>`;
    ins.innerHTML = `<div class="ins-name"><input class="textin" id="insName" value="${esc(f.name)}" maxlength="48" aria-label="Имя выделенного кадра"></div>
      <div class="grid4">${stp("x", "X", f.x, 0, S.imgW - 1)}${stp("y", "Y", f.y, 0, S.imgH - 1)}${stp("w", "W", f.w, 1, S.imgW)}${stp("h", "H", f.h, 1, S.imgH)}</div>
      <div class="row"><button class="btn ghost grow" id="insDup"><svg class="ic"><use href="#i-copy"/></svg>Дублировать</button>
      <button class="btn ghost danger" id="insDel" data-tip="Удалить кадр" aria-label="Удалить кадр"><svg class="ic"><use href="#i-trash"/></svg></button></div>`;
  } else {
    ins.dataset.fid = "";
    if (S.sel.size > 1) {
      ins.innerHTML = `<p class="hintline">Выбрано кадров: <b style="color:var(--amber)">${S.sel.size}</b>. Тяните любой из них, чтобы двигать группу.</p>
        <div class="row"><button class="btn ghost grow" id="insDup"><svg class="ic"><use href="#i-copy"/></svg>Дублировать</button>
        <button class="btn ghost danger" id="insDel"><svg class="ic"><use href="#i-trash"/></svg>Удалить</button></div>`;
    } else {
      ins.innerHTML = `<p class="hintline">Кликните по кадру на холсте или в списке. <b style="color:var(--cyan)">B</b> — рисовать новые рамки, тяга по пустому месту — рамка выделения.</p>`;
    }
  }
}
function updateInspectorLive() {
  if (S.sel.size !== 1) return;
  const f = S.frames.find((f) => S.sel.has(f.id));
  if (!f) return;
  for (const k of ["x", "y", "w", "h"]) {
    const el = $("ins" + k.toUpperCase());
    if (el && document.activeElement !== el) el.value = f[k];
  }
}
function applyInsNumber(input) {
  if (S.sel.size !== 1) return;
  const f = S.frames.find((f) => S.sel.has(f.id));
  if (!f) return;
  const k = input.dataset.k;
  let v = parseInt(input.value, 10);
  if (!Number.isFinite(v)) {
    input.value = f[k];
    return;
  }
  if (k === "x") v = clamp(v, 0, S.imgW - f.w);
  if (k === "y") v = clamp(v, 0, S.imgH - f.h);
  if (k === "w") v = clamp(v, 1, S.imgW - f.x);
  if (k === "h") v = clamp(v, 1, S.imgH - f.y);
  input.value = v;
  if (f[k] !== v)
    mutate(() => {
      f[k] = v;
    }, "ins:" + k);
}
/* делегирование списка */
const flist = $("flist");
flist.addEventListener("click", (e) => {
  const row = e.target.closest(".frow");
  if (!row) return;
  const id = +row.dataset.id,
    f = S.frames.find((f) => f.id === id);
  if (!f) return;
  if (e.target.closest(".fdel")) {
    mutate(() => {
      S.frames = S.frames.filter((x) => x.id !== id);
      pruneAnims();
      S.sel.delete(id);
    });
    toast("Кадр удалён", "ok", { label: "Отменить", fn: undo });
    return;
  }
  if (e.target.closest(".fname") || e.target.closest(".grip")) return;
  if (e.shiftKey || e.ctrlKey || e.metaKey) {
    S.sel.has(id) ? S.sel.delete(id) : S.sel.add(id);
  } else S.sel = new Set([id]);
  selUI();
  centerOnFrame(f);
});
flist.addEventListener("focusin", (e) => {
  const inp = e.target.closest(".fname");
  if (!inp) return;
  inp.dataset.orig = inp.value;
  const id = +inp.closest(".frow").dataset.id;
  if (!S.sel.has(id)) {
    S.sel = new Set([id]);
    selUI();
  }
});
flist.addEventListener("keydown", (e) => {
  const inp = e.target.closest(".fname");
  if (!inp) return;
  if (e.key === "Enter") inp.blur();
  if (e.key === "Escape") {
    inp.value = inp.dataset.orig || inp.value;
    inp.blur();
  }
});
flist.addEventListener("change", (e) => {
  const inp = e.target.closest(".fname");
  if (!inp) return;
  const id = +inp.closest(".frow").dataset.id,
    f = S.frames.find((f) => f.id === id);
  const v = inp.value.trim();
  if (f && v && v !== f.name)
    mutate(() => {
      f.name = v;
    });
  else if (f) inp.value = f.name;
});
/* drag-to-reorder */
let dragId = 0;
flist.addEventListener("dragstart", (e) => {
  const grip = e.target.closest(".grip");
  if (!grip || grip.classList.contains("off")) {
    e.preventDefault();
    return;
  }
  dragId = +grip.closest(".frow").dataset.id;
  e.dataTransfer.effectAllowed = "move";
  e.dataTransfer.setData("text/plain", String(dragId));
});
flist.addEventListener("dragover", (e) => {
  if (!dragId) return;
  e.preventDefault();
  const row = e.target.closest(".frow");
  if (!row) return;
  const r = row.getBoundingClientRect(),
    below = e.clientY > r.top + r.height / 2;
  document
    .querySelectorAll(".frow.drop-above,.frow.drop-below")
    .forEach((x) => x.classList.remove("drop-above", "drop-below"));
  row.classList.add(below ? "drop-below" : "drop-above");
});
flist.addEventListener("drop", (e) => {
  if (!dragId) return;
  e.preventDefault();
  const row = e.target.closest(".frow");
  if (!row) return;
  const targetId = +row.dataset.id;
  if (targetId === dragId) return;
  const r = row.getBoundingClientRect(),
    below = e.clientY > r.top + r.height / 2;
  mutate(() => {
    const from = S.frames.findIndex((f) => f.id === dragId);
    const [moved] = S.frames.splice(from, 1);
    let to = S.frames.findIndex((f) => f.id === targetId);
    if (below) to++;
    S.frames.splice(to, 0, moved);
  });
  dragId = 0;
});
flist.addEventListener("dragend", () => {
  dragId = 0;
  document
    .querySelectorAll(".frow.drop-above,.frow.drop-below")
    .forEach((x) => x.classList.remove("drop-above", "drop-below"));
});
/* инспектор: делегирование */
const ins = $("inspector");
ins.addEventListener("click", (e) => {
  if (e.target.closest("#insDup")) {
    duplicateSel();
    return;
  }
  if (e.target.closest("#insDel")) {
    deleteSel();
    return;
  }
});
ins.addEventListener("change", (e) => {
  const t = e.target;
  if (t.id === "insName") {
    if (S.sel.size !== 1) return;
    const f = S.frames.find((f) => S.sel.has(f.id));
    const v = t.value.trim();
    if (f && v && v !== f.name)
      mutate(() => {
        f.name = v;
      });
    else if (f) t.value = f.name;
    return;
  }
  if (t.matches("input[data-k]")) applyInsNumber(t);
});
ins.addEventListener("focusin", (e) => {
  if (e.target.id === "insName") e.target.dataset.orig = e.target.value;
});
ins.addEventListener("keydown", (e) => {
  if (e.target.id === "insName" && e.key === "Escape") {
    e.target.value = e.target.dataset.orig || e.target.value;
    e.target.blur();
  }
});
/* степперы: клик + удержание */
function stepBtn(b) {
  const wrap = b.closest(".stepper"),
    input = wrap.querySelector("input");
  const min = +input.min || 0,
    max = +input.max || 4096;
  let v = parseInt(input.value, 10);
  if (!Number.isFinite(v)) v = min;
  v = clamp(v + +b.dataset.d, min, max);
  if (v === +input.value) return;
  input.value = v;
  if (input.dataset.k) applyInsNumber(input);
  else {
    S.slice[input.id] = v;
    updateSliceInfo();
    vpDirty = true;
  }
}
let holdT = null,
  holdI = null,
  heldFired = false;
function bindSteppers(container) {
  container.addEventListener("pointerdown", (e) => {
    const b = e.target.closest("button[data-d]");
    if (!b) return;
    heldFired = false;
    holdT = setTimeout(() => {
      holdI = setInterval(() => {
        heldFired = true;
        stepBtn(b);
      }, 110);
    }, 400);
  });
  container.addEventListener("click", (e) => {
    const b = e.target.closest("button[data-d]");
    if (!b) return;
    if (heldFired) {
      heldFired = false;
      return;
    }
    stepBtn(b);
  });
}
window.addEventListener("pointerup", () => {
  clearTimeout(holdT);
  clearInterval(holdI);
  holdT = holdI = null;
  setTimeout(() => (heldFired = false), 0);
});
bindSteppers($("pSlice"));
bindSteppers(ins);
for (const k of SLICE_IDS)
  $(k).addEventListener("change", (e) => {
    const min = +e.target.min,
      max = +e.target.max;
    let v = parseInt(e.target.value, 10);
    if (!Number.isFinite(v)) v = S.slice[k];
    v = clamp(v, min, max);
    e.target.value = v;
    S.slice[k] = v;
    updateSliceInfo();
    vpDirty = true;
  });
/* операции над выделением */
function pruneAnims() {
  const ids = new Set(S.frames.map((f) => f.id));
  for (const a of S.anims)
    if (a.id !== "all") a.frames = a.frames.filter((id) => ids.has(id));
}
function deleteSel() {
  if (!S.sel.size) {
    toast("Нечего удалять — выделите кадры", "info");
    return;
  }
  const n = S.sel.size;
  mutate(() => {
    S.frames = S.frames.filter((f) => !S.sel.has(f.id));
    pruneAnims();
    S.sel.clear();
  });
  toast(`Удалено кадров: ${n}`, "ok", { label: "Отменить", fn: undo });
}
function duplicateSel() {
  if (!S.sel.size) {
    toast("Выделите кадры для дублирования", "info");
    return;
  }
  const off = S.snap ? S.slice.cw : 4;
  mutate(() => {
    const fresh = [];
    for (const id of S.sel) {
      const f = S.frames.find((f) => f.id === id);
      if (!f) continue;
      fresh.push({
        id: nid(),
        name: f.name + "_copy",
        x: clamp(f.x + off, 0, S.imgW - f.w),
        y: f.y,
        w: f.w,
        h: f.h,
      });
    }
    S.frames.push(...fresh);
    S.sel = new Set(fresh.map((f) => f.id));
  });
  toast("Кадры продублированы", "ok");
}
function selectAll() {
  if (!S.frames.length) return;
  S.sel = new Set(S.frames.map((f) => f.id));
  selUI();
}
$("selAll").onclick = selectAll;
$("selNone").onclick = () => {
  S.sel.clear();
  selUI();
};
$("delSel").onclick = deleteSel;
$("clearAll").onclick = () => {
  if (!S.frames.length) return;
  const n = S.frames.length;
  mutate(() => {
    S.frames = [];
    pruneAnims();
    S.sel.clear();
  });
  toast(`Удалены все кадры (${n})`, "ok", { label: "Отменить", fn: undo });
};
$("sortNames").onclick = () => {
  mutate(() => {
    S.frames.sort((a, b) =>
      a.name.localeCompare(b.name, "ru", { numeric: true }),
    );
  });
  toast("Кадры отсортированы по имени", "ok");
};
$("fsearch").addEventListener("input", (e) => {
  S.q = e.target.value;
  rebuildList();
});
$("btnSlice").onclick = () => doSlice(false);
$("btnSliceAdd").onclick = () => doSlice(true);
$("btnAuto").onclick = autoDetect;

SM.panels = {
  drawThumb,
  rebuildList,
  updateRowSel,
  updateBulk,
  updateStSel,
  selUI,
  rebuildInspector,
  updateInspectorLive,
  applyInsNumber,
  stepBtn,
  bindSteppers,
  pruneAnims,
  deleteSel,
  duplicateSel,
  selectAll,
};
