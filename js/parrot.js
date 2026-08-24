// parrot.js - procedurally drawn parrot commentator with trash-talk speech bubble
const PARROT_LINES = [
  'SQUAWK! someone\'s mom plays better!',
  'SQUAWK! that was a crime against geometry!',
  'POLLY WANTS A SKILL ISSUE!',
  'SQUAWK! nice hole. wrong hole, but nice.',
  'CRACKERS CANNOT SAVE YOU NOW!',
  'SQUAWK! I have seen pigeons stack better!',
  'TETRIS? more like TETRI-WOOPS, SQUAWK!',
  'SQUAWK! the garbage truck called, it wants its driving back!',
  'FLAP FLAP, YOU ARE ABOUT TO TOP OUT!',
  'SQUAWK! even my mirror reflection beats that!'
];
const PARROT_PRAISE = [
  'SQUAWK! acceptable stacking, humanoid!',
  'POLLY APPROVES THIS CRUMBS-LEVEL PLAY!',
  'SQUAWK! not terrible. barely.'
];

function pickLine(arr) { return arr[Math.floor(Math.random() * arr.length)]; }

class Parrot {
  constructor(scene, x, y) {
    this.scene = scene;
    this.container = scene.add.container(x, y);
    const g = scene.add.graphics();
    // tail feathers
    g.fillStyle(0xc0392b); g.fillTriangle(-38, -10, -10, -6, -30, 22);
    // body
    g.fillStyle(0x2e9e4f); g.fillEllipse(0, 0, 46, 56);
    // belly
    g.fillStyle(0x7fd48a); g.fillEllipse(4, 8, 26, 32);
    // head
    g.fillStyle(0x2e9e4f); g.fillCircle(6, -28, 16);
    // eye white + pupil
    g.fillStyle(0xffffff); g.fillCircle(12, -32, 5);
    g.fillStyle(0x111111); g.fillCircle(13, -32, 2.5);
    // beak
    g.fillStyle(0xe8b93c); g.fillTriangle(20, -34, 36, -28, 18, -22);
    g.fillStyle(0xb5831f); g.fillTriangle(20, -24, 33, -27, 19, -21);
    // wing
    g.fillStyle(0x1f7a39); g.fillEllipse(-8, 2, 18, 34);
    g.lineStyle(2, 0x155c2a);
    for (let i = 0; i < 3; i++) g.strokeEllipse(-8, 2, 18, 34 - i * 10);
    // feet
    g.lineStyle(3, 0xe8b93c);
    g.beginPath(); g.moveTo(-4, 26); g.lineTo(-4, 34); g.moveTo(8, 26); g.lineTo(8, 34); g.strokePath();
    this.bodyG = g;
    const flip = x < W / 2 ? 1 : -1; // bubble points toward screen center
    this.text = scene.add.text(flip * 50, -50, '', {
      fontFamily: 'monospace', fontSize: '15px', color: '#ffffff',
      backgroundColor: '#1a1a2ecc', padding: { x: 8, y: 5 }, wordWrap: { width: 320 },
      fontStyle: 'bold'
    }).setOrigin(flip === 1 ? 0 : 1, 0.5).setAlpha(0);
    this.container.add([g, this.text]);
    this.bubble = null;
    this.tween = null;
  }

  say(line, ms) {
    if (this.tween) this.tween.remove();
    Sfx.squawk();
    this.text.setText('"' + line + '"').setAlpha(1).setScale(1);
    this.tween = this.scene.tweens.add({
      targets: [this.text],
      alpha: 0,
      delay: ms || 2600,
      duration: 400
    });
    // squash/stretch flap
    this.scene.tweens.add({ targets: this.bodyG, scaleX: 1.15, scaleY: 0.88, yoyo: true, duration: 90, repeat: 1 });
  }
}
