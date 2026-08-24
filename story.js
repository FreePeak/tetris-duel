// FPS_Story — shared story/UX helpers for the FreePeak silly games.
// Plain-script module (works under file:// with classic <script> tags).
// Exposes window.FPS_Story = { coldOpen, reportCard, ticker, pickVaried }.
"use strict";
(function () {
  var reduced = function () {
    try { return localStorage.getItem("reducedMotion") === "1"; } catch (e) { return false; }
  };

  // Never repeat the same index consecutively.
  var lastPicks = {};
  function pickVaried(key, arr) {
    if (!arr || !arr.length) return "";
    if (arr.length === 1) return arr[0];
    var last = lastPicks[key];
    var i = Math.floor(Math.random() * arr.length);
    while (i === last) i = Math.floor(Math.random() * arr.length);
    lastPicks[key] = i;
    return arr[i];
  }

  // Cold open: 2-3 skippable text slides, tap/space advances, then onDone().
  // slides: array of {title, body} or strings.
  function coldOpen(slides, onDone) {
    var layer = document.createElement("div");
    layer.style.cssText =
      "position:fixed;inset:0;z-index:60;background:rgba(8,6,14,.94);" +
      "display:flex;flex-direction:column;align-items:center;justify-content:center;" +
      "text-align:center;padding:24px;font-family:'Trebuchet MS',Verdana,sans-serif;color:#f3e9ff;cursor:pointer;";
    var idx = 0;
    var title = document.createElement("h2");
    title.style.cssText = "margin:0 0 12px;font-size:clamp(22px,4vw,40px);letter-spacing:2px;";
    var body = document.createElement("p");
    body.style.cssText = "margin:0;max-width:520px;line-height:1.7;font-size:clamp(15px,2.4vw,19px);opacity:.9;";
    var hint = document.createElement("p");
    hint.style.cssText = "position:absolute;bottom:18px;font-size:13px;opacity:.55;margin:0;";
    hint.textContent = "tap / space to continue";
    layer.appendChild(title); layer.appendChild(body); layer.appendChild(hint);
    document.body.appendChild(layer);

    function show() {
      var s = slides[idx];
      if (typeof s === "string") { title.textContent = ""; body.textContent = s; }
      else { title.textContent = s.title || ""; body.textContent = s.body || ""; }
      if (!reduced()) {
        title.animate([{ opacity: 0, transform: "translateY(10px)" }, { opacity: 1, transform: "none" }],
          { duration: 260, easing: "ease-out" });
      }
    }
    function next() {
      idx++;
      if (idx >= slides.length) {
        document.removeEventListener("keydown", onKey);
        layer.remove();
        if (onDone) onDone();
      } else show();
    }
    function onKey(e) { if (e.code === "Space" || e.code === "Enter") { e.preventDefault(); next(); } }
    layer.addEventListener("pointerdown", next);
    document.addEventListener("keydown", onKey);
    show();
  }

  // Epilogue report card overlay. stats: [{label, value, grade}] grade A-F or "".
  // summary: band-chosen snark line. onClose called by the button.
  function reportCard(opts) {
    opts = opts || {};
    var layer = document.createElement("div");
    layer.style.cssText =
      "position:fixed;inset:0;z-index:60;background:rgba(8,6,14,.94);display:flex;" +
      "flex-direction:column;align-items:center;justify-content:center;text-align:center;" +
      "padding:24px;font-family:'Trebuchet MS',Verdana,sans-serif;color:#f3e9ff;";
    var h = document.createElement("h2");
    h.textContent = opts.title || "RUN REPORT";
    h.style.cssText = "margin:0 0 6px;font-size:clamp(24px,5vw,44px);letter-spacing:3px;";
    var sum = document.createElement("p");
    sum.textContent = opts.summary || "";
    sum.style.cssText = "margin:0 0 18px;font-style:italic;opacity:.85;font-size:clamp(14px,2.2vw,17px);";
    layer.appendChild(h); layer.appendChild(sum);
    (opts.stats || []).forEach(function (s) {
      var row = document.createElement("div");
      row.style.cssText = "display:flex;gap:14px;align-items:baseline;justify-content:center;margin:4px 0;font-size:clamp(15px,2.4vw,19px);";
      var g = document.createElement("b");
      g.textContent = s.grade || "-";
      g.style.cssText = "width:34px;display:inline-block;color:" + gradeColor(s.grade) + ";";
      var l = document.createElement("span");
      l.textContent = s.label;
      l.style.opacity = ".75";
      var v = document.createElement("b");
      v.textContent = s.value;
      row.appendChild(g); row.appendChild(l); row.appendChild(v);
      layer.appendChild(row);
    });
    var btn = document.createElement("button");
    btn.textContent = opts.buttonLabel || "CONTINUE";
    btn.style.cssText =
      "margin-top:22px;font-size:18px;font-weight:bold;cursor:pointer;border-radius:16px;" +
      "padding:12px 30px;border:3px solid #fff0fa;color:#4a1440;background:linear-gradient(#ffb7e4,#d97bc0);" +
      "box-shadow:0 5px 0 #7c2f6d;font-family:inherit;";
    btn.addEventListener("click", function () { layer.remove(); if (opts.onClose) opts.onClose(); });
    layer.appendChild(btn);
    document.body.appendChild(layer);
  }
  function gradeColor(grade) {
    switch ((grade || "").charAt(0)) {
      case "A": return "#7be07b";
      case "B": return "#a8d97b";
      case "C": return "#ffd76e";
      case "D": return "#ffb06e";
      default: return "#ff7676";
    }
  }

  // Escalating news ticker: fixed bottom bar; call .push(headline) to slide one in.
  function ticker(opts) {
    opts = opts || {};
    var bar = document.createElement("div");
    bar.style.cssText =
      "position:fixed;left:0;right:0;bottom:0;z-index:50;background:rgba(10,8,16,.82);" +
      "color:#ffe9a8;font-family:'Trebuchet MS',Verdana,sans-serif;font-size:13px;" +
      "padding:6px 0;overflow:hidden;pointer-events:none;border-top:1px solid rgba(255,233,168,.25);" +
      "white-space:nowrap;";
    var span = document.createElement("span");
    span.style.display = "inline-block";
    span.style.paddingLeft = "100%";
    bar.appendChild(span);
    document.body.appendChild(bar);
    var queue = [];
    var busy = false;
    function drain() {
      if (busy || !queue.length) return;
      busy = true;
      span.textContent = "▸ " + queue.shift();
      span.style.transition = "none";
      span.style.transform = "none";
      void span.offsetWidth; // reflow
      var dur = reduced() ? 400 : 9000;
      span.style.transition = "transform " + dur + "ms linear";
      span.style.transform = "translateX(-" + (span.offsetWidth + window.innerWidth * 0 + 40) + "px)";
      setTimeout(function () { busy = false; drain(); }, dur + 200);
    }
    return {
      push: function (headline) { queue.push(headline); drain(); },
      remove: function () { bar.remove(); }
    };
  }

  window.FPS_Story = {
    pickVaried: pickVaried,
    coldOpen: coldOpen,
    reportCard: reportCard,
    ticker: ticker,
    reducedMotion: reduced
  };
})();
