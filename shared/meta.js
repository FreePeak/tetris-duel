// FPS_Meta — cross-game profile for the FreePeak arcade.
// Records one entry per finished round (win/lose, score, duration) so the hub
// can show lifetime stats and export play data for difficulty tuning.
// Plain-script module (works under file:// with classic <script> tags).
// Exposes window.FPS_Meta = { round, stats, statsFor, totals, exportFile }.
// Storage shape (localStorage key "fps_meta_v1"):
//   { v: 1, games: { <id>: { plays, wins, best, lowerIsBetter, totalTimeMs, last } } }
"use strict";
(function () {
  var KEY = "fps_meta_v1";

  function load() {
    try {
      var d = JSON.parse(localStorage.getItem(KEY));
      if (d && d.v === 1 && d.games) return d;
    } catch (e) { /* private mode / disabled storage */ }
    return { v: 1, games: {} };
  }

  function save(data) {
    try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) { /* quota / disabled */ }
  }

  function rec(data, id) {
    if (!data.games[id]) {
      data.games[id] = { plays: 0, wins: 0, best: null, lowerIsBetter: false, totalTimeMs: 0, last: 0 };
    }
    return data.games[id];
  }

  // Record one finished round.
  // gameId: string; opts: { won, score (number|null), lowerIsBetter (bool),
  //                         durationMs (number|null) }
  function round(gameId, opts) {
    opts = opts || {};
    var data = load();
    var r = rec(data, gameId);
    r.plays += 1;
    if (!r.hist) r.hist = [];
    r.hist.push(!!opts.won);
    if (r.hist.length > 10) r.hist = r.hist.slice(-10);
    if (opts.won) r.wins += 1;
    if (typeof opts.durationMs === "number" && isFinite(opts.durationMs) && opts.durationMs >= 0) {
      r.totalTimeMs += Math.min(opts.durationMs, 4 * 60 * 60 * 1000); // sanity cap
    }
    var s = typeof opts.score === "number" && isFinite(opts.score) ? opts.score : null;
    if (s !== null) {
      var better = r.best === null ||
        (opts.lowerIsBetter ? s < r.best : s > r.best);
      if (better) {
        r.best = s;
        r.lowerIsBetter = !!opts.lowerIsBetter;
      }
    }
    r.last = Date.now();
    save(data);
    return r;
  }

  function copy(r) {
    return {
      plays: r.plays, wins: r.wins, best: r.best,
      lowerIsBetter: r.lowerIsBetter, totalTimeMs: r.totalTimeMs, last: r.last
    };
  }

  function statsFor(gameId) {
    var g = load().games[gameId];
    return g ? copy(g) : null;
  }

  function stats() {
    var out = {}, ids = Object.keys(load().games);
    for (var i = 0; i < ids.length; i++) out[ids[i]] = statsFor(ids[i]);
    return out;
  }

  // Recent form for adaptive difficulty: outcomes of the last rounds.
  function form(gameId) {
    var g = load().games[gameId];
    if (!g || !g.hist || !g.hist.length) return { games: 0, wins: 0 };
    var w = 0;
    for (var i = 0; i < g.hist.length; i++) if (g.hist[i]) w += 1;
    return { games: g.hist.length, wins: w };
  }

  function totals() {
    var all = load().games, ids = Object.keys(all);
    var t = { plays: 0, wins: 0, gamesPlayed: 0, topGame: null };
    var maxPlays = 0;
    for (var i = 0; i < ids.length; i++) {
      var r = all[ids[i]];
      t.plays += r.plays;
      t.wins += r.wins;
      if (r.plays > 0) t.gamesPlayed += 1;
      if (r.plays > maxPlays) { maxPlays = r.plays; t.topGame = ids[i]; }
    }
    return t;
  }

  // Download the whole profile as JSON (for offline difficulty analysis).
  function exportFile() {
    try {
      var blob = new Blob([JSON.stringify(load(), null, 2)], { type: "application/json" });
      var url = URL.createObjectURL(blob);
      var a = document.createElement("a");
      a.href = url;
      a.download = "fps-meta.json";
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
    } catch (e) { /* download blocked */ }
  }

  window.FPS_Meta = {
    round: round,
    stats: stats,
    statsFor: statsFor,
    form: form,
    totals: totals,
    exportFile: exportFile
  };
})();
