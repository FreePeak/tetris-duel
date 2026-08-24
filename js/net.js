// net.js - zero-backend "online": BroadcastChannel('tetris-duel') sync between two tabs
const Net = {
  chan: null,
  id: Math.random().toString(36).slice(2, 9),
  side: null,        // 'left' | 'right' once assigned
  gameHandler: null, // set by main.js for gameplay messages

  connect() {
    if (this.chan || typeof BroadcastChannel === 'undefined') return false;
    this.chan = new BroadcastChannel('tetris-duel');
    this.chan.onmessage = (e) => this.route(e.data);
    return true;
  },

  route(m) {
    if (!m || m.from === this.id) return;
    if (m.t === 'probe') {
      if (this.side) this.send({ t: 'owned', side: this.side });
      return;
    }
    if (this.gameHandler) this.gameHandler(m);
  },

  send(data) {
    if (!this.chan) return;
    data.from = this.id;
    try { this.chan.postMessage(data); } catch (e) {}
  },

  // Claim a free side. Ask existing tabs which sides are owned; take a free one.
  // Returns Promise<'left'|'right'|null> (null = no BroadcastChannel support).
  claimSide() {
    const ok = this.connect();
    if (!ok) return Promise.resolve(null);
    return new Promise((resolve) => {
      let done = false;
      let ownedLeft = false, ownedRight = false;
      const finish = () => {
        if (done) return;
        done = true;
        this.side = ownedLeft && ownedRight ? null : (ownedLeft ? 'right' : 'left');
        if (!ownedLeft && !ownedRight) this.send({ t: 'owned', side: 'left' }); // announce ours
        resolve(this.side);
      };
      const probeHandler = this.gameHandler;
      this.gameHandler = (m) => {
        if (m.t === 'owned' && !done) {
          if (m.side === 'left') ownedLeft = true; else ownedRight = true;
          clearTimeout(timer); timer = setTimeout(finish, 150); // extend wait for more replies
          return;
        }
        if (probeHandler) probeHandler(m);
      };
      let timer = setTimeout(finish, 600);
      this.send({ t: 'probe' });
    });
  },

  reset() {
    if (this.chan) { try { this.chan.close(); } catch (e) {} }
    this.chan = null;
    this.side = null;
    this.gameHandler = null;
  }
};
