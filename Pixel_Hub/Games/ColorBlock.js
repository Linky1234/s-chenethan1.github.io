
(function () {
  "use strict";

  const {
    canvas,
    ctx,
    registerGame,
    updateScore,
    setInstructions
  } = window.PixelArcade;

  // ========================================
  // COLORBLOCK V2 - CONFIGURATION
  // ========================================

  const N = 8;
  const SIZE = 55;
  const BX = 80;
  const BY = 108;

  const PALETTE = [
    ["#ff9ca9", "#ff416c", "#b91d49"],
    ["#9deaff", "#24b9ff", "#1755ba"],
    ["#e1b4ff", "#a45bff", "#6331bc"],
    ["#ffe0a0", "#ff9c32", "#c35b12"],
    ["#a4ffce", "#27d78b", "#118452"],
    ["#fff8ae", "#ffdb39", "#c59813"]
  ];

  let board = [];
  let particles = [];
  let floating = [];
  let buttons = [];

  let active = false;
  let busy = false;
  let ended = false;
  let endless = false;

  let selected = -1;
  let hint = [];
  let score = 0;
  let moves = 30;
  let level = 1;
  let best = 0;
  let chain = 0;

  let frame = 0;
  let epoch = 0;
  let previousTime = 0;
  let down = null;

  let status = "Match three or more blocks";

  try {
    level = Math.max(
      1,
      Math.min(
        50,
        Number(localStorage.getItem(
          "colorblockLevel"
        )) || 1
      )
    );

    best = Number(
      localStorage.getItem("colorblockBest")
    ) || 0;
  } catch (e) {}

  const goal = () => 700 + level * 180;

  const wait = ms =>
    new Promise(resolve => setTimeout(resolve, ms));

  const random = (a, b) =>
    a + Math.random() * (b - a);

  const ease = t =>
    1 - Math.pow(1 - t, 3);

  function position(i) {
    return {
      x: BX + (i % N) * SIZE + SIZE / 2,
      y: BY + Math.floor(i / N) * SIZE + SIZE / 2
    };
  }

  // ========================================
  // BLOCK OBJECTS
  // ========================================

  function createBlock(i, fromY = null) {
    const p = position(i);

    return {
      c: Math.floor(Math.random() * 6),
      p: "",
      x: p.x,
      y: fromY === null ? p.y : fromY,
      tx: p.x,
      ty: p.y,
      scale: 1,
      alpha: 1
    };
  }

  function adjacent(a, b) {
    return (
      Math.abs(a % N - b % N) +
      Math.abs(
        Math.floor(a / N) -
        Math.floor(b / N)
      )
    ) === 1;
  }

  function swap(a, b) {
    [board[a], board[b]] =
      [board[b], board[a]];
  }

  function updateTargets() {
    board.forEach((block, i) => {
      if (!block) return;

      const p = position(i);

      block.tx = p.x;
      block.ty = p.y;
    });
  }

  // ========================================
  // MATCH DETECTION
  // ========================================

  function findMatches() {
    const groups = [];

    for (let axis = 0; axis < 2; axis++) {
      for (let line = 0; line < N; line++) {
        let start = 0;

        while (start < N) {
          const id = k =>
            axis
              ? line + k * N
              : line * N + k;

          const color = board[id(start)]?.c;
          let end = start + 1;

          while (
            end < N &&
            color !== undefined &&
            board[id(end)]?.c === color
          ) {
            end++;
          }

          if (
            color !== undefined &&
            end - start >= 3
          ) {
            groups.push({
              axis,
              ids: Array.from(
                { length: end - start },
                (_, k) => id(start + k)
              )
            });
          }

          start = end;
        }
      }
    }

    return groups;
  }

  function findMove() {
    for (let i = 0; i < 64; i++) {
      const neighbors = [
        i % N < N - 1 ? i + 1 : -1,
        i < 56 ? i + N : -1
      ];

      for (const j of neighbors) {
        if (j < 0) continue;

        if (
          board[i]?.p === "rainbow" ||
          board[j]?.p === "rainbow"
        ) {
          return [i, j];
        }

        swap(i, j);

        const valid = findMatches().length > 0;

        swap(i, j);

        if (valid) return [i, j];
      }
    }

    return null;
  }

  // ========================================
  // BOARD GENERATION
  // ========================================

  function generateBoard() {
    do {
      board = [];

      for (let i = 0; i < 64; i++) {
        let block;

        do {
          block = createBlock(i);
        } while (
          (
            i % N >= 2 &&
            board[i - 1].c === block.c &&
            board[i - 2].c === block.c
          ) ||
          (
            i >= 16 &&
            board[i - N].c === block.c &&
            board[i - N * 2].c === block.c
          )
        );

        board.push(block);
      }
    } while (!findMove());

    board.forEach((block, i) => {
      block.y -= 120 + Math.floor(i / N) * 12;
    });
  }

  // ========================================
  // SAVE SYSTEM
  // ========================================

  function save() {
    best = Math.max(best, score);

    try {
      localStorage.setItem(
        "colorblockBest",
        String(best)
      );
    } catch (e) {}

    updateScore(score);

    const highScore = document.querySelector(
      '.high-score[data-game="colorblock"]'
    );

    if (highScore) {
      highScore.textContent = best;
    }
  }

  function reset() {
    epoch++;

    selected = -1;
    hint = [];
    particles = [];
    floating = [];

    score = 0;
    moves = 30;
    chain = 0;

    busy = false;
    ended = false;

    status = "Match three or more blocks";

    generateBoard();

    updateScore(score);
    setInstructions(status);
  }

  // ========================================
  // DRAWING UTILITIES
  // ========================================

  function rounded(x, y, w, h, r = 12) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
  }

  function rect(x, y, w, h, color, r = 12) {
    rounded(x, y, w, h, r);
    ctx.fillStyle = color;
    ctx.fill();
  }

  function text(
    value, x, y,
    size = 16,
    color = "#ffffff",
    weight = 700
  ) {
    ctx.font =
      `${weight} ${size}px system-ui`;

    ctx.fillStyle = color;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    ctx.fillText(value, x, y);
  }

  function gradient(x, y, w, h, colors) {
    const g = ctx.createLinearGradient(
      x, y, x + w, y + h
    );

    colors.forEach((c, i) => {
      g.addColorStop(
        i / (colors.length - 1),
        c
      );
    });

    return g;
  }

  // ========================================
  // PARTICLE EFFECTS
  // ========================================

  function explode(block) {
    for (let i = 0; i < 15; i++) {
      const angle = random(0, Math.PI * 2);
      const speed = random(60, 210);

      particles.push({
        x: block.x,
        y: block.y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: random(0.35, 0.8),
        max: 0.8,
        size: random(2, 6),
        color: PALETTE[block.c][0],
        rotation: random(0, 6)
      });
    }
  }

  function floatScore(value, x, y) {
    floating.push({
      text: "+" + value,
      x,
      y,
      life: 1
    });
  }

  function updateEffects(dt) {
    particles.forEach(p => {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 200 * dt;
      p.life -= dt;
      p.rotation += dt * 5;
    });

    particles = particles.filter(
      p => p.life > 0
    );

    floating.forEach(p => {
      p.y -= dt * 40;
      p.life -= dt;
    });

    floating = floating.filter(
      p => p.life > 0
    );
  }

  function drawEffects() {
    particles.forEach(p => {
      ctx.save();

      ctx.globalAlpha =
        Math.min(1, p.life / p.max);

      ctx.translate(p.x, p.y);
      ctx.rotate(p.rotation);

      ctx.fillStyle = p.color;

      ctx.fillRect(
        -p.size / 2,
        -p.size / 2,
        p.size,
        p.size
      );

      ctx.restore();
    });

    floating.forEach(p => {
      ctx.save();

      ctx.globalAlpha = Math.min(1, p.life * 2);
      ctx.shadowColor = "#ffdf70";
      ctx.shadowBlur = 12;

      text(
        p.text,
        p.x,
        p.y,
        22,
        "#fff2a8",
        900
      );

      ctx.restore();
    });
  }

  // ========================================
  // ORIGINAL BLOCK SHAPES
  // ========================================

  function blockShape(color, size) {
    const r = size / 2;

    ctx.beginPath();

    if (color === 0) {
      // Rounded red block.
      ctx.roundRect(
        -r, -r, size, size, 12
      );

    } else if (color === 1) {
      // Blue diamond.
      ctx.moveTo(0, -r);
      ctx.lineTo(r, 0);
      ctx.lineTo(0, r);
      ctx.lineTo(-r, 0);
      ctx.closePath();

    } else if (color === 2) {
      // Purple hexagon.
      for (let i = 0; i < 6; i++) {
        const a = i * Math.PI / 3;

        const x = Math.cos(a) * r;
        const y = Math.sin(a) * r;

        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }

      ctx.closePath();

    } else if (color === 3) {
      // Orange capsule.
      ctx.roundRect(
        -r * 0.8,
        -r,
        size * 0.8,
        size,
        20
      );

    } else if (color === 4) {
      // Green circular gem.
      ctx.arc(0, 0, r, 0, Math.PI * 2);

    } else {
      // Yellow star.
      for (let i = 0; i < 10; i++) {
        const a =
          i * Math.PI / 5 - Math.PI / 2;

        const radius =
          i % 2 === 0 ? r : r * 0.58;

        const x = Math.cos(a) * radius;
        const y = Math.sin(a) * radius;

        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }

      ctx.closePath();
    }
  }

  function drawBlock(block, i, time) {
    const size = SIZE - 13;

    ctx.save();

    ctx.translate(block.x, block.y);
    ctx.scale(block.scale, block.scale);
    ctx.globalAlpha = block.alpha;

    if (selected === i || hint.includes(i)) {
      const pulse =
        0.6 + Math.sin(time * 0.008) * 0.25;

      ctx.save();

      ctx.shadowColor = "#ffffff";
      ctx.shadowBlur = 16;
      ctx.globalAlpha = pulse;

      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 2.5;

      rounded(
        -SIZE / 2 + 2,
        -SIZE / 2 + 2,
        SIZE - 4,
        SIZE - 4,
        13
      );

      ctx.stroke();
      ctx.restore();
    }

    // Soft three-dimensional shadow.

    ctx.save();

    ctx.translate(0, 4);
    ctx.shadowColor = "#00000088";
    ctx.shadowBlur = 8;

    blockShape(block.c, size);

    ctx.fillStyle = PALETTE[block.c][2];
    ctx.fill();

    ctx.restore();

    // Main glossy surface.

    blockShape(block.c, size);

    const g = ctx.createLinearGradient(
      -size / 2,
      -size / 2,
      size / 2,
      size / 2
    );

    g.addColorStop(0, PALETTE[block.c][0]);
    g.addColorStop(0.45, PALETTE[block.c][1]);
    g.addColorStop(1, PALETTE[block.c][2]);

    ctx.fillStyle = g;
    ctx.fill();

    ctx.strokeStyle = "#ffffff55";
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // Glossy reflection clipped to the shape.

    ctx.save();

    blockShape(block.c, size);
    ctx.clip();

    const shine = ctx.createLinearGradient(
      0, -size / 2,
      0, size / 2
    );

    shine.addColorStop(0, "#ffffff88");
    shine.addColorStop(0.45, "#ffffff08");
    shine.addColorStop(1, "#ffffff00");

    ctx.fillStyle = shine;

    ctx.fillRect(
      -size / 2,
      -size / 2,
      size,
      size * 0.5
    );

    ctx.restore();

    // Special block symbols.

    if (block.p) {
      const symbols = {
        row: "↔",
        col: "↕",
        burst: "✦",
        rainbow: "★"
      };

      if (block.p === "rainbow") {
        const hue = (time * 0.12) % 360;

        ctx.shadowColor =
          `hsl(${hue},100%,65%)`;

        ctx.shadowBlur = 20;
      } else {
        ctx.shadowColor = "#00000088";
        ctx.shadowBlur = 5;
      }

      text(
        symbols[block.p],
        0, 0,
        29,
        "#ffffff",
        900
      );
    }

    ctx.restore();
  }

  // ========================================
  // INTERFACE
  // ========================================

  function drawButton(
    label, x, y, w, h, action, color
  ) {
    rect(
      x, y, w, h,
      gradient(x, y, 0, h, [
        color,
        "#25213f"
      ]),
      10
    );

    ctx.strokeStyle = "#ffffff25";
    ctx.lineWidth = 1;

    rounded(x, y, w, h, 10);
    ctx.stroke();

    text(
      label,
      x + w / 2,
      y + h / 2,
      13
    );

    buttons.push({
      x, y, w, h, action
    });
  }

  function drawStat(label, value, x, w) {
    rect(
      x, 49, w, 47,
      "#ffffff0c",
      12
    );

    text(
      label,
      x + w / 2,
      60,
      10,
      "#b8b2d9"
    );

    text(
      value,
      x + w / 2,
      79,
      20,
      "#ffffff",
      900
    );
  }

  function drawBackground(time) {
    ctx.fillStyle = gradient(
      0, 0, 600, 600,
      [
        "#111126",
        "#221638",
        "#10192d"
      ]
    );

    ctx.fillRect(0, 0, 600, 600);

    // Ambient background lights.

    for (let i = 0; i < 5; i++) {
      const x =
        100 + Math.sin(time * 0.0003 + i) * 180
        + i * 90;

      const y =
        150 + Math.cos(time * 0.0004 + i) * 170
        + i * 40;

      const g = ctx.createRadialGradient(
        x, y, 0,
        x, y, 150
      );

      g.addColorStop(
        0,
        i % 2
          ? "#8e4bff12"
          : "#28bfff12"
      );

      g.addColorStop(1, "#00000000");

      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 600, 600);
    }
  }

  function draw(time) {
    buttons = [];

    drawBackground(time);

    // Title.

    ctx.save();

    ctx.shadowColor = "#ba65ff";
    ctx.shadowBlur = 16;

    text(
      "COLORBLOCK",
      300, 25, 29,
      "#f2c8ff", 900
    );

    ctx.restore();

    // Score cards.

    drawStat(
      endless ? "MODE" : "LEVEL",
      endless ? "ENDLESS" : level,
      15, 132
    );

    drawStat("SCORE", score, 157, 132);

    drawStat(
      endless ? "BEST" : "GOAL",
      endless ? best : goal(),
      299, 132
    );

    drawStat(
      "MOVES",
      endless ? "∞" : moves,
      441, 144
    );

    // Board frame.

    ctx.save();

    ctx.shadowColor = "#00000088";
    ctx.shadowBlur = 20;

    rect(
      BX - 8,
      BY - 8,
      N * SIZE + 16,
      N * SIZE + 16,
      "#211b38",
      20
    );

    ctx.restore();

    ctx.strokeStyle = "#a88bff44";
    ctx.lineWidth = 2;

    rounded(
      BX - 8,
      BY - 8,
      N * SIZE + 16,
      N * SIZE + 16,
      20
    );

    ctx.stroke();

    // Board tiles.

    for (let i = 0; i < 64; i++) {
      const p = position(i);

      rect(
        p.x - SIZE / 2 + 2,
        p.y - SIZE / 2 + 2,
        SIZE - 4,
        SIZE - 4,
        (
          (i % N + Math.floor(i / N)) % 2
            ? "#302745"
            : "#382e50"
        ),
        10
      );
    }

    // Animated blocks clipped to the board.

    ctx.save();

    rounded(
      BX,
      BY,
      N * SIZE,
      N * SIZE,
      12
    );

    ctx.clip();

    board.forEach((block, i) => {
      if (block) drawBlock(block, i, time);
    });

    ctx.restore();

    drawEffects();

    // Status and cascade effects.

    text(
      status,
      300,
      565,
      13,
      "#dcd3ff"
    );

    drawButton(
      "HINT",
      15, 576, 100, 21,
      showHint,
      "#6651b9"
    );

    drawButton(
      endless ? "LEVEL MODE" : "ENDLESS",
      125, 576, 110, 21,
      toggleEndless,
      "#376da0"
    );

    drawButton(
      "RESTART",
      475, 576, 110, 21,
      reset,
      "#984d77"
    );

    if (chain > 1 && busy) {
      ctx.save();

      ctx.shadowColor = "#ffbb33";
      ctx.shadowBlur = 20;

      text(
        `COMBO ×${chain}`,
        350, 587,
        16,
        "#ffe28a",
        900
      );

      ctx.restore();
    }

    if (ended) {
      drawEndScreen();
    }
  }

  // ========================================
  // LEVEL COMPLETION SCREEN
  // ========================================

  function drawEndScreen() {
    const won = score >= goal();

    rect(
      0, 0, 600, 600,
      "#080612bb",
      0
    );

    ctx.save();

    ctx.shadowColor =
      won ? "#76ffb4" : "#b68cff";

    ctx.shadowBlur = 28;

    rect(
      70, 150, 460, 300,
      gradient(
        70, 150, 460, 300,
        ["#30244f", "#171b35"]
      ),
      24
    );

    ctx.restore();

    text(
      won ? "★ LEVEL COMPLETE ★" : "OUT OF MOVES",
      300, 195,
      26,
      won ? "#a1ffd0" : "#ffb6cf",
      900
    );

    text("FINAL SCORE", 300, 240, 13, "#c8bfdf");

    text(score, 300, 277, 38, "#ffffff", 900);

    text(
      `Best score: ${best}`,
      300, 318, 15, "#d1c7f5"
    );

    buttons = [];

    drawButton(
      won && level < 50
        ? "NEXT LEVEL"
        : "PLAY AGAIN",
      140, 355, 320, 50,
      () => {
        if (won) {
          level = Math.min(50, level + 1);
        }

        reset();
      },
      won ? "#249b73" : "#7451b5"
    );
  }

  // ========================================
  // SMOOTH ANIMATION LOOP
  // ========================================

  function loop(time) {
    if (!active) return;

    const dt = Math.min(
      (time - previousTime) / 1000 || 0.016,
      0.05
    );

    previousTime = time;

    // Frame-rate-independent interpolation.

    const smooth =
      1 - Math.exp(-17 * dt);

    board.forEach(block => {
      if (!block) return;

      block.x +=
        (block.tx - block.x) * smooth;

      block.y +=
        (block.ty - block.y) * smooth;

      if (Math.abs(block.tx - block.x) < 0.1) {
        block.x = block.tx;
      }

      if (Math.abs(block.ty - block.y) < 0.1) {
        block.y = block.ty;
      }
    });

    updateEffects(dt);
    draw(time);

    frame = requestAnimationFrame(loop);
  }

  // ========================================
  // SPECIAL BLOCK CREATION
  // ========================================

  function collectMatches(
    groups,
    extra = [],
    preferred = -1
  ) {
    const hit = new Set(extra);
    const special = new Map();

    for (const group of groups) {
      group.ids.forEach(i => hit.add(i));

      if (group.ids.length >= 4) {
        const i = group.ids.includes(preferred)
          ? preferred
          : group.ids[
              Math.floor(group.ids.length / 2)
            ];

        special.set(
          i,
          group.ids.length >= 5
            ? "rainbow"
            : group.axis ? "col" : "row"
        );
      }
    }

    // T-shaped and L-shaped matches.

    for (let a = 0; a < groups.length; a++) {
      for (let b = a + 1; b < groups.length; b++) {
        if (groups[a].axis === groups[b].axis) {
          continue;
        }

        for (const i of groups[a].ids) {
          if (groups[b].ids.includes(i)) {
            if (special.get(i) !== "rainbow") {
              special.set(i, "burst");
            }
          }
        }
      }
    }

    // Chain activation of existing special blocks.

    for (const i of hit) {
      const block = board[i];

      if (!block) continue;

      if (block.p === "row") {
        for (let k = 0; k < N; k++) {
          hit.add(
            Math.floor(i / N) * N + k
          );
        }
      }

      if (block.p === "col") {
        for (let k = 0; k < N; k++) {
          hit.add(i % N + k * N);
        }
      }

      if (block.p === "burst") {
        const r = Math.floor(i / N);
        const c = i % N;

        for (
          let y = Math.max(0, r - 1);
          y <= Math.min(7, r + 1);
          y++
        ) {
          for (
            let x = Math.max(0, c - 1);
            x <= Math.min(7, c + 1);
            x++
          ) {
            hit.add(y * N + x);
          }
        }
      }

      if (block.p === "rainbow") {
        board.forEach((v, k) => {
          if (v?.c === block.c) hit.add(k);
        });
      }
    }

    return { hit, special };
  }

  // ========================================
  // ANIMATED CLEARING
  // ========================================

  async function clearBlocks(
    groups,
    extra,
    preferred,
    token
  ) {
    const { hit, special } =
      collectMatches(
        groups,
        extra,
        preferred
      );

    const removed = [];

    for (const i of hit) {
      const block = board[i];

      if (!block) continue;

      if (special.has(i) && !block.p) {
        block.p = special.get(i);

        explode(block);
      } else {
        removed.push(i);

        explode(block);
      }
    }

    const start = performance.now();

    // Smooth shrink and fade animation.

    while (true) {
      if (token !== epoch) return false;

      const progress = Math.min(
        1,
        (performance.now() - start) / 180
      );

      for (const i of removed) {
        if (!board[i]) continue;

        board[i].scale =
          1 - ease(progress) * 0.95;

        board[i].alpha = 1 - progress;
      }

      if (progress >= 1) break;

      await wait(16);
    }

    for (const i of removed) {
      board[i] = null;
    }

    const gained = hit.size * 10 * chain;

    score += gained;

    floatScore(gained, 300, 300);
    save();

    return true;
  }

  // ========================================
  // ANIMATED GRAVITY
  // ========================================

  function gravity() {
    for (let c = 0; c < N; c++) {
      let write = N - 1;

      for (let r = N - 1; r >= 0; r--) {
        const block = board[r * N + c];

        if (block) {
          board[write * N + c] = block;
          write--;
        }
      }

      let offset = 0;

      while (write >= 0) {
        const i = write * N + c;

        board[i] = createBlock(
          i,
          BY - SIZE * (++offset)
        );

        write--;
      }
    }

    updateTargets();
  }

  // ========================================
  // SWAPPING AND CASCADES
  // ========================================

  async function play(a, b) {
    if (
      busy ||
      ended ||
      !adjacent(a, b)
    ) return;

    busy = true;
    selected = -1;
    hint = [];
    chain = 1;

    const token = epoch;

    const first = board[a];
    const second = board[b];

    swap(a, b);
    updateTargets();

    // Allow blocks to slide into position.

    await wait(230);

    if (token !== epoch) return;

    let groups = findMatches();
    let extra = [];

    // Rainbow block activation.

    if (
      first.p === "rainbow" ||
      second.p === "rainbow"
    ) {
      if (
        first.p === "rainbow" &&
        second.p === "rainbow"
      ) {
        extra = board.map((_, i) => i);
      } else {
        const color =
          first.p === "rainbow"
            ? second.c
            : first.c;

        extra = board
          .map((v, i) =>
            v.c === color ||
            i === a ||
            i === b
              ? i : -1
          )
          .filter(i => i >= 0);
      }
    }

    // Invalid swaps slide back.

    if (!groups.length && !extra.length) {
      swap(a, b);
      updateTargets();

      status = "No match — try again";

      await wait(230);

      if (token !== epoch) return;

      busy = false;
      chain = 0;

      return;
    }

    if (!endless) moves--;

    // Process all cascade matches.

    while (groups.length || extra.length) {
      status =
        chain > 1
          ? `Amazing cascade ×${chain}!`
          : "Nice match!";

      const completed = await clearBlocks(
        groups,
        extra,
        b,
        token
      );

      if (!completed || token !== epoch) {
        return;
      }

      gravity();

      await wait(320);

      if (token !== epoch) return;

      groups = findMatches();
      extra = [];

      if (groups.length) chain++;
    }

    // End of level.

    if (
      !endless &&
      (score >= goal() || moves <= 0)
    ) {
      ended = true;

      if (score >= goal()) {
        try {
          localStorage.setItem(
            "colorblockLevel",
            String(Math.min(50, level + 1))
          );
        } catch (e) {}
      }

      setInstructions(
        score >= goal()
          ? "Level completed!"
          : "Out of moves."
      );

    } else if (!findMove()) {
      generateBoard();

      status = "Board reshuffled";

    } else {
      status =
        chain > 1
          ? `Great combo ×${chain}!`
          : "Match three or more blocks";
    }

    busy = false;
    chain = 0;
  }

  // ========================================
  // HINT AND ENDLESS MODE
  // ========================================

  function showHint() {
    if (busy || ended) return;

    hint = findMove() || [];

    if (hint.length) {
      status = "Swap the two glowing blocks";
    }
  }

  function toggleEndless() {
    endless = !endless;
    reset();
  }

  // ========================================
  // MOUSE, TOUCH AND SWIPE CONTROLS
  // ========================================

  function coordinates(e) {
    const r = canvas.getBoundingClientRect();

    return {
      x: (e.clientX - r.left) *
        canvas.width / r.width,

      y: (e.clientY - r.top) *
        canvas.height / r.height
    };
  }

  function cellAt(x, y) {
    if (
      x < BX ||
      y < BY ||
      x >= BX + N * SIZE ||
      y >= BY + N * SIZE
    ) return -1;

    return (
      Math.floor((y - BY) / SIZE) * N +
      Math.floor((x - BX) / SIZE)
    );
  }

  function pointerDown(e) {
    if (!active) return;

    const p = coordinates(e);

    const button = buttons.find(b =>
      p.x >= b.x &&
      p.x <= b.x + b.w &&
      p.y >= b.y &&
      p.y <= b.y + b.h
    );

    if (button) {
      button.action();
      return;
    }

    if (busy || ended) return;

    const i = cellAt(p.x, p.y);

    if (i < 0) return;

    down = {
      x: p.x,
      y: p.y,
      i
    };

    try {
      canvas.setPointerCapture(e.pointerId);
    } catch (error) {}
  }

  function pointerUp(e) {
    if (!down) return;

    const start = down;

    down = null;

    if (!active || busy || ended) return;

    const p = coordinates(e);

    const dx = p.x - start.x;
    const dy = p.y - start.y;

    // Drag or swipe.

    if (Math.max(
      Math.abs(dx),
      Math.abs(dy)
    ) > 18) {
      let next = start.i;

      if (Math.abs(dx) > Math.abs(dy)) {
        next += dx > 0 ? 1 : -1;
      } else {
        next += dy > 0 ? N : -N;
      }

      if (
        next >= 0 &&
        next < 64 &&
        adjacent(start.i, next)
      ) {
        play(start.i, next);
      }

      return;
    }

    // Click or tap selection.

    const i = start.i;

    hint = [];

    if (selected === -1) {
      selected = i;

    } else if (selected === i) {
      selected = -1;

    } else if (adjacent(selected, i)) {
      play(selected, i);

    } else {
      selected = i;
    }
  }

  function pointerCancel() {
    down = null;
  }

  function key(e) {
    if (!active) return;

    const k = e.key.toLowerCase();

    if (k === "h") showHint();
    if (k === "e") toggleEndless();
    if (k === "r") reset();
  }

  // ========================================
  // PIXEL HUB REGISTRATION
  // ========================================

  let oldTouchAction = "";

  registerGame("colorblock", {
    start() {
      active = true;

      oldTouchAction = canvas.style.touchAction;
      canvas.style.touchAction = "none";

      canvas.addEventListener(
        "pointerdown",
        pointerDown
      );

      canvas.addEventListener(
        "pointerup",
        pointerUp
      );

      canvas.addEventListener(
        "pointercancel",
        pointerCancel
      );

      window.addEventListener(
        "keydown",
        key
      );

      reset();

      setInstructions(
        "ColorBlock V2: Click, tap or swipe " +
        "adjacent blocks. H: Hint. " +
        "E: Endless. R: Restart."
      );

      previousTime = performance.now();

      cancelAnimationFrame(frame);

      frame = requestAnimationFrame(loop);
    },

    stop() {
      active = false;
      epoch++;

      down = null;

      cancelAnimationFrame(frame);

      canvas.style.touchAction = oldTouchAction;

      canvas.removeEventListener(
        "pointerdown",
        pointerDown
      );

      canvas.removeEventListener(
        "pointerup",
        pointerUp
      );

      canvas.removeEventListener(
        "pointercancel",
        pointerCancel
      );

      window.removeEventListener(
        "keydown",
        key
      );
    }
  });

})();
