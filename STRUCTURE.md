# STRUCTURE.md — устройство SpriteMark

SpriteMark — офлайн-редактор разметки спрайт-листов. Приложение состоит только из статических файлов: нет сборщика, зависимостей, тестов и бэкенда. Открытие `index.html` в браузере полностью воспроизводит рабочую среду.

Весь интерфейс на русском языке. Ничего не сохраняется между перезагрузками: старт всегда создаёт процедурный демо-лист 128×64 (32 кадра, 6 анимаций), а кнопка **Демо-лист** возвращает только встроенное демо.

---

## 1. Дерево файлов

```text
spritemark/
├── AGENTS.md        # правила работы с репозиторием
├── STRUCTURE.md     # этот документ
├── index.html       # разметка, SVG-спрайт иконок, подключение скриптов
├── styles.css       # все стили, тема, анимации, адаптив
├── app.js           # оркестратор: syncAll(), tick(), старт приложения
└── js/
    ├── core.js        # состояние, утилиты, история, SM
    ├── demo.js        # генератор демо-листа
    ├── io.js          # загрузка файлов, экспорт, импорт
    ├── render.js      # трансформации view и отрисовка основного холста
    ├── interaction.js # мышь/тач/клавиатура, тулбар, модалка, drag & drop
    ├── slicing.js     # нарезка сеткой и авто-поиск по альфе
    ├── panels.js      # список кадров, инспектор, операции с выделением
    └── animations.js  # анимации, предпросмотр, лента кадров
```

---

## 2. Модель запуска

### Классические скрипты, не ES-модули

`index.html` подключает файлы обычными тегами `<script>` в строгом порядке:

```html
<script src="js/core.js"></script>
<script src="js/demo.js"></script>
<script src="js/io.js"></script>
<script src="js/render.js"></script>
<script src="js/interaction.js"></script>
<script src="js/slicing.js"></script>
<script src="js/panels.js"></script>
<script src="js/animations.js"></script>
<script src="app.js"></script>
```

Это сделано намеренно: ES-модули с `file://` в большинстве браузеров блокируются CORS-политикой. Классические скрипты делят глобальный lexical scope, поэтому объявленные на верхнем уровне `const`, `let` и `function` видны всем последующим файлам. Порядок подключения поэтому является частью архитектуры.

### `SM` — пространство имён

`js/core.js` создаёт:

```js
const SM = (window.SM = window.SM || {});
```

`SM` — не фреймворк и не хранилище состояния. Это карта публичных точек входа модулей, доступная также из консоли через `window.SM`:

| Ключ | Что содержит |
|---|---|
| `SM.core` | `onChange`, `state` (`S`), `preview` (`PV`), `nid`,.history API, `util`, `canvas` |
| `SM.demo` | `makeDemo` |
| `SM.io` | `loadImage`, `loadFile`, `buildExport`, `uniqueNames`, `hlJSON`, `updateExport`, `updateExportD`, `importJSON` |
| `SM.render` | `toImg`, `imgRect`, `fRect`, `zoomUI`, `animateView`, `fitView`, `zoomAt`, `zoom100`, `centerOnFrame`, `snapPos`, `snapEdge`, `handlePts`, `drawView`, `normRect` |
| `SM.interaction` | `setTool`, `openModal`, `closeModal`, `cancelGesture` |
| `SM.slicing` | `setSliceInputs`, `sliceRects`, `updateSliceInfo`, `fkey`, `doSlice`, `autoDetect` |
| `SM.panels` | `drawThumb`, `rebuildList`, `updateRowSel`, `updateBulk`, `updateStSel`, `selUI`, `rebuildInspector`, `updateInspectorLive`, `applyInsNumber`, `stepBtn`, `bindSteppers`, `pruneAnims`, `deleteSel`, `duplicateSel`, `selectAll` |
| `SM.animations` | `getSeq`, `setPlaying`, `togglePlay`, `advance`, `stepManual`, `updatePvMeta`, `rebuildStrip`, `rebuildAnimUI`, `setBg`, `drawPreview`, `paintRange` |
| `SM.app` | `syncAll`, `tick` |

Внутри кода по-прежнему используются короткие имена (`S`, `clamp`, `toast`, `drawView` и т.д.) — `SM` пока не заменяет все связи, а фиксирует границы модулей и разрывает главный цикл зависимостей.

### Разрыв цикла `mutate → syncAll`

В `js/core.js`:

```js
function mutate(fn, label) {
  fn();
  commit(label);
  if (SM.core.onChange) SM.core.onChange();
}
```

В `app.js`:

```js
SM.core.onChange = syncAll;
```

Ядро не знает о существовании UI-функции `syncAll()`. Оркестратор сам решает, как обновить интерфейс после изменения состояния.

---

## 3. `index.html`

### 3.1 SVG-спрайт иконок

В начале файла скрытый `<svg>` с набором `<symbol id="i-...">`. Иконки используются через `<use href="#i-...">` в кнопках, тостах и заголовках панелей. Отдельных image-файлов нет.

### 3.2 Шапка `<header>`

- бренд `SpriteMark`;
- чип файла: `fileName`, `fileDims`, `fileFrames`;
- `btnUndo` / `btnRedo`;
- `btnDemo`, `btnOpen`, `btnHelp`;
- скрытые file inputs: `fileImg`, `fileJson`.

### 3.3 Рабочая область `<main>`

Сетка: слева холст, справа сайдбар шириной 352 px (адаптив сужает его).

#### `<section id="stage">`

- `<canvas id="view">` — основной холст разметки;
- плавающий `.vtoolbar`:
  - `zoomOut`, `zoomPct`, `zoomIn`, `zoomFit`;
  - тумберы `tGrid`, `tLabels`, `tChecker`, `tSnap`;
- статусбар: `stCoords`, `stSel`, `stHint`;
- `dropOverlay` — оверлей перетаскивания файла.

#### `<aside id="side">`

Четыре панели:

1. **`pAnim` — предпросмотр**
   - `pv` (canvas), `pvCount`;
   - транспорт `pvReset`, `pvPrev`, `pvPlay`, `pvNext`;
   - слайдер `fps` с output `fpsOut`; слайдер `pvScale` (0.01–12, шаг 0.01) с полем точного ввода `pvScaleNum` и кнопкой авто-вписывания `pvFit`;
   - `animSel`, `animNew`, `animDel`, `animName`;
   - сегменты `modeSeg` (`loop` / `ping` / `once`);
   - `bgSeg`, `colorWell`, `pvColor`, `onion`;
   - `strip` — лента кадров анимации: клик выбирает кадр предпросмотра, чипы обычных анимаций можно перетаскивать;
   - `animTools` — `animAddSel` (добавить выделенные кадры в конец), `animMovePrev`, `animMoveNext`, `animDelFrame` (удалить текущий кадр из анимации); `animEditHint` подсказывает состояние.

2. **`pSlice` — нарезка**
   - степперы `cw`, `ch`, `mx`, `my`, `sx`, `sy`;
   - `sliceInfo`;
   - `btnSlice`, `btnSliceAdd`, `btnAuto`.

3. **`pFrames` — кадры**
   - `inspector` (создаётся динамически);
   - `fsearch`;
   - `selAll`, `selNone`, `sortNames`, `delSel`, `clearAll`;
   - `flist` — список кадров; `frameCount`.

4. **`pExport` — экспорт**
   - `fmtSel` с форматами `simple`, `hash`, `array`, `css`;
   - `btnImport`, `codeOut`, `codeNote`;
   - `btnDownload`, `btnCopy`.

### 3.4 Вне основного потока

- `#toasts` — контейнер уведомлений;
- `#modal` — модальное окно справки (`modalClose`, `mback`) с описанием работы и горячими клавишами;
- `<noscript>` — сообщение при выключенном JavaScript;
- подключение скриптов (см. раздел 2).

---

## 4. `styles.css`

Один файл, без препроцессора. Логические секции:

| Секция | Ответственность |
|---|---|
| `:root`, base | CSS-переменные темы (`--bg*`, `--ink`, `--cyan`, `--amber`, ...), шрифты, scrollbar, `[hidden]`, focus |
| `header` | шапка, бренд, чип файла, градиентная линия, keyframes `hueSlide`, `fadeD`, `rise` |
| `buttons` | `.btn`, `.ibtn`, варианты `primary`/`amber`/`ghost`/`danger`, тултипы `[data-tip]` |
| `layout` | сетка `main`, фон и декоративные слои `#stage`, `#view`, `.vtoolbar`, `.statusbar`, `#dropOverlay` |
| `sidebar` | `#side`, `.panel`, `.hchip`, `.grid2`, `.grid4`, `.lbl`, `.row`, `.grow` |
| `stepper / inputs` | числовые поля, `.textin`, `.selwrap`, убирание нативных стрелок number |
| `range` | стилизация `input[type=range]`; фон обновляется JS-функцией `paintRange()` |
| `switch / seg` | toggle `onion`, сегментированные кнопки `modeSeg`/`bgSeg`, colorwell |
| `preview` | `.pvwrap`, `.pvcount`, `.transport`, `.strip`, `.fchip` (активный чип — amber, перетаскиваемый — grab), индикаторы `drop-before`/`drop-after`, `.animtools`, `#animEditHint` |
| `slice` | `.sliceinfo`, вариант `.bad` для ошибок сетки |
| `frames` | `.flist`, `.frow`, `.grip`, `.thumb`, `.fidx`, `.fname`, `.fsize`, `.fdel`, индикаторы `drop-above`/`drop-below`, инспектор |
| `export` | `.code`, классы подсветки JSON `.jk/.js/.jn/.jb`, `.codeNote`, `.sidefoot` |
| `toasts` | `#toasts`, `.toast`, варианты `ok`/`err`, кнопка действия `.act`, анимация `.out` |
| `modal` | `#modal`, `.mback`, `.mcard`, `.keys`, `.keyrow`, `kbd` |
| `@media` | адаптив для 1060/860/640 px; `prefers-reduced-motion` |

---

## 5. JS-модули — подробная ответственность

### `js/core.js`

**Роль:** фундамент. Всё, что нужно остальным модулям до начала работы.

1. **Утилиты**
   - `$` — `getElementById`;
   - `clamp`, `esc` (HTML-экранирование), `debounce`;
   - `reduced` — признак `prefers-reduced-motion`;
   - `toast(msg, type, action)` — уведомления в `#toasts`, до 4 одновременно, с иконкой `i-check/i-warn/i-info`, опциональной кнопкой действия и автоудалением.

2. **Состояние `S` и `PV`** (подробнее в разделе 6).

3. **Идентификаторы и история**
   - `idc` / `nid()` — монотонные числовые ID кадров и анимаций;
   - `hist`, `hi`, `lastLabel`, `lastTime` — стек снимков;
   - `snap()` — `JSON.stringify` только `{frames, anims, activeAnim}`;
   - `commit(label)` — запись снимка; одинаковые метки в течение 900 мс сливаются; лимит 100 записей;
   - `resetHistory()`, `restore(s)`, `undo()`, `redo()`, `updateUndoBtns()`;
   - `mutate(fn, label)` — изменение + коммит + `SM.core.onChange()`.

4. **Канвас-инфраструктура**
   - ссылки `view`, `pv`, `stage`, контексты `vctx`, `pctx`;
   - `dprOf()` — ограничение devicePixelRatio до 2;
   - `tile` — 16×16 шахматка, `vCheck` / `pCheck` — pattern'ы;
   - `sizeCanvas(cv)` — размеры с учётом DPR, запись `cv._w` / `cv._h`;
   - два `ResizeObserver`: на `stage` и на родителе `pv`, выставляют `vpDirty` / `pvDirty`.

5. **Dirty-флаги и прочее**
   - `vpDirty`, `pvDirty`, `seqCache`, `gesture`, `space`, `hoverId`, `flash`, `va`, `lastTs`, `ptrs` — все объявлены здесь и используются остальными модулями.

6. **Публичный API** — `SM.core = {...}`.

### `js/demo.js`

**Роль:** генератор стартового содержимого; не трогает DOM приложения.

`makeDemo()` создаёт offscreen `<canvas>` 128×64, рисует 32 ячейки 16×16 пиксель-артом вручную (герой, монета, сердце/зелье/звезда/кристалл, взрыв, искры), возвращает:

```js
{
  canvas,                 // HTMLCanvasElement 128×64
  name: "demo_hero.png",  // имя для шапки и CSS-экспорта
  frames,                 // 32 записи {name, x, y, w:16, h:16}
  anims                   // 6 записей {name, fps, mode, names:[...]}
}
```

Анимации: `Ходьба`, `Покой`, `Атака`, `Прыжок`, `Монета`, `Взрыв`. Псевдо-анимация `'all'` добавляется позже в `loadImage()`.

### `js/io.js`

**Роль:** всё, что пересекает границу «файл ↔ состояние».

1. **Загрузка**
   - `loadImage(src, name, preset)` — принимает `HTMLImageElement` или canvas демо:
     - обнуляет `idc`;
     - создаёт `frames` из `preset.frames` с новыми ID;
     - создаёт анимации, начиная с обязательной `'all'`;
     - выбирает размер клетки: 16 для демо, иначе подбор из `[64,48,32,24,16,8]` по делимости размеров;
     - сбрасывает `PV`, поиск, выделение, `*Dirty`;
     - `resetHistory() → fitView(false) → syncAll()`.
   - `loadFile(file)` — изображение через `FileReader` → `Image` → `loadImage()`; JSON → `importJSON()`; остальное — ошибка.

2. **Экспорт**
   - `uniqueNames(frames)` — уникальные имена с суффиксами `_2`, `_3`, …;
   - `buildExport(fmt, subset)` — четыре формата:
     - `simple` — `{image, size, frames, animations}` (единственный с анимациями);
     - `hash` — TexturePacker `{frames:{name:{...}}, meta}`;
     - `array` — Phaser `{frames:[{filename, frame, ...}], meta}`;
     - `css` — `.sm-sprite` + правила `background-position`, URL original `S.imgName`.
   - `hlJSON(src)` — подсветка JSON для `<pre id="codeOut">`;
   - `updateExport()` — предпросмотр только первых 200 кадров + note; `updateExportD` — debounce 120 мс;
   - `btnDownload` / `btnCopy` — отдающие **все** кадры (не 200).

3. **Импорт**
   - `btnImport` / `fileJson` → `importJSON(text)`;
   - принимает `frames` массив (Phaser/простой) или объект (TexturePacker hash);
   - округляет координаты, отбрасывает некорректные прямоугольники;
   - читает `animations`, резолвит имена кадров в ID;
   - через `mutate()` заменяет разметку, сбрасывает выделение и `PV.idx/t`;
   - предупреждает при расхождении `meta.size` с текущим изображением;
   - **никогда не загружает изображение** — только разметку.

### `js/render.js`

**Роль:** геометрия и отрисовка основного холста.

1. **Трансформации**
   - `toImg(p)` — экранные координаты → координаты изображения;
   - `imgRect()`, `fRect(f)` — прямоугольники в экранных координатах;
   - `zoomUI()` — обновление `zoomPct`;
   - `animateView(to, dur)` — анимация `zoom/pan` через `va` (ease-out cubic);
   - `fitView(anim)` — вписать лист; `zoomAt(factor, cx, cy)` — масштаб относительно точки; `zoom100()`; `centerOnFrame(f)`.

2. **Привязка**
   - `snapPos(v, axis)` — привязка к сетке для перемещения;
   - `snapEdge(v, axis)` — привязка границ для ресайза/новой рамки.

3. **Отрисовка `drawView()`**
   - очистка и DPR-трансформация;
   - фон-шахматка или тёмный фон;
   - изображение листа;
   - сетка нарезки, если `S.showGrid`;
   - рамки кадров, номера (если `S.showLabels`), hover/selected состояния;
   - 8 манипуляторов `HANDLES` у выделенного кадра;
   - черновой прямоугольник при рисовании;
   - flash-анимация только что созданного кадра;
   - `normRect(ax, ay, bx, by)` — нормализация диагонали в прямоугольник.

### `js/interaction.js`

**Роль:** ввод и глобальные UI-действия.

1. **Указатель**
   - `evPos(e)` — координаты относительно `view`;
   - `hitFrame(ip)` / `hitHandle(p)` — hit-testing;
   - `setCursor(p)` — курсор в зависимости от инструмента и наведения;
   - `startPinch()` — жест двумя пальцами;
   - `pointerdown/move/up/cancel/leave` на `view`, `wheel`, `contextmenu`;
   - типы `gesture`: `pan`, `draw`, `resize`, `move`, `marquee`, `pinch`;
   - `ptrs: Map<pointerId, point>`;
   - при завершении `draw` — `mutate()` создаёт кадр `frame_N` и `flash`; `move` / `resize` — `commit('move'|'resize'); syncAll()`; `marquee` — `selUI()`;
   - `cancelGesture(keepChanges)` — отмена жеста (Esc, blur, смена инструмента).

2. **Клавиатура**
   - `HINTS` — подсказки в статусбаре для `select` / `draw` / `hand`;
   - `setTool(t)` — смена инструмента и подсветка кнопок `[data-tool]`;
   - игнорирование шорткатов, когда фокус в `input/select/textarea`;
   - `Space` — временная панорама; `V/B/H` — инструменты; `P` — play/pause;
   - `Ctrl/Cmd+Z/Y` — undo/redo, `+D` — дублирование, `+A` — выделить всё;
   - `Delete/Backspace`, `Esc`, `+/−`, `0`, `1`, стрелки (сдвиг на 1/10 px через `mutate(..., 'nudge')`);
   - `?` — открыть справку; `keyup Space` и `window.blur` сбрасывают состояние жеста.

3. **Шапка и глобальные действия**
   - клики по `[data-tool]`, zoom-кнопкам, `zoomPct`;
   - `bindToggle(id, key)` для `tGrid`, `tLabels`, `tChecker`, `tSnap` (меняет `S[key]`, ставит `vpDirty`);
   - `btnUndo` / `btnRedo`;
   - `btnOpen` → `fileImg.click()`, `btnDemo` → `makeDemo() + loadImage()`;
   - модалка: `openModal()` / `closeModal()`, `lastFocus` для возврата фокуса;
   - drag & drop файлов на `window` (`dragDepth`, `dropOverlay`).

### `js/slicing.js`

**Роль:** массовое создание кадров.

- `SLICE_IDS` — список полей сетки; `setSliceInputs()` синхронизирует `S.slice → input.value`;
- `sliceRects()` — перебор клеток по `cw/ch/mx/my/sx/sy`; возвращает `null` при >2000 клеток, `[]` когда сетка не помещается;
- `updateSliceInfo()` — текст `cols × rows = N клеток` или сообщение об ошибке (класс `.bad`);
- `fkey(r)` — ключ `x,y,w,h` для сравнения прямоугольников;
- `doSlice(add)`:
  - `add=false` — заменить кадры клетками, сохранив старые имена по совпадающим прямоугольникам;
  - `add=true` — добавить только отсутствующие клетки;
  - всегда через `mutate()`;
- `autoDetect()` — обход пикселей по альфе (порог 12), 4-связные компоненты, отбор блобов ≥2×2 и ≥6 px, отказ для изображений >2048×2048 и для почти непрозрачного фона (>85% площади), сортировка сверху вниз/слева направо, имена `sprite_N`, `mutate()`.

### `js/panels.js`

**Роль:** DOM-представление кадров и выделения.

- `drawThumb(cv, f)` — миниатюра 60×60 из области изображения, `imageSmoothingEnabled=false`;
- `rebuildList()` — список `.frow` (до 500 строк) с grip/thumb/индексом/именем/размером/кнопкой удаления; фильтр `S.q` по имени или номеру;
- `updateRowSel()`, `updateBulk()`, `updateStSel()` — синхронизация выделения и статусбара;
- `selUI()` — быстрый путь: обновить.selection + инспектор + bulk + dirty;
- `rebuildInspector()` — поля `x/y/w/h` для первого выделенного кадра, preserves фокус при перерисовке;
- `updateInspectorLive()`, `applyInsNumber(input)` — редактирование чисел через `mutate(..., 'ins')`;
- делегирование событий на `flist`: выбор, переименование (`change`/`Enter`/`Escape`), удаление строки;
- drag-to-reorder через `.grip` — `splice` в `S.frames` через `mutate(..., 'reorder')`;
- делегирование на `inspector`, степперы `stepBtn` / `bindSteppers` (клик и удержание с автоповтором);
- `pruneAnims()` — вычищение ссылок на удалённые ID;
- `deleteSel()`, `duplicateSel()` (сдвиг на `S.slice.cw` при `S.snap`, иначе на 4 px), `selectAll()`.

### `js/animations.js`

**Роль:** последовательности кадров и предпросмотр.

- `getSeq()` — кешированный `{anim, frames}`; `'all'` даёт все кадры; несуществующие ID отфильтровываются; кеш сбрасывается в `syncAll()` и при смене анимации;
- `setPlaying(v)` / `togglePlay()` — кнопка `pvPlay` и иконка `i-play/i-pause`;
- `advance(dir, anim, n)` — режимы:
  - `loop` — цикл по модулю;
  - `ping` — отскок с `PV.dir`;
  - `once` — остановка на последнем кадре;
- `stepManual(d)` — ручной шаг с паузой;
- `updatePvMeta()` — `pvCount`, `pvName`;
- `rebuildStrip()` — лента до 300 чипов, подсветка текущего и автоскролл; для обычных анимаций чипы `draggable`;
- `rebuildAnimUI()` — `<option>` в `animSel`, имя, fps, режим, состояние кнопок, вызов `rebuildStrip()`;
- редактирование выбранной анимации: `activeEditableAnim()`, `animFrameIds()` (отфильтровывает мёртвые ID, сохраняя повторы), `updateAnimEditUI()` (доступность кнопок и подсказка, вызывается также из `selUI()` и при смене кадра предпросмотра);
  - `addSelToAnim()` — добавляет выделенные кадры в конец последовательности (`mutate`), при пустой анимации ставит курсор на первый новый кадр;
  - `delAnimFrame()` — удаляет текущий кадр только из анимации, не трогая сам кадр и выделение;
  - `moveAnimFrame(d)` — меняет текущий кадр с соседним местами; перетаскивание чипа вставляет его в позицию drop; выбор чипа и любые правки останавливают воспроизведение;
- обработчики: создать анимацию из выделенных кадров, удалить, переименовать, изменить fps/масштаб/режим;
- `setPreviewScale(v)` — нормализует масштаб до 0.01–12 с шагом 0.01 и синхронизирует слайдер с полем ввода;
- `currentFitScale()` / `applyAutoFit()` / `setAutoFit(on)` — автоматический подбор масштаба под размер кадра и области `pv`; ручная правка масштаба отключает авто;
- `setBg(bg)` — фон предпросмотра `checker`/`dark`/`color`, кнопки `bgSeg`, `colorWell`, `onion`;
- `drawPreview()` — кадр в `pv` с масштабом `PV.scale` (включая дробные значения; в режиме авто — полностью вписанный в область), опциональным шлейфом (`PV.onion`), центрированием и сообщением «нет кадров»;
- `paintRange(r)` — градиент заполнения для range-слайдеров.

### `app.js`

**Роль:** тонкий оркестратор, единственная точка «собрать всё вместе».

1. **`syncAll()`**
   ```text
   seqCache = null
   обновить fileName / fileDims / fileFrames
   rebuildList → rebuildInspector → updateBulk → updateStSel
   rebuildAnimUI → updateSliceInfo → updateExportD
   updateUndoBtns
   vpDirty = pvDirty = true
   ```
   Привязывается к `SM.core.onChange`.

2. **`tick(ts)`** — единственный `requestAnimationFrame`-цикл:
   - считает `dt` (не более 0.1 с);
   - анимирует `va` (zoom/pan), вызывает `zoomUI()`;
   - при `PV.playing` накапливает `PV.t` и вызывает `advance()` (до 8 шагов за кадр);
   - по `vpDirty` вызывает `drawView()`, по `pvDirty` — `drawPreview()`;
   - снова планирует себя.

3. **Старт**
   - `sizeCanvas(view)`, `sizeCanvas(pv)`;
   - `paintRange` для `fps` и `pvScale`;
   - `setTool('select')`, `setBg('checker')`;
   - `makeDemo()` → `loadImage()`;
   - стартовый toast;
   - `requestAnimationFrame(tick)`;
   - `SM.app = {syncAll, tick}`.

---

## 6. Состояние

### `S` — документ

| Поле | Назначение |
|---|---|
| `img`, `imgName`, `imgW`, `imgH` | текущий спрайт-лист и его имя/размер |
| `frames` | массив `{id, name, x, y, w, h}`; ID числовой, внутренний |
| `anims` | массив `{id, name, fps, mode, frames:[id...]}`; первый всегда `{id:'all', ...}` |
| `activeAnim` | ID активной анимации или `'all'` |
| `sel` | `Set<number>` выделенных frame ID |
| `tool` | `'select'` / `'draw'` / `'hand'` |
| `zoom`, `panX`, `panY` | трансформация основного холста |
| `slice` | `{cw, ch, mx, my, sx, sy}` — размер клетки, отступы, зазоры |
| `showGrid`, `showLabels`, `showChecker`, `snap` | тумберы отображения/привязки |
| `q` | строка поиска в списке кадров |

### `PV` — только предпросмотр

| Поле | Назначение |
|---|---|
| `idx`, `t`, `dir` | текущий кадр, накопленное время, направление ping-pong |
| `playing`, `scale`, `autoFit` | play/pause, масштаб отображения (0.01–12) и режим автоподбора |
| `bg`, `color`, `onion` | фон, свой цвет, режим шлейфа |

### Модульные переменные в `core.js`

`idc`, `hist`, `hi`, `lastLabel`, `lastTime`, `vpDirty`, `pvDirty`, `seqCache`, `gesture`, `space`, `hoverId`, `flash`, `va`, `lastTs`, `ptrs`.

Важно: снимок undo содержит **только** `frames`, `anims`, `activeAnim`. Изображение, выделение,zoom, сетка и настройки предпросмотра в историю не входят.

---

## 7. Типовые потоки данных

### Старт

`app.js` → `makeDemo()` → `loadImage()` → `setSliceInputs/resetHistory/fitView/syncAll()` → `tick()`.

### Загрузка PNG

`drag&drop` или `btnOpen` → `loadFile()` → `new Image()` → `loadImage()` → подбор клетки → `syncAll()`.

### Нарезка

`btnSlice` / `btnSliceAdd` → `doSlice()` → `sliceRects()` → `mutate()` → `SM.core.onChange()` → `syncAll()` → `tick()` перерисовывает холст.

### Авто-поиск

`btnAuto` → `autoDetect()` → `getImageData()` → поиск компонент → `mutate()` → `syncAll()`.

### Работа мышью

`pointerdown/move/up` → `gesture` → либо прямое изменение `S.frames` (drag), либо `mutate()` (создание кадра), либо только `selUI()` → dirty-флаги → `drawView()` в `tick()`.

### Анимация

`getSeq()` → `tick()` increments `PV.t` → `advance()` → `updatePvMeta()` (в том числе обновляет кнопки редактирования) → `pvDirty` → `drawPreview()`. Смена анимации/кадров инвалидирует `seqCache` через `syncAll()`. Правки последовательности идут через `mutate()` (или `commit()` для непрерывных действий) и поэтому попадают в undo/redo.

### Экспорт/импорт

`buildExport(fmt, subset)` читает `S` и генерирует текст → `hlJSON()` или `esc()` → `codeOut`; Download/Copy берут `S.frames` целиком. Импорт парсит JSON, создаёт новые ID через `nid()` и заменяет разметку через `mutate()`.

### Undo/Redo

`undo()/redo()` → `restore(snapshot)` → подмена `S.frames/anims/activeAnim` → фильтрация `S.sel` → `SM.core.onChange()` → `syncAll()`.

---

## 8. Ограничения и важные детали

- Открытие только через `file://`; при переходе на ES-модули потребуется локальный HTTP-сервер.
- Порядок `<script>` в `index.html` критичен.
- Сетка >2000 клеток отклоняется.
- Авто-поиск отклоняет изображения >2048×2048, требует альфу ≥12, блобы ≥2×2 и ≥6 пикселей; непрозрачный фон требует нарезки сеткой.
- Список кадров показывает до 500 строк, лента анимации — до 300 чипов, предпросмотр экспорта — первые 200 кадров; Download/Copy отдают все.
- `'all'` — зарезервированная псевдоанимация, не экспортируется и не редактируется: её лента строится из всех кадров листа.
- Горячие клавиши не работают, когда фокус в поле ввода; `?` открывает справку.
- Ничего не сохраняется: перезагрузка = демо-лист.

---

## 9. Проверка после изменений

Ручной чек-лист из `AGENTS.md`:

1. Открыть `index.html`, проверить консоль на ошибки.
2. Нажать **Демо-лист**: 32 кадра, 6 анимаций + `'all'`.
3. Перетащить PNG, нарезать сеткой, попробовать авто-поиск.
4. Просмотреть анимацию, изменить fps/режим/фон; выделить кадры и добавить их в анимацию, переместить чип перетаскиванием и стрелками, удалить кадр из анимации, проверить undo/redo.
5. Экспортировать JSON, импортировать его обратно, сравнить имена кадров.
6. Проверить undo/redo после нарезки, перемещения и импорта.

Быстрая проверка синтаксиса без браузера:

```powershell
node --check app.js
Get-ChildItem js\*.js | ForEach-Object { node --check $_.FullName }
```
