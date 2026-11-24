"use strict";

/* ═══════════ демо-лист (пиксель-арт рисуется кодом) ═══════════ */
function makeDemo() {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 64;
  const g = c.getContext("2d");
  const P = {
    out: "#1a1c2c",
    navy: "#29366f",
    blue: "#3b5dc9",
    sky: "#41a6f6",
    cyan: "#73eff7",
    steel: "#94b0c2",
    slate: "#566c86",
    dark: "#333c57",
    white: "#f4f4f4",
    skin: "#ffcd75",
    gold: "#ffcd75",
    orange: "#ef7d57",
    red: "#b13e53",
    green: "#38b764",
    lime: "#a7f070",
    teal: "#257179",
    plum: "#5d275d",
  };
  function hero(px, rc, o) {
    const b = (o.bob || 0) + (o.crouch || 0);
    rc(4, 14, 8, 1, "rgba(26,28,44,.45)");
    const pl = o.plume || 0;
    px(5 + pl, Math.max(0, 0 + b), P.red);
    px(4 + pl, Math.max(0, 1 + b), P.red);
    px(3 + pl, Math.max(0, 2 + b), P.orange);
    rc(5, 1 + b, 7, 6, P.dark);
    rc(6, 2 + b, 5, 4, P.steel);
    px(6, 2 + b, P.white);
    rc(8, 4 + b, 3, 2, P.skin);
    px(9, 4 + b, o.blink ? P.orange : P.out);
    rc(5, 7 + b, 6, 4, P.navy);
    rc(6, 8 + b, 4, 2, P.blue);
    rc(6, 10 + b, 4, 1, P.gold);
    rc(4, 8 + b + (o.armB || 0), 2, 3, P.navy);
    px(4, 10 + b + (o.armB || 0), P.skin);
    const legs = o.legs || [
      [6, 11, 3],
      [9, 11, 3],
    ];
    for (const [lx, ly, lh] of legs) {
      rc(lx, ly, 2, lh, P.navy);
      rc(lx, ly + lh - 1, 2, 1, P.out);
    }
    rc(10, 8 + b + (o.armF || 0), 2, 3, P.blue);
    px(10, 10 + b + (o.armF || 0), P.skin);
    px(11, 10 + b + (o.armF || 0), P.skin);
    if (o.sword === "up") {
      rc(12, 3 + b, 1, 6, P.white);
      px(12, 3 + b, P.cyan);
      rc(11, 9 + b, 3, 1, P.gold);
      px(12, 10 + b, P.red);
    }
    if (o.sword === "back") {
      rc(3, 2 + b, 1, 5, P.white);
      px(3, 2 + b, P.cyan);
      rc(2, 7 + b, 3, 1, P.gold);
      px(3, 8 + b, P.red);
    }
    if (o.sword === "front") {
      rc(11, 6 + b, 1, 3, P.gold);
      rc(12, 7 + b, 2, 1, P.white);
      px(14, 7 + b, P.cyan);
      px(12, 4 + b, P.cyan);
      px(13, 5 + b, P.cyan);
      px(14, 6 + b, P.cyan);
    }
    if (o.sword === "down") {
      rc(10, 8 + b, 2, 1, P.gold);
      px(11, 9 + b, P.white);
      px(12, 10 + b, P.white);
      px(13, 11 + b, P.white);
      px(14, 12 + b, P.cyan);
    }
  }
  const cells = [];
  const wl = [
    [
      [5, 11, 3],
      [10, 11, 3],
    ],
    [
      [6, 12, 2],
      [9, 11, 3],
    ],
    [
      [7, 11, 3],
      [8, 12, 2],
    ],
    [
      [10, 11, 3],
      [5, 11, 3],
    ],
    [
      [9, 12, 2],
      [6, 11, 3],
    ],
    [
      [8, 11, 3],
      [7, 12, 2],
    ],
  ];
  for (let i = 0; i < 6; i++)
    cells.push((px, rc) =>
      hero(px, rc, {
        bob: [0, 1, 0, 0, 1, 0][i],
        legs: wl[i],
        armF: i < 3 ? 0 : 1,
        armB: i < 3 ? 1 : 0,
        sword: "up",
        plume: i % 2 ? 0 : -1,
      }),
    );
  cells.push((px, rc) => hero(px, rc, { sword: "up" }));
  cells.push((px, rc) =>
    hero(px, rc, { bob: 1, blink: true, sword: "up", plume: -1 }),
  );
  cells.push((px, rc) =>
    hero(px, rc, {
      sword: "back",
      legs: [
        [5, 11, 3],
        [9, 11, 3],
      ],
      plume: 1,
    }),
  );
  cells.push((px, rc) =>
    hero(px, rc, {
      sword: "front",
      legs: [
        [4, 11, 3],
        [10, 11, 3],
      ],
    }),
  );
  cells.push((px, rc) =>
    hero(px, rc, {
      sword: "down",
      bob: 1,
      legs: [
        [5, 12, 2],
        [9, 11, 3],
      ],
    }),
  );
  cells.push((px, rc) => hero(px, rc, { sword: "up" }));
  cells.push((px, rc) =>
    hero(px, rc, {
      crouch: 1,
      legs: [
        [5, 12, 2],
        [9, 12, 2],
      ],
      sword: "up",
    }),
  );
  cells.push((px, rc) =>
    hero(px, rc, {
      bob: -1,
      legs: [
        [6, 11, 2],
        [9, 11, 2],
      ],
      armF: -2,
      armB: -2,
      sword: "up",
    }),
  );
  cells.push((px, rc) =>
    hero(px, rc, {
      crouch: 1,
      legs: [
        [4, 12, 2],
        [10, 12, 2],
      ],
      sword: "up",
    }),
  );
  cells.push((px, rc, api) => {
    hero(px, rc, { sword: "up" });
    api.flash();
  });
  const maps = [
    {
      l: { p: P.plum, R: P.red, L: P.orange, w: P.white },
      rows: [
        "................",
        "................",
        "..ppppp..ppppp..",
        ".pLLLRRppRRRRRp.",
        ".pRwwRRRRRRRRRp.",
        ".pRRRRRRRRRRRRp.",
        "..pRRRRRRRRRRp..",
        "...pRRRRRRRRp...",
        "....pRRRRRRp....",
        ".....pRRRRp.....",
        "......pRRp......",
        ".......pp.......",
        "................",
        "................",
        "................",
        "................",
      ],
    },
    {
      l: { g: P.gold, t: P.teal, G: P.green, L: P.lime, w: P.white },
      rows: [
        ".......gg.......",
        ".......gg.......",
        "......t..t......",
        "......t..t......",
        ".....t....t.....",
        "....tw.....t....",
        "...t........t...",
        "...tLLLLLLLLt...",
        "...tGGGGGGGGt...",
        "...tGGLGGGGGt...",
        "...tGGGGGGLGt...",
        "....tGGGGGGt....",
        ".....tttttt.....",
        "................",
        "................",
        "................",
      ],
    },
    {
      l: { y: P.gold, w: P.white },
      rows: [
        "................",
        ".......yy.......",
        ".......yy.......",
        "......yyyy......",
        "......yyyy......",
        ".yyyyyyyyyyyyyy.",
        "..yyyyyyyyyyyy..",
        "...yyyywwyyyy...",
        "....yyywwyyy....",
        "....yyyyyyyy....",
        "...yyyy..yyyy...",
        "...yyy....yyy...",
        "..yy........yy..",
        "..y..........y..",
        "................",
        "................",
      ],
    },
    {
      l: { d: P.navy, s: P.sky, w: P.white, c: P.cyan },
      rows: [
        "................",
        "................",
        "................",
        "....dddddddd....",
        "...dswwsssssd...",
        "..dsswwssscssd..",
        ".dssssssssssssd.",
        "..dssssssssssd..",
        "...dssssssssd...",
        "....dssssssd....",
        ".....dssssd.....",
        "......dssd......",
        ".......dd.......",
        "................",
        "................",
        "................",
      ],
    },
  ];
  for (const m of maps)
    cells.push((px) => {
      m.rows.forEach((row, y) => {
        for (let x = 0; x < 16; x++) {
          const ch = row[x];
          if (ch && ch !== "." && m.l[ch]) px(x, y, m.l[ch]);
        }
      });
    });
  const coinRx = [5, 3, 1, 3];
  for (let f = 0; f < 4; f++)
    cells.push((px) => {
      for (let y = 2; y < 14; y++) {
        const dy = y - 7.5,
          k = 1 - (dy / 5.8) * (dy / 5.8);
        if (k <= 0) continue;
        const hw = coinRx[f] * Math.sqrt(k);
        for (let x = 0; x < 16; x++) {
          const dx = Math.abs(x - 7.5);
          if (dx > hw) continue;
          let col = dx > hw - 1.2 ? P.orange : P.gold;
          if (coinRx[f] === 1) col = Math.abs(dy) < 3 ? P.gold : P.orange;
          px(x, y, col);
        }
      }
      if (f === 0) {
        px(5, 4, P.white);
        px(5, 5, P.white);
      }
      if (f === 3) {
        px(10, 4, P.white);
        px(10, 5, P.white);
      }
      if (f === 2) px(7, 3, P.white);
    });
  const boomR = [
    [
      [2.2, "#f4f4f4"],
      [3.4, "#ffcd75"],
    ],
    [
      [1.8, "#f4f4f4"],
      [3.4, "#ffcd75"],
      [4.7, "#ef7d57"],
    ],
    [
      [2.4, "#ffcd75"],
      [4.6, "#ef7d57"],
      [6.2, "#b13e53"],
    ],
    [
      [3.2, "#ef7d57"],
      [5.2, "#b13e53"],
      [6.8, "#5d275d"],
    ],
  ];
  for (let t = 0; t < 4; t++)
    cells.push((px) => {
      const rings = boomR[t],
        outer = rings[rings.length - 1][0];
      for (let y = 0; y < 16; y++)
        for (let x = 0; x < 16; x++) {
          const d = Math.hypot(x - 7.5, y - 7.5);
          for (const [r, col] of rings) {
            if (d <= r) {
              if (r === outer && d > r - 0.9 && (x + y) & 1) break;
              px(x, y, col);
              break;
            }
          }
        }
      if (t === 3) {
        px(1, 2, P.gold);
        px(14, 3, P.white);
        px(2, 13, P.white);
        px(13, 12, P.gold);
      }
    });
  cells.push((px, rc) => {
    for (let y = 0; y < 16; y++)
      for (let x = 0; x < 16; x++) {
        const d = Math.hypot(x - 7.5, y - 7.5);
        if (d >= 5 && d <= 6.1) px(x, y, P.slate);
        else if ((d >= 4 && d < 5) || (d > 6.1 && d <= 6.9)) {
          if (((x * 3 + y * 5) & 3) < 2) px(x, y, P.dark);
        } else if (d < 3 && (x + y) % 3 === 0) px(x, y, P.dark);
      }
    px(5, 5, P.gold);
    px(10, 8, P.orange);
    px(7, 11, P.gold);
  });
  cells.push((px, rc) => {
    rc(7, 2, 2, 12, P.cyan);
    rc(2, 7, 12, 2, P.cyan);
    rc(6, 6, 4, 4, P.white);
    px(4, 4, P.gold);
    px(11, 4, P.gold);
    px(4, 11, P.gold);
    px(11, 11, P.gold);
  });
  cells.push((px, rc) => {
    rc(7, 4, 2, 8, P.gold);
    rc(4, 7, 8, 2, P.gold);
    rc(6, 6, 4, 4, P.white);
  });
  cells.push((px, rc) => {
    rc(6, 6, 4, 4, P.white);
    rc(7, 7, 2, 2, P.cyan);
    px(7, 3, P.cyan);
    px(8, 12, P.cyan);
    px(3, 8, P.cyan);
    px(12, 7, P.cyan);
  });
  cells.forEach((fn, i) => {
    const ox = (i % 8) * 16,
      oy = Math.floor(i / 8) * 16;
    const px = (x, y, col) => {
      g.fillStyle = col;
      g.fillRect(ox + x, oy + y, 1, 1);
    };
    const rc = (x, y, w, h, col) => {
      g.fillStyle = col;
      g.fillRect(ox + x, oy + y, w, h);
    };
    fn(px, rc, {
      flash: () => {
        g.save();
        g.globalCompositeOperation = "source-atop";
        g.fillStyle = "rgba(244,244,244,.6)";
        g.fillRect(ox, oy, 16, 16);
        g.restore();
      },
    });
  });
  const names = [
    "walk_0",
    "walk_1",
    "walk_2",
    "walk_3",
    "walk_4",
    "walk_5",
    "idle_0",
    "idle_1",
    "attack_0",
    "attack_1",
    "attack_2",
    "attack_3",
    "jump_0",
    "jump_1",
    "jump_2",
    "hurt",
    "coin_0",
    "coin_1",
    "coin_2",
    "coin_3",
    "heart",
    "potion",
    "star",
    "gem",
    "boom_0",
    "boom_1",
    "boom_2",
    "boom_3",
    "boom_4",
    "spark_0",
    "spark_1",
    "spark_2",
  ];
  const frames = names.map((n, i) => ({
    name: n,
    x: (i % 8) * 16,
    y: Math.floor(i / 8) * 16,
    w: 16,
    h: 16,
  }));
  const seq = (pfx, n) => Array.from({ length: n }, (_, i) => pfx + i);
  const anims = [
    { name: "Ходьба", fps: 10, mode: "loop", names: seq("walk_", 6) },
    { name: "Покой", fps: 3, mode: "loop", names: seq("idle_", 2) },
    { name: "Атака", fps: 14, mode: "loop", names: seq("attack_", 4) },
    { name: "Прыжок", fps: 8, mode: "loop", names: seq("jump_", 3) },
    { name: "Монета", fps: 9, mode: "loop", names: seq("coin_", 4) },
    { name: "Взрыв", fps: 12, mode: "loop", names: seq("boom_", 5) },
  ];
  return { canvas: c, name: "demo_hero.png", frames, anims };
}

SM.demo = { makeDemo };
