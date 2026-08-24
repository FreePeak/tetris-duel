// bot.js - the Dumb Bot: clears lines slowly and badly, on purpose
const Bot = {
  // Evaluate a handful of random placements = reliably mediocre
  plan(board) {
    const p = board.piece;
    if (!p) return null;
    let best = null, bestScore = Infinity;
    for (let rot = 0; rot < 4; rot++) {
      let m = SHAPES[p.type].map(r => r.slice());
      for (let i = 0; i < rot; i++) m = rotCW(m);
      const width = this.matrixWidth(m);
      // dumb part: only considers ONE random column properly, rest get noise
      const lucky = Math.floor(Math.random() * (COLS - width + 1));
      for (let x = 0; x <= COLS - width; x++) {
        let s = this.simScore(board, m, x);
        if (s === null) continue;
        if (x !== lucky) s += Math.random() * 3; // attention span of a parrot
        if (s < bestScore) { bestScore = s; best = { x, rot }; }
      }
    }
    // total fallback: slam it down center like a coward
    return best || { x: ((COLS / 2) | 0) - 1, rot: 0 };
  },

  matrixWidth(m) {
    let min = COLS, max = -1;
    m.forEach((row, y) => row.forEach((v, x) => { if (v) { min = Math.min(min, x); max = Math.max(max, x); } }));
    return max - min + 1;
  },

  matrixLeft(m) {
    let min = COLS;
    m.forEach(row => row.forEach((v, x) => { if (v) min = Math.min(min, x); }));
    return min;
  },

  simScore(board, m, tx) {
    const clone = new Board(1);
    clone.grid = board.grid.map(r => r.slice());
    clone.piece = null;
    let px = tx - this.matrixLeft(m); // board x so that filled cells start at tx
    let py = -2;
    if (clone.collides(m, px, py)) return null;
    while (!clone.collides(m, px, py + 1)) py++;
    for (let y = 0; y < m.length; y++)
      for (let x = 0; x < m[y].length; x++)
        if (m[y][x] && py + y >= 0) clone.grid[py + y][px + x] = 'X';
    // classic weighted heuristic (El-Tetris style): lines good, everything else bad
    let holes = 0, colSum = 0, bump = 0, maxH = 0, cleared = 0;
    const hs = [];
    for (let x = 0; x < COLS; x++) {
      let seen = false, h = 0;
      for (let y = 0; y < ROWS; y++) {
        if (clone.grid[y][x]) { seen = true; h = ROWS - y; }
        else if (seen) holes++;
      }
      hs.push(h); colSum += h;
      if (h > maxH) maxH = h;
    }
    for (let y = 0; y < ROWS; y++) if (clone.grid[y].every(c => c)) cleared++;
    for (let x = 0; x < COLS - 1; x++) bump += Math.abs(hs[x] - hs[x + 1]);
    return colSum + maxH * 5 + holes * 40 + bump * 15 - cleared * 900;
  },

  // One bot step: applies its own actions, returns applied action types
  // (for sounds/telemetry). Re-plans whenever the active piece changes.
  step(board, state) {
    if (!board.piece || board.dead) { state.pieceRef = null; return []; }
    if (board.piece !== state.pieceRef) {
      state.plan = this.plan(board);
      state.pieceRef = board.piece;
      state.rotDone = 0;
      state.stuck = 0;
      state.pause = 0;
      state.lastX = null;
    }
    const p = board.piece, plan = state.plan;
    const acts = [];
    // stuck watchdog: no horizontal progress for a while -> slam it
    if (state.lastX === p.x) state.stuck++; else state.stuck = 0;
    state.lastX = p.x;
    if (state.stuck > 6) {
      board.hardDrop();
      acts.push('drop');
      return acts;
    }
    if (state.rotDone < plan.rot && Math.random() < 0.85) {
      if (board.rotate(1)) { state.rotDone++; acts.push('rotate'); }
      else state.stuck += 2;
      return acts;
    }
    const curLeft = p.x + this.matrixLeft(p.m);
    if (curLeft > plan.x) { if (board.tryMove(-1, 0)) acts.push('left'); else state.stuck += 2; return acts; }
    if (curLeft < plan.x) { if (board.tryMove(1, 0)) acts.push('right'); else state.stuck += 2; return acts; }
    // aligned: brief dramatic pause, then drop
    state.pause++;
    if (state.pause < 2) return acts;
    board.hardDrop();
    state.pieceCount = (state.pieceCount || 0) + 1;
    state.plan = null;
    acts.push('drop');
    return acts;
  }
};
