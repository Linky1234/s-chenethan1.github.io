
(function () {
  "use strict";

  const {
    canvas, ctx, registerGame,
    updateScore, setInstructions
  } = window.PixelArcade;

  const suits = ["♠", "♥", "♦", "♣"];
  const names = [
    "High Card", "Pair", "Two Pair",
    "Three of a Kind", "Straight", "Flush",
    "Full House", "Four of a Kind",
    "Straight Flush"
  ];

  let active = false;
  let players = [];
  let community = [];
  let stage = 0;
  let score = 100;
  let attempts = 5;
  let round = 0;
  let message = "";
  let finished = false;
  let buttons = [];
  let best = 100;

  try {
    best = Number(
      localStorage.getItem("pixelPokerV2Best") || 100
    );
  } catch {}

  function deck() {
    const cards = [];

    for (const suit of suits) {
      for (let value = 2; value <= 14; value++) {
        cards.push({ value, suit });
      }
    }

    for (let i = cards.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [cards[i], cards[j]] = [cards[j], cards[i]];
    }

    return cards;
  }

  function rank(card) {
    return ({
      11: "J", 12: "Q",
      13: "K", 14: "A"
    })[card.value] || String(card.value);
  }

  function compare(a, b) {
    for (let i = 0; i < Math.max(a.length, b.length); i++) {
      const difference = (a[i] || 0) - (b[i] || 0);
      if (difference) return Math.sign(difference);
    }
    return 0;
  }

  function evaluate(cards) {
    const values = cards.map(c => c.value)
      .sort((a, b) => b - a);

    const counts = {};

    values.forEach(v => {
      counts[v] = (counts[v] || 0) + 1;
    });

    const groups = Object.entries(counts)
      .map(([v, n]) => [Number(v), n])
      .sort((a, b) => b[1] - a[1] || b[0] - a[0]);

    const flush = cards.every(c => c.suit === cards[0].suit);
    const unique = [...new Set(values)];

    let straight = 0;

    if (unique.length === 5) {
      if (unique[0] - unique[4] === 4) {
        straight = unique[0];
      } else if (unique.join(",") === "14,5,4,3,2") {
        straight = 5;
      }
    }

    if (flush && straight) return [8, straight];
    if (groups[0][1] === 4) {
      return [7, groups[0][0], groups[1][0]];
    }
    if (groups[0][1] === 3 && groups[1][1] === 2) {
      return [6, groups[0][0], groups[1][0]];
    }
    if (flush) return [5, ...values];
    if (straight) return [4, straight];
    if (groups[0][1] === 3) {
      return [3, ...groups.map(g => g[0])];
    }
    if (groups[0][1] === 2 && groups[1][1] === 2) {
      return [2, ...groups.map(g => g[0])];
    }
    if (groups[0][1] === 2) {
      return [1, ...groups.map(g => g[0])];
    }

    return [0, ...values];
  }

  function bestHand(cards) {
    let result = [-1];

    function combinations(start, chosen) {
      if (chosen.length === 5) {
        const current = evaluate(chosen);
        if (compare(current, result) > 0) {
          result = current;
        }
        return;
      }

      for (let i = start; i < cards.length; i++) {
        combinations(i + 1, [...chosen, cards[i]]);
      }
    }

    combinations(0, []);
    return result;
  }

  function handName(result) {
    if (result[0] === 8 && result[1] === 14) {
      return "Royal Flush";
    }
    return names[result[0]] || "";
  }

  function newRound() {
    if (attempts <= 0) return;

    const cards = deck();

    players = ["You", "Nova", "Atlas", "Echo"]
      .map(name => ({
        name,
        cards: [cards.pop(), cards.pop()],
        result: null
      }));

    community = Array.from(
      { length: 5 }, () => cards.pop()
    );

    stage = 0;
    finished = false;
    round++;

    message = "Your cards have been dealt.";
    setInstructions(message);
    draw();
  }

  function advance() {
    if (finished) return;

    stage++;

    if (stage === 1) {
      message = "Flop: three community cards.";
    } else if (stage === 2) {
      message = "Turn: fourth community card.";
    } else if (stage === 3) {
      message = "River: final community card.";
    } else {
      showdown();
      return;
    }

    setInstructions(message);
    draw();
  }

  function showdown() {
    stage = 4;
    finished = true;

    players.forEach(player => {
      player.result = bestHand([
        ...player.cards,
        ...community
      ]);
    });

    let strongest = players[0].result;

    players.forEach(player => {
      if (compare(player.result, strongest) > 0) {
        strongest = player.result;
      }
    });

    const winners = players.filter(
      p => compare(p.result, strongest) === 0
    );

    if (winners.includes(players[0])) {
      score += 10;
      message = winners.length > 1
        ? "Shared victory! +10 points"
        : "You win! +10 points";
    } else {
      attempts--;
      message = winners.map(p => p.name).join(" & ")
        + " wins.";
    }

    best = Math.max(best, score);

    try {
      localStorage.setItem(
        "pixelPokerV2Best", String(best)
      );
    } catch {}

    updateScore(score);

    setInstructions(
      message + " Your hand: " +
      handName(players[0].result)
    );

    draw();
  }

  function fold() {
    if (finished) return;

    finished = true;
    attempts--;
    message = "Round skipped.";

    setInstructions(message);
    draw();
  }

  function reset() {
    score = 100;
    attempts = 5;
    round = 0;

    updateScore(score);
    newRound();
  }

  function rect(x, y, w, h, color, radius = 8) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, radius);
    ctx.fill();
  }

  function text(value, x, y, size = 16,
                color = "#ffffff", bold = false) {
    ctx.fillStyle = color;
    ctx.font = `${bold ? "bold" : "normal"} ${size}px system-ui`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(value, x, y);
  }

  function card(c, x, y, hidden = false, w = 52, h = 72) {
    rect(x + 2, y + 3, w, h, "#071612");

    rect(x, y, w, h,
      hidden ? "#293c75" : "#f8fafc", 5);

    if (hidden) {
      ctx.strokeStyle = "#8199d9";
      ctx.strokeRect(x + 6, y + 6, w - 12, h - 12);
      text("PH", x + w / 2, y + h / 2,
        15, "#c4d3ff", true);
      return;
    }

    const color = ["♥", "♦"].includes(c.suit)
      ? "#dc354f" : "#18202c";

    text(rank(c), x + 13, y + 13, 15, color, true);
    text(c.suit, x + w / 2, y + h / 2 + 5, 28, color);
  }

  function button(label, x, y, w, h, color, action) {
    rect(x, y, w, h, color);
    text(label, x + w / 2, y + h / 2,
      14, "#ffffff", true);

    buttons.push({ x, y, w, h, action });
  }

  function drawPlayer(index, x, y) {
    const player = players[index];
    const hidden = index !== 0 && stage !== 4;

    text(player.name, x + 57, y - 15,
      15, "#ffffff", true);

    card(player.cards[0], x, y, hidden);
    card(player.cards[1], x + 60, y, hidden);

    if (player.result) {
      text(handName(player.result),
        x + 57, y + 86, 12, "#a6f4d0");
    }
  }

  function draw() {
    if (!active) return;

    buttons = [];
    ctx.save();

    ctx.fillStyle = "#080812";
    ctx.fillRect(0, 0, 600, 600);

    rect(12, 12, 576, 576, "#12221f", 24);

    text("PIXEL POKER", 300, 35,
      27, "#69f7ff", true);

    text(`Score: ${score}    Best: ${best}`,
      300, 66, 17, "#ffd75e", true);

    text(`Round ${round}  |  Attempts: ${attempts}`,
      300, 91, 14, "#b9d9ce");

    ctx.beginPath();
    ctx.ellipse(300, 294, 278, 191,
      0, 0, Math.PI * 2);
    ctx.fillStyle = "#16513d";
    ctx.fill();
    ctx.strokeStyle = "#427f68";
    ctx.lineWidth = 7;
    ctx.stroke();

    drawPlayer(1, 244, 130);
    drawPlayer(2, 32, 235);
    drawPlayer(3, 456, 235);
    drawPlayer(0, 244, 375);

    const revealed = [0, 3, 4, 5, 5][stage];

    text("COMMUNITY CARDS", 300, 246,
      12, "#b9d9ce", true);

    for (let i = 0; i < 5; i++) {
      const x = 151 + i * 61;

      if (i < revealed) {
        card(community[i], x, 265);
      } else {
        rect(x, 265, 52, 72, "#10392c");
        ctx.strokeStyle = "#4b806c";
        ctx.lineWidth = 1;
        ctx.strokeRect(x, 265, 52, 72);
      }
    }

    text(message, 300, 488, 16,
      "#ffd75e", true);

    if (attempts <= 0) {
      text("Session complete", 300, 516,
        18, "#ffffff", true);
    } else if (finished) {
      button("Next Hand", 170, 522, 260, 36,
        "#287c64", newRound);
    } else {
      const labels = [
        "Reveal Flop", "Reveal Turn",
        "Reveal River", "Showdown"
      ];

      button(labels[stage], 65, 522, 225, 36,
        "#287c64", advance);

      button("Fold", 310, 522, 225, 36,
        "#70505a", fold);
    }

    button("Reset Game", 230, 563, 140, 22,
      "#354359", reset);

    ctx.restore();
  }

  function pointer(event) {
    if (!active) return;

    const bounds = canvas.getBoundingClientRect();

    const x = (event.clientX - bounds.left)
      * canvas.width / bounds.width;

    const y = (event.clientY - bounds.top)
      * canvas.height / bounds.height;

    const target = buttons.find(b =>
      x >= b.x && x <= b.x + b.w &&
      y >= b.y && y <= b.y + b.h
    );

    if (target) target.action();
  }

  registerGame("poker", {
    start() {
      active = true;
      canvas.addEventListener("pointerdown", pointer);
      reset();
    },

    stop() {
      active = false;
      canvas.removeEventListener("pointerdown", pointer);
    }
  });

})();
