// core.js - pure Tetris logic: pieces, 7-bag, board, gravity, line clears, garbage
const COLS = 10, ROWS = 20;

const SHAPES = {
  I: [[0,0,0,0],[1,1,1,1],[0,0,0,0],[0,0,0,0]],
  O: [[2,2],[2,2]],
  T: [[0,1,0],[1,1,1],[0,0,0]],
  S: [[0,1,1],[1,1,0],[0,0,0]],
  Z: [[1,1,0],[0,1,1],[0,0,0]],
  J: [[1,0,0],[1,1,1],[0,0,0]],
  L: [[0,0,1],[1,1,1],[0,0,0]]
};
const COLORS = { I: 0x4dd8e7, O: 0xf2d43d, T: 0xb45de0, S: 0x5fd35f, Z: 0xe05252, J: 0x5069e0, L: 0xe89b3c, G: 0x777777 };

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

class Bag {
  constructor(rng) { this.rng = rng || Math.random; this.q = []; }
  next() {
    if (this.q.length < 7) {
      const types = Object.keys(SHAPES);
      for (let i = types.length - 1; i > 0; i--) {
        const j = Math.floor(this.rng() * (i + 1));
        [types[i], types[j]] = [types[j], types[i]];
      }
      this.q.push(...types);
    }
    return this.q.shift();
  }
}

function rotCW(m) {
  const n = m.length;
  return m.map((row, y) => row.map((_, x) => m[n - 1 - x][y]));
}

class Board {
  constructor(seed) {
    this.grid = Array.from({ length: ROWS }, () => Array(COLS).fill(null));
    this.bag = new Bag(mulberry32(seed));
    this.next = [];
    for (let i = 0; i < 3; i++) this.next.push(this.bag.next());
    this.hold = null;
    this.canHold = true;
    this.score = 0;
    this.lines = 0;
    this.dead = false;
    this.pendingGarbage = 0;
    this.spawn();
  }

  spawn(type) {
    const t = type || this.next.shift();
    this.next.push(this.bag.next());
    const m = SHAPES[t].map(r => r.slice());
    this.piece = { type: t, m: m, x: ((COLS / 2) | 0) - ((m.length / 2) | 0), y: t === 'I' ? -1 : 0 };
    this.canHold = true;
    if (this.collides(this.piece.m, this.piece.x, this.piece.y)) {
      // try nudging up one row before calling it dead
      this.piece.y--;
      if (this.collides(this.piece.m, this.piece.x, this.piece.y)) this.dead = true;
    }
    return !this.dead;
  }

  collides(m, px, py) {
    for (let y = 0; y < m.length; y++) {
      for (let x = 0; x < m[y].length; x++) {
        if (!m[y][x]) continue;
        const gx = px + x, gy = py + y;
        if (gx < 0 || gx >= COLS || gy >= ROWS) return true;
        if (gy >= 0 && this.grid[gy][gx]) return true;
      }
    }
    return false;
  }

  tryMove(dx, dy) {
    if (this.dead || !this.piece) return false;
    if (!this.collides(this.piece.m, this.piece.x + dx, this.piece.y + dy)) {
      this.piece.x += dx; this.piece.y += dy;
      return true;
    }
    return false;
  }

  rotate(dir) {
    if (this.dead || !this.piece || this.piece.type === 'O') return false;
    let m = dir > 0 ? rotCW(this.piece.m) : rotCW(rotCW(rotCW(this.piece.m)));
    const kicks = [0, -1, 1, -2, 2];
    for (const k of kicks) {
      if (!this.collides(m, this.piece.x + k, this.piece.y)) {
        this.piece.m = m; this.piece.x += k;
        return true;
      }
    }
    return false;
  }

  holdPiece() {
    if (this.dead || !this.canHold || !this.piece) return false;
    const cur = this.piece.type;
    if (this.hold !== null) {
      const h = this.hold; this.hold = cur; this.spawn(h);
    } else {
      this.hold = cur; this.spawn();
    }
    this.canHold = false;
    return true;
  }

  ghostY() {
    if (!this.piece) return 0;
    let y = this.piece.y;
    while (!this.collides(this.piece.m, this.piece.x, y + 1)) y++;
    return y;
  }

  hardDrop() {
    if (!this.piece) return false;
    const from = this.piece.y;
    const to = this.ghostY();
    this.piece.y = to;
    this.score += (to - from) * 2;
    return this.lock();
  }

  lock() {
    const p = this.piece;
    let topOut = false;
    for (let y = 0; y < p.m.length; y++) {
      for (let x = 0; x < p.m[y].length; x++) {
        if (!p.m[y][x]) continue;
        const gy = p.y + y, gx = p.x + x;
        if (gy < 0) { topOut = true; continue; }
        this.grid[gy][gx] = p.type;
      }
    }
    this.piece = null;
    const cleared = this.clearLines();
    this.lastCleared = cleared;
    const table = [0, 100, 300, 500, 800];
    this.score += table[cleared];
    this.lines += cleared;
    if (topOut && cleared === 0) this.dead = true; // locked above visible field
    return { cleared, topOut };
  }

  clearLines() {
    let cleared = 0;
    for (let y = ROWS - 1; y >= 0; y--) {
      if (this.grid[y].every(c => c)) {
        this.grid.splice(y, 1);
        this.grid.unshift(Array(COLS).fill(null));
        cleared++; y++;
      }
    }
    return cleared;
  }

  addGarbage(n, holeCol) {
    for (let i = 0; i < n; i++) {
      this.grid.shift();
      const row = Array(COLS).fill('G');
      row[holeCol] = null;
      this.grid.push(row);
    }
    // push active piece up if buried
    while (this.piece && this.collides(this.piece.m, this.piece.x, this.piece.y)) this.piece.y--;
    if (this.piece && this.piece.y < -2) this.dead = true;
  }

  tickGravity() {
    if (this.dead) return 'dead';
    if (!this.piece) { this.spawn(); if (this.dead) return 'dead'; return 'spawned'; }
    if (this.tryMove(0, 1)) return 'fell';
    const res = this.lock();
    if (res.topOut) { this.dead = true; return 'dead'; }
    return res.cleared > 0 ? 'cleared' : 'locked';
  }

  height() {
    for (let y = 0; y < ROWS; y++) if (this.grid[y].some(c => c)) return ROWS - y;
    return 0;
  }
}
