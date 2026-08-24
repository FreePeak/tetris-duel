// view.js - draws one player's board (grid, piece, ghost, next, hold, score) with Graphics
const CELL = 24;

class BoardView {
  constructor(scene, px, py, label) {
    this.scene = scene;
    this.x = px; this.y = py;
    const g = scene.add.graphics().setDepth(1);
    // frame + background
    g.fillStyle(0x0d0d1f, 0.9);
    g.fillRect(px - 4, py - 4, COLS * CELL + 8, ROWS * CELL + 8);
    g.lineStyle(3, 0x4a4a7a);
    g.strokeRect(px - 4, py - 4, COLS * CELL + 8, ROWS * CELL + 8);
    // grid lines (subtle)
    g.lineStyle(1, 0x22224a, 0.6);
    for (let i = 1; i < COLS; i++) {
      g.beginPath(); g.moveTo(px + i * CELL, py); g.lineTo(px + i * CELL, py + ROWS * CELL); g.strokePath();
    }
    for (let j = 1; j < ROWS; j++) {
      g.beginPath(); g.moveTo(px, py + j * CELL); g.lineTo(px + COLS * CELL, py + j * CELL); g.strokePath();
    }
    this.cells = scene.add.graphics().setDepth(2);
    scene.add.text(px, py - 26, label, { fontFamily: 'monospace', fontSize: '16px', color: '#ffd166', fontStyle: 'bold' }).setDepth(2);
    this.scoreText = scene.add.text(px + COLS * CELL + 10, py, '', { fontFamily: 'monospace', fontSize: '13px', color: '#cfcfff' }).setDepth(2);
    this.holdLabel = scene.add.text(px - 4, py + ROWS * CELL + 12, 'HOLD:', { fontFamily: 'monospace', fontSize: '13px', color: '#cfcfff' }).setDepth(2);
    this.holdGfx = scene.add.graphics().setDepth(2);
    this.nextLabel = scene.add.text(px - 4, py + ROWS * CELL + 46, 'NEXT:', { fontFamily: 'monospace', fontSize: '13px', color: '#cfcfff' }).setDepth(2);
    this.nextGfx = scene.add.graphics().setDepth(2);
  }

  drawCell(g, cx, cy, color, alpha) {
    const x = this.x + cx * CELL, y = this.y + cy * CELL;
    if (y < this.y - CELL) return;
    g.fillStyle(color, alpha == null ? 1 : alpha);
    g.fillRect(x + 1, y + 1, CELL - 2, CELL - 2);
    g.fillStyle(0xffffff, 0.25);
    g.fillRect(x + 1, y + 1, CELL - 2, 5);
    g.fillRect(x + 1, y + 1, 5, CELL - 2);
    g.fillStyle(0x000000, 0.25);
    g.fillRect(x + 1, y + CELL - 6, CELL - 2, 5);
  }

  render(board, name, isRemote) {
    this.cells.clear();
    for (let y = 0; y < ROWS; y++)
      for (let x = 0; x < COLS; x++)
        if (board.grid[y][x]) this.drawCell(this.cells, x, y, COLORS[board.grid[y][x]]);
    if (board.piece && !board.dead && !isRemote) {
      // ghost
      const gy = board.ghostY();
      board.piece.m.forEach((row, ry) => row.forEach((v, rx) => {
        if (v) this.drawCell(this.cells, board.piece.x + rx, gy + ry, COLORS[board.piece.type], 0.25);
      }));
      board.piece.m.forEach((row, ry) => row.forEach((v, rx) => {
        if (v) this.drawCell(this.cells, board.piece.x + rx, board.piece.y + ry, COLORS[board.piece.type]);
      }));
    }
    this.scoreText.setText(
      (isRemote ? 'REMOTE\n' : '') +
      'SCORE ' + board.score + '\n' +
      'LINES ' + board.lines
    );
    // hold preview
    this.holdGfx.clear();
    if (board.hold) this.drawMini(this.holdGfx, board.hold, this.x + 52, this.y + ROWS * CELL + 18);
    // next queue (first 2)
    this.nextGfx.clear();
    (board.next || []).slice(0, 2).forEach((t, i) => {
      this.drawMini(this.nextGfx, t, this.x + 52 + i * 40, this.y + ROWS * CELL + 52);
    });
  }

  drawMini(g, type, cx, cy) {
    const m = SHAPES[type];
    const size = m.length;
    const ox = cx - size * 4, oy = cy - size * 4;
    m.forEach((row, y) => row.forEach((v, x) => {
      if (!v) return;
      g.fillStyle(COLORS[type]);
      g.fillRect(ox + x * 8, oy + y * 8, 7, 7);
    }));
  }
}
