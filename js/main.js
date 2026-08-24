// main.js part 1 - game scene: players, input, gravity loop
const W = 1280, H = 720;
const KEYMAP_LEFT = { left: 'KeyA', right: 'KeyD', down: 'KeyS', rotCW: 'KeyW', rotCCW: 'KeyQ', hold: 'KeyE', hardDrop: 'Space' };
const KEYMAP_RIGHT = { left: 'Left', right: 'Right', down: 'Down', rotCW: 'Up', rotCCW: 'Period', hold: 'Slash', hardDrop: 'NumpadEnter' };

let G = null; // active DuelGame instance

class Player {
  constructor(game, side, opts) {
    this.game = game; this.side = side;
    this.board = new Board(opts.seed);
    const bx = side === 'left' ? 300 : 720;
    this.view = new BoardView(game.scene, bx, 90, opts.label);
    this.isBot = !!opts.isBot;
    this.isRemote = !!opts.isRemote;
    this.keys = opts.keymap || null;
    this.botState = { t: 0 };
    this.repeatTimers = {};
    this.alive = true;
  }

  act(type) {
    const b = this.board;
    if (b.dead) return false;
    let did = false;
    if (type === 'left') did = b.tryMove(-1, 0);
    else if (type === 'right') did = b.tryMove(1, 0);
    else if (type === 'down') { if (b.tryMove(0, 1)) { b.score += 1; did = true; } }
    else if (type === 'rotCW') did = b.rotate(1);
    else if (type === 'rotCCW') did = b.rotate(-1);
    else if (type === 'hold') did = b.holdPiece();
    else if (type === 'drop') {
      const res = b.hardDrop(); did = true;
      this.afterLock(res.cleared);
    }
    if (did && type !== 'down' && type !== 'drop') Sfx.move();
    if (did && (type === 'rotCW' || type === 'rotCCW')) Sfx.rotate();
    return did;
  }

  afterLock(cleared) {
    Sfx.lock();
    Sfx.clear(cleared);
    this.combo = cleared > 0 ? (this.combo || 0) + 1 : 0;
    this.maxCombo = Math.max(this.maxCombo || 0, this.combo);
    if (cleared > 0) {
      const cx = this.view.x + COLS * CELL / 2, cy = this.view.y + ROWS * CELL / 2;
      this.game.floatText(cx, 60,
        ['LINE!', 'DOUBLE!', 'TRIPLE!', 'TETRIS!!'][Math.min(cleared, 4) - 1], cleared >= 4 ? 0xff4488 : 0x88ff88);
      this.game.burst(cx, cy, cleared >= 4 ? 0xff4488 : 0x88ff88);
      if (this.scene) Duel_Story.shake(this.game.scene, 120, 0.004);
      this.game.onLinesCleared(this, cleared);
    }
  }
}

class DuelGame {
  constructor(scene, mode) {
    this.scene = scene;
    this.mode = mode; // 'hotseat' | 'online' | 'bot'
    this.over = false;
    this.players = {};
    this.parrot = new Parrot(scene, W - 190, H - 130);
    if (!scene.textures.exists('px')) {
      const g = scene.make.graphics({ add: false });
      g.fillStyle(0xffffff); g.fillRect(0, 0, 7, 7);
      g.generateTexture('px', 7, 7);
      g.destroy();
    }
    this.tauntTimer = scene.time.addEvent({ delay: 9000, loop: true, callback: () => {
      if (!this.over) this.parrot.say(pickLine(Math.random() < 0.3 ? PARROT_PRAISE : PARROT_LINES));
    }});
  }

  burst(x, y, color) {
    const e = this.scene.add.particles(x, y, 'px', {
      speed: { min: 90, max: 280 }, lifespan: 550, quantity: 16,
      scale: { start: 1.2, end: 0 }, tint: color, emitting: false
    }).setDepth(12);
    e.explode(16);
    this.scene.time.delayedCall(800, () => e.destroy());
  }

  addPlayer(side, opts) { this.players[side] = new Player(this, side, opts); }

  onLinesCleared(p, n) {
    // garbage to opponent: n lines minus 1, min 1 for any clear
    const garbage = Math.max(1, n - 1);
    const foe = p.side === 'left' ? 'right' : 'left';
    p.garbageSent = (p.garbageSent || 0) + garbage;
    this.sendGarbage(foe, garbage);
    Duel_Story.flashEdge(this, foe);
    if (n >= 2) this.parrot.say(pickLine(PARROT_LINES), 2200);
  }

  sendGarbage(side, n) {
    const hole = Math.floor(Math.random() * COLS);
    const target = this.players[side];
    if (!target) return;
    if (this.mode === 'online' && target.isRemote) {
      // target board lives in the rival tab: ship it over the wire
      Net.send({ t: 'garbage', n, hole });
      if (window.Duel_Story) Duel_Story.flashEdge(this, side);
      this.parrot.say('SQUAWK! sending a gift. it is GARBAGE!');
    } else {
      target.board.addGarbage(n, hole);
      Sfx.garbage();
      Duel_Story.shake(this.scene, 150, 0.006);
      this.burst(target.view.x + COLS * CELL / 2, target.view.y + ROWS * CELL / 2, 0xff5555);
      this.gameFloat(target, 'GARBAGE x' + n, 0xff5555);
    }
  }

  gameFloat(p, msg, color) {
    this.floatText(p.view.x + COLS * CELL / 2, p.view.y + ROWS * CELL / 2, msg, color);
  }

  floatText(x, y, msg, color) {
    const t = this.scene.add.text(x, y, msg, {
      fontFamily: 'monospace', fontSize: '22px', color: '#' + color.toString(16).padStart(6, '0'), fontStyle: 'bold'
    }).setOrigin(0.5).setDepth(10);
    this.scene.tweens.add({ targets: t, y: y - 50, alpha: 0, duration: 1100, onComplete: () => t.destroy() });
  }

  update(time, delta) {
    if (this.over) return;
    for (const side of ['left', 'right']) {
      const p = this.players[side];
      if (!p || !p.alive) continue;
      if (p.isRemote) continue;
      const speed = Math.max(140, 800 - p.board.lines * 12);
      if (!p.isBot) {
        p.gravAcc = (p.gravAcc || 0) + delta;
        while (p.gravAcc >= speed) {
          p.gravAcc -= speed;
          const r = p.board.tickGravity();
          if (r === 'locked') Sfx.lock();
          else if (r === 'cleared') p.afterLock(p.board.lastCleared || 1);
          else if (r === 'dead') break;
        }
      } else {
        // bot has no natural gravity: it hovers, plots, then slams
        p.botAcc = (p.botAcc || 0) + delta;
        while (p.botAcc >= 200 && !p.board.dead) {
          p.botAcc -= 200;
          const acts = Bot.step(p.board, p.botState);
          if (acts.includes('drop')) {
            Sfx.lock();
            if (p.board.lines > (p.lastBotLines || 0)) {
              const n = p.board.lines - (p.lastBotLines || 0);
              this.floatText(p.view.x + COLS * CELL / 2, 60, 'BOT LINE x' + n, 0x88ff88);
              this.onLinesCleared(p, n);
            }
            p.lastBotLines = p.board.lines;
          }
        }
      }
      if (p.board.dead && p.alive) this.killPlayer(p);
    }
  }

  killPlayer(p) {
    p.alive = false;
    Sfx.over();
    const foeSide = p.side === 'left' ? 'right' : 'left';
    this.finish(foeSide);
  }

  finish(winnerSide) {
    if (this.over) return;
    this.over = true;
    this.tauntTimer.remove();
    // bot mode: best-of-3 match framing takes over the end screen
    if (this.mode === 'bot' && winnerSide) { Duel_Story.roundEnd(this, winnerSide); return; }
    // net / shared-keyboard modes: record the local (left) board's result
    if (window.FPS_Meta && winnerSide) {
      FPS_Meta.round('tetris-duel',
        { won: winnerSide === 'left', score: this.players.left ? this.players.left.board.lines : null });
    }
    const winnerName = winnerSide ? this.players[winnerSide].view.nameOverride || (winnerSide === 'left' ? 'LEFT PLAYER' : 'RIGHT PLAYER') : 'NOBODY';
    Sfx.win();
    const g = this.scene.add.graphics().setDepth(20).fillStyle(0x000000, 0.72).fillRect(0, 0, W, H);
    this.scene.add.text(W / 2, H / 2 - 70, winnerSide ? winnerName + ' WINS!' : 'DRAW! THE PARROT WINS ACTUALLY', {
      fontFamily: 'monospace', fontSize: '44px', color: '#ffd166', fontStyle: 'bold'
    }).setOrigin(0.5).setDepth(21);
    this.scene.add.text(W / 2, H / 2 - 10, pickLine([
      'the parrot is filing a formal complaint',
      'losers get crumbs. winners get MORE crumbs.',
      'rematch? the parrot demands blood. or crackers.'
    ]), { fontFamily: 'monospace', fontSize: '18px', color: '#7fd48a' }).setOrigin(0.5).setDepth(21);
    const btn = this.scene.add.text(W / 2, H / 2 + 80, '[ RESTART ]', {
      fontFamily: 'monospace', fontSize: '30px', color: '#ffffff', backgroundColor: '#b45de0', padding: { x: 16, y: 8 }
    }).setOrigin(0.5).setDepth(21).setInteractive({ useHandCursor: true });
    btn.on('pointerdown', () => restartGame());
    this.scene.input.keyboard.once('keydown-R', () => restartGame());
    this.scene.add.text(W / 2, H / 2 + 140, 'or press R to rematch', {
      fontFamily: 'monospace', fontSize: '14px', color: '#8888aa'
    }).setOrigin(0.5).setDepth(21);
  }

  renderAll() {
    for (const side of ['left', 'right']) {
      const p = this.players[side];
      if (p) p.view.render(p.board, '', p.isRemote);
    }
  }
}

// ---- keyboard input with DAS-style auto-repeat ----
function handleKeys(scene) {
  const press = {};
  const repeatDelay = 170, repeatRate = 45;
  const onDown = (e) => {
    if (!G || G.over || press[e.code]) return;
    press[e.code] = { t: 0 };
    fireKey(e.code);
  };
  const onUp = (e) => { delete press[e.code]; };
  const onUpdate = (time, delta) => {
    if (!G || G.over) return;
    for (const code in press) {
      const s = press[code];
      s.t += delta;
      while (s.t >= repeatDelay) { s.t -= repeatRate; fireKey(code, true); }
    }
  };
  scene.input.keyboard.on('keydown', onDown);
  scene.input.keyboard.on('keyup', onUp);
  scene.events.on('update', onUpdate);
  scene.events.once('shutdown', () => {
    scene.input.keyboard.off('keydown', onDown);
    scene.input.keyboard.off('keyup', onUp);
    scene.events.off('update', onUpdate);
  });
}

function fireKey(code, isRepeat) {
  for (const side of ['left', 'right']) {
    const p = G.players[side];
    if (!p || !p.keys || p.isBot || p.isRemote || p.board.dead) continue;
    const k = p.keys;
    let act = null;
    if (code === k.left) act = 'left';
    else if (code === k.right) act = 'right';
    else if (code === k.down) act = 'down';
    else if (code === k.rotCW && !isRepeat) act = 'rotCW';
    else if (code === k.rotCCW && !isRepeat) act = 'rotCCW';
    else if (code === k.hold && !isRepeat) act = 'hold';
    else if (code === k.hardDrop && !isRepeat) act = 'drop';
    if (act === 'drop') { const c = p.board.hardDrop(); Sfx.lock(); p.afterLock(c.cleared); }
    else if (act) p.act(act);
  }
}

// ---- online (BroadcastChannel) sync ----
function wireOnline(G) {
  const mySide = Net.side || 'left';
  const foeSide = mySide === 'left' ? 'right' : 'left';
  G.players[mySide].isLocal = true;
  G.players[foeSide].isRemote = true;
  let acc = 0;
  G.scene.events.on('update', (t, d) => {
    if (!G || G.over) return;
    acc += d;
    if (acc > 120) {
      acc = 0;
      const b = G.players[mySide].board;
      Net.send({ t: 'state', grid: b.grid, score: b.score, lines: b.lines });
    }
  });
  Net.gameHandler = (m) => {
    if (!G || G.over) { if (m && m.t === 'dead') showEndScreen(true); return; }
    if (m.t === 'garbage') {
      const me = G.players[mySide];
      me.board.addGarbage(Math.min(4, m.n), m.hole);
      Sfx.garbage();
      Duel_Story.shake(G.scene, 180, 0.008);
      Duel_Story.flashEdge(G, mySide);
      G.burst(me.view.x + COLS * CELL / 2, me.view.y + ROWS * CELL / 2, 0xff5555);
      G.floatText(me.view.x + COLS * CELL / 2, me.view.y + ROWS * CELL / 2, 'GARBAGE x' + m.n, 0xff5555);
      G.parrot.say('SQUAWK! incoming trash from your rival!');
      if (me.board.dead && me.alive) { Net.send({ t: 'dead' }); G.killPlayer(me); }
    } else if (m.t === 'state') {
      const foe = G.players[foeSide];
      foe.board.grid = m.grid;
      foe.board.score = m.score;
      foe.board.lines = m.lines;
    } else if (m.t === 'dead') {
      G.finish(mySide);
    }
  };
  // announce death too
  const origKill = G.killPlayer.bind(G);
  G.killPlayer = (p) => {
    if (G.mode === 'online' && p.side === mySide && !G.over) Net.send({ t: 'dead' });
    origKill(p);
  };
}

// ---- Phaser scenes ----
class MenuScene extends Phaser.Scene {
  constructor() { super('menu'); }
  create() {
    const cx = W / 2;
    Duel_Story.coldOpenOnce();
    this.addSoundToggle();
    this.add.text(cx, 70, 'TETRIS DUEL', { fontFamily: 'monospace', fontSize: '58px', color: '#ffd166', fontStyle: 'bold' }).setOrigin(0.5);
    this.add.text(cx, 125, 'Parrot Annihilation Protocol', { fontFamily: 'monospace', fontSize: '18px', color: '#7fd48a' }).setOrigin(0.5);
    this.parrot = new Parrot(this, 150, H - 140);
    this.time.addEvent({ delay: 4000, loop: true, callback: () => this.parrot.say(pickLine(PARROT_LINES)) });
    this.parrot.say('SQUAWK! pick a mode, featherless one!');
    const modes = [
      ['2P ONE KEYBOARD (WASD vs ARROWS)', () => startMode('hotseat')],
      ['1P VS DUMB BOT (bot is bad on purpose)', () => startMode('bot')],
      ['2P VIA SECOND TAB (zero-backend online)', () => startOnline()]
    ];
    modes.forEach(([label, fn], i) => {
      const btn = this.add.text(cx, 230 + i * 80, label, {
        fontFamily: 'monospace', fontSize: '22px', color: '#ffffff',
        backgroundColor: '#5069e0', padding: { x: 14, y: 10 }
      }).setOrigin(0.5).setInteractive({ useHandCursor: true });
      btn.on('pointerdown', () => { Sfx.init(); Sfx.rotate(); fn(); });
      btn.on('pointerover', () => btn.setBackgroundColor('#b45de0'));
      btn.on('pointerout', () => btn.setBackgroundColor('#5069e0'));
    });
    this.howTo();
  }
  addSoundToggle() {
    const label = () => 'SOUND: ' + (Sfx.muted() ? 'OFF' : 'ON');
    let btn = null;
    const toggle = () => {
      try { localStorage.setItem('td_muted', Sfx.muted() ? '0' : '1'); } catch (e) {}
      if (btn) btn.setText(label());
      Sfx.rotate();
    };
    btn = this.add.text(W - 30, 24, label(), {
      fontFamily: 'monospace', fontSize: '16px', color: '#ffffff',
      backgroundColor: '#333355', padding: { x: 10, y: 6 }
    }).setOrigin(1, 0).setDepth(40).setInteractive({ useHandCursor: true });
    btn.on('pointerdown', toggle);
  }
  howTo() {
    const g = this.add.graphics().setDepth(30).fillStyle(0x000000, 0.85).fillRect(0, 0, W, H).setInteractive(new Phaser.Geom.Rectangle(0, 0, W, H), Phaser.Geom.Rectangle.Contains);
    g.on('pointerdown', () => dismiss());
    const txt = this.add.text(W / 2, H / 2 - 40,
      'HOW TO PLAY\n\n' +
      'Stack tetrominoes. Clear lines. Dump garbage on your rival.\n' +
      'Garbage rows have exactly one hole. Fill it or suffer.\n' +
      'Lose when your stack tops out. The parrot loses respect for you.\n\n' +
      'LEFT PLAYER: A/D move, S soft drop, W rotate, Q rotate back,\nE hold, SPACE hard drop\n\n' +
      'RIGHT PLAYER: arrows move/soft drop/rotate, PERIOD rotate back,\nSLASH hold, ENTER hard drop\n\n' +
      'SECOND TAB MODE: click the online button in both tabs.\nEach tab controls one board via BroadcastChannel sorcery.\n\n' +
      'CLICK ANYWHERE TO START',
      { fontFamily: 'monospace', fontSize: '17px', color: '#ffffff', align: 'center', wordWrap: { width: 900 } }
    ).setOrigin(0.5).setDepth(31);
    const dismiss = () => { g.destroy(); txt.destroy(); };
    this.time.delayedCall(6000, () => { if (txt.active) dismiss(); });
    this.dismissFn = dismiss;
  }
}

let SCENE_REF = null;   // active GameScene instance
let PHASER_GAME = null; // set at boot

function launchGame(data) {
  Net.gameHandler = null;
  const sc = SCENE_REF || (PHASER_GAME && PHASER_GAME.scene.getScene('game'));
  if (sc && sc.scene) sc.scene.start('game', data);
}

function startMode(mode) {
  launchGame({ mode: mode });
}

// global restart used by end screen
function restartGame(mode) {
  if (G && G.mode === 'online') { startOnline(); return; }
  startMode(G ? G.mode : 'hotseat');
}

function startOnline() {
  Sfx.init();
  Net.reset();
  Net.claimSide().then((side) => {
    if (!side) { // BroadcastChannel unsupported: graceful fallback
      startMode('bot');
      return;
    }
    launchGame({ mode: 'online', side: side });
  });
}

class GameScene extends Phaser.Scene {
  constructor() { super('game'); }
  init(data) {
    this.mode = data.mode || 'hotseat';
    this.onlineSide = data.side || 'left';
  }
  create() {
    SCENE_REF = this;
    this.cameras.main.setBackgroundColor('#07070f');
    G = new DuelGame(this, this.mode);
    const seed = Math.floor(Math.random() * 1e9);
    if (this.mode === 'hotseat') {
      G.addPlayer('left', { seed: seed, keymap: KEYMAP_LEFT, label: 'LEFT: WASD + E/Q HOLD + SPACE' });
      G.addPlayer('right', { seed: seed + 1, keymap: KEYMAP_RIGHT, label: 'RIGHT: ARROWS + / HOLD + ENTER' });
      handleKeys(this);
      G.parrot.say('SQUAWK! two humans, one keyboard, zero friendship!');
    } else if (this.mode === 'bot') {
      G.addPlayer('left', { seed: seed, keymap: KEYMAP_LEFT, label: 'YOU: WASD + E HOLD + SPACE' });
      G.addPlayer('right', { seed: seed + 1, isBot: true, label: 'GREG FROM ACCOUNTING' });
      handleKeys(this);
      G.parrot.say(Duel_Story.preLine());
    } else if (this.mode === 'online') {
      const mine = this.onlineSide;
      const theirs = mine === 'left' ? 'right' : 'left';
      const lbl = mine === 'left' ? 'LEFT' : 'RIGHT';
      G.addPlayer(mine, { seed: seed, keymap: KEYMAP_LEFT, label: 'YOU ARE ' + lbl + ': WASD + E HOLD + SPACE' });
      G.addPlayer(theirs, { seed: seed + 1, isRemote: true, label: 'RIVAL TAB (' + (theirs === 'left' ? 'LEFT' : 'RIGHT') + ')' });
      wireOnline(G);
      G.parrot.say('SQUAWK! inter-tab warfare has begun!');
    }
    addTouchControls(this);
    addQuitButton(this);
  }
  update(time, delta) {
    if (G) G.update(time, delta);
    if (G) G.renderAll();
  }
}

// ---- touch/mouse controls for the local player ----
function addTouchControls(scene) {
  const local = () => {
    if (!G || G.over) return null;
    for (const s of ['left', 'right']) {
      const p = G.players[s];
      if (p && !p.isBot && !p.isRemote) return p;
    }
    return null;
  };
  const btns = [
    ['<', 40, 'left'], ['>', 110, 'right'], ['ROT', 190, 'rotCW'],
    ['v', 270, 'down'], ['HOLD', 340, 'hold'], ['DROP', 440, 'drop']
  ];
  btns.forEach(([label, x, act]) => {
    const b = scene.add.text(x, H - 40, label, {
      fontFamily: 'monospace', fontSize: '20px', color: '#fff',
      backgroundColor: '#22224a', padding: { x: 10, y: 6 }
    }).setInteractive({ useHandCursor: true }).setDepth(15);
    b.on('pointerdown', () => {
      Sfx.init();
      const p = local();
      if (!p || p.board.dead) return;
      if (act === 'drop') { const c = p.board.hardDrop(); Sfx.lock(); p.afterLock(c.cleared); }
      else p.act(act);
    });
  });
}

function addQuitButton(scene) {
  const q = scene.add.text(W - 60, 20, '[MENU]', {
    fontFamily: 'monospace', fontSize: '16px', color: '#aaaacc'
  }).setInteractive({ useHandCursor: true }).setDepth(15);
  q.on('pointerdown', () => { Net.gameHandler = null; scene.scene.start('menu'); });
}

// ---- DOM touch action buttons (mobile portrait; hidden >900px via CSS) ----
function setupDomTouchControls() {
  const ui = document.getElementById('touch-ui');
  if (!ui || ui.dataset.wired) return;
  ui.dataset.wired = '1';
  const repeats = {};
  const clearAllRepeats = () => {
    for (const act in repeats) { clearInterval(repeats[act]); delete repeats[act]; }
  };
  const doAct = (act) => {
    if (!G || G.over) return false;
    for (const s of ['left', 'right']) {
      const p = G.players[s];
      if (!p || p.isBot || p.isRemote) continue;
      if (p.board.dead) return false;
      if (act === 'drop') { const c = p.board.hardDrop(); Sfx.lock(); p.afterLock(c.cleared); }
      else p.act(act);
      return true;
    }
    return false;
  };
  // left/right/down auto-repeat while held (mirrors keyboard DAS feel)
  const REPEATABLE = { left: true, right: true, down: true };
  ui.querySelectorAll('.tbtn').forEach((el) => {
    const act = el.dataset.act;
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      Sfx.init();
      doAct(act);
      if (REPEATABLE[act]) {
        clearInterval(repeats[act]);
        let delayCountdown = 2; // first repeat after ~2 ticks, then steady rate
        repeats[act] = setInterval(() => {
          if (--delayCountdown > 0) return;
          if (!doAct(act)) { clearInterval(repeats[act]); delete repeats[act]; }
        }, 90);
      }
    });
    const stop = () => { clearInterval(repeats[act]); delete repeats[act]; };
    el.addEventListener('pointerup', stop);
    el.addEventListener('pointercancel', stop);
    el.addEventListener('pointerleave', stop);
  });
  window.addEventListener('pointerup', () => clearAllRepeats());
  window.addEventListener('pointercancel', () => clearAllRepeats());
}

// ---- boot ----
const config = {
  type: Phaser.AUTO,
  parent: 'game',
  width: W,
  height: H,
  backgroundColor: '#07070f',
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  scene: [MenuScene, GameScene]
};
window.addEventListener('pointerdown', () => Sfx.init(), { once: true });
window.addEventListener('keydown', () => Sfx.init(), { once: true });
PHASER_GAME = new Phaser.Game(config);
setupDomTouchControls();

