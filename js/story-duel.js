// story-duel.js - "Parrot Annihilation Protocol": cold open, Greg taunt arc,
// best-of-3 match framing vs bot, garbage edge flash, shake/sound helpers.
"use strict";
(function () {
  var LS_WINS = "td_greg_wins"; // cumulative bot-mode round wins (taunt tier)

  function getWins() { try { return parseInt(localStorage.getItem(LS_WINS), 10) || 0; } catch (e) { return 0; } }
  function addWin() { try { localStorage.setItem(LS_WINS, String(getWins() + 1)); } catch (e) {} }

  var COLD_SLIDES = [
    { title: "PARROT ANNIHILATION PROTOCOL", body: "The parrot commentator has been banned from 41 tournaments. Forty-one. Today he returns. He is here for revenge." },
    { title: "YOUR OPPONENT: GREG FROM ACCOUNTING", body: "He files your expense reports by day. He dumps garbage rows by night. He has never once apologized for Q2." },
    { title: "BEST OF THREE", body: "First to two round wins takes the match. The parrot commentates. Nobody asked him to." }
  ];
  var PRE_TAUNT = [
    "GREG: I reconciled the books. Now I will reconcile YOU.",
    "GREG: Your hard drops are flagged as inappropriate expenses.",
    "GREG: I did my taxes in an hour. You cannot clear two lines."
  ];
  var POST_WIN_SMUG = [
    "GREG: Beginner's luck. I am filing an appeal.",
    "GREG: My spreadsheet says you should have lost that.",
    "GREG: One round. ONE. The parrot is worse company than you."
  ];
  var POST_RESPECT = [
    "GREG: Fine. Your stacking is... adequate. Do not tell HR.",
    "GREG: Three wins? I am moving you to the good org chart.",
    "GREG: I respect you now. This is coming out of my lunch break."
  ];
  var POST_LOSE = [
    "GREG: That is going in your performance review.",
    "GREG: I billed this hour as 'team building'.",
    "GREG: The parrot and I agree on one thing: not you."
  ];

  var coldShown = false;
  function coldOpenOnce() {
    if (coldShown || !window.FPS_Story) return;
    coldShown = true;
    FPS_Story.coldOpen(COLD_SLIDES);
  }

  // ---- best-of-3 session state (bot mode only) ----
  var M = null;
  function ensureMatch() {
    if (!M) M = { you: 0, greg: 0, lines: 0, garbage: 0, combo: 0 };
    return M;
  }

  function postLine(playerWon) {
    if (!playerWon) return POST_LOSE[Math.floor(Math.random() * POST_LOSE.length)];
    return getWins() >= 3
      ? POST_RESPECT[Math.floor(Math.random() * POST_RESPECT.length)]
      : POST_WIN_SMUG[Math.floor(Math.random() * POST_WIN_SMUG.length)];
  }

  // Called instead of the default end screen when a bot-mode round finishes.
  function roundEnd(G, winnerSide) {
    var m = ensureMatch();
    var youWon = winnerSide === 'left';
    var you = G.players.left;
    m.lines += you.board.lines;
    m.garbage += you.garbageSent || 0;
    m.combo = Math.max(m.combo, you.maxCombo || 0);
    if (youWon) { m.you++; addWin(); } else { m.greg++; }
    var matchOver = m.you >= 2 || m.greg >= 2;
    var sc = G.scene, cx = W / 2;
    sc.add.rectangle(cx, 360, 1280, 720, 0x000000, 0.74).setDepth(20);
    sc.add.text(cx, 240, (youWon ? 'YOU' : 'GREG FROM ACCOUNTING') + ' TAKE THE ROUND', {
      fontFamily: 'monospace', fontSize: '36px', color: '#ffd166', fontStyle: 'bold'
    }).setOrigin(0.5).setDepth(21);
    sc.add.text(cx, 300, 'MATCH  YOU ' + m.you + ' - ' + m.greg + ' GREG   (first to 2)', {
      fontFamily: 'monospace', fontSize: '22px', color: '#ffffff'
    }).setOrigin(0.5).setDepth(21);
    sc.add.text(cx, 360, postLine(youWon), {
      fontFamily: 'monospace', fontSize: '16px', color: '#7fd48a', wordWrap: { width: 700 }, align: 'center'
    }).setOrigin(0.5).setDepth(21);
    var btn = sc.add.text(cx, 460, matchOver ? '[ MATCH REPORT ]' : '[ NEXT ROUND ]', {
      fontFamily: 'monospace', fontSize: '28px', color: '#ffffff',
      backgroundColor: '#b45de0', padding: { x: 16, y: 8 }
    }).setOrigin(0.5).setDepth(21).setInteractive({ useHandCursor: true });
    btn.on('pointerdown', () => {
      SCENE_REF = null; G = null;
      if (!matchOver) { startMode('bot'); return; }
      showReport(m);
      M = null;
    });
  }

  // Match victory summary reusing the shared report card.
  function showReport(m) {
    var won = m.you > m.greg;
    if (window.FPS_Meta) FPS_Meta.round('tetris-duel', { won: won, score: m.lines });
    var grade = (n, hi, lo) => n >= hi ? 'A' : n >= lo ? 'B' : 'C';
    FPS_Story.reportCard({
      title: won ? 'MATCH VICTORY' : 'MATCH LOST',
      summary: won ? 'Greg from Accounting has updated his records. And his grudge.'
                   : 'Greg from Accounting is adding this to the all-hands deck.',
      stats: [
        { label: 'LINES CLEARED', value: m.lines, grade: grade(m.lines, 12, 5) },
        { label: 'GARBAGE SENT', value: m.garbage, grade: grade(m.garbage, 8, 3) },
        { label: 'MAX COMBO', value: m.combo, grade: grade(m.combo, 4, 2) },
        { label: 'ROUNDS WON', value: m.you + ' - ' + m.greg, grade: won ? 'A' : 'D' }
      ],
      buttonLabel: 'REMATCH',
      onClose: () => startMode('bot')
    });
  }

  // Brief red edge flash on a board that just received garbage.
  function flashEdge(G, side) {
    var p = G.players[side];
    if (!p || !p.view || FPS_Story.reducedMotion()) return;
    var r = G.scene.add.rectangle(
      p.view.x + COLS * CELL / 2, p.view.y + ROWS * CELL / 2,
      COLS * CELL + 10, ROWS * CELL + 10
    ).setStrokeStyle(5, 0xff5555).setDepth(15).setName('garbFlash');
    G.scene.tweens.add({ targets: r, alpha: 0, delay: 260, duration: 380, onComplete: () => r.destroy() });
  }

  // Reduced-motion guard for screenshake.
  function shake(scene, dur, int) {
    if (!FPS_Story.reducedMotion()) scene.cameras.main.shake(dur, int);
  }

  window.Duel_Story = { coldOpenOnce, roundEnd, flashEdge, shake, preLine: () => PRE_TAUNT[Math.floor(Math.random() * PRE_TAUNT.length)] };
})();
