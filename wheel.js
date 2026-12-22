/**
 * Spin to Win – storefront popup for Ecwid
 * Ecwid loads this file on every store page (the "customJsUrl" of your custom app).
 *
 * CHANGE ONE LINE: put your Cloudflare Worker address below.
 * Use "DEMO" to try the look without a backend (fake prizes, no real coupons).
 */
(function () {
  var API = "https://offerzone.erpadmin-7d5.workers.dev"; // <-- change this

  if (window.__spinWheelLoaded) return;
  window.__spinWheelLoaded = true;

  var STORE_KEY = "psw_state_v1";
  var started = false;
  var pageType = "";

  // ---------- small storage helpers (storage can be blocked in some browsers) ----------
  function getState() { try { return JSON.parse(localStorage.getItem(STORE_KEY) || "null"); } catch (e) { return null; } }
  function setState(v) { try { localStorage.setItem(STORE_KEY, JSON.stringify(v)); } catch (e) {} }
  function shouldShow(settings) {
    var s = getState();
    if (!s) return true;
    if (s.played) return false;
    if (s.closedAt) return Date.now() - s.closedAt > (settings.showAgainAfterDays || 3) * 86400000;
    return true;
  }

  // ---------- backend calls ----------
  var DEMO_CFG = {
    settings: { title: "Spin to win!", subtitle: "Enter your email for a chance to win a discount on your order.", buttonText: "SPIN", popupDelaySeconds: 1, showAgainAfterDays: 3 },
    segments: [
      { label: "FREE Merch", color: "#C1121F", textColor: "#FFFFFF" },
      { label: "FREE Accessory", color: "#1D3557", textColor: "#FFFFFF" },
      { label: "Try again", color: "#E9C46A", textColor: "#1D3557" },
      { label: "5% OFF", color: "#2A9D8F", textColor: "#FFFFFF" },
      { label: "Better luck", color: "#457B9D", textColor: "#FFFFFF" },
      { label: "₹500 OFF", color: "#F4A261", textColor: "#1D3557" },
      { label: "₹100 OFF", color: "#6A4C93", textColor: "#FFFFFF" },
      { label: "₹1000 OFF", color: "#111111", textColor: "#FFD166" }
    ]
  };
  function getConfig() {
    if (API === "DEMO") return Promise.resolve(DEMO_CFG);
    return fetch(API + "/config").then(function (r) { return r.json(); });
  }
  function doSpin(email) {
    if (API === "DEMO") {
      var i = Math.floor(Math.random() * DEMO_CFG.segments.length);
      var none = /try again|better luck/i.test(DEMO_CFG.segments[i].label);
      return new Promise(function (ok) {
        setTimeout(function () { ok({ index: i, label: DEMO_CFG.segments[i].label, description: DEMO_CFG.segments[i].label, win: !none, code: none ? null : "SPIN-DEMO1234", expires: "2026-12-31", manual: /FREE/.test(DEMO_CFG.segments[i].label) }); }, 400);
      });
    }
    return fetch(API + "/spin", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: email })
    }).then(function (r) {
      return r.json().then(function (d) { if (!r.ok) throw new Error(d.error || "Error"); return d; });
    });
  }

  // ---------- start ----------
  function start() {
    if (started) return;
    started = true;
    getConfig().then(function (cfg) {
      if (!cfg || !cfg.segments || !shouldShow(cfg.settings)) return;
      setTimeout(function () {
        if (pageType.indexOf("CHECKOUT") === 0) {           // don't interrupt checkout
          var waitOff = setInterval(function () {
            if (pageType.indexOf("CHECKOUT") !== 0) { clearInterval(waitOff); openPopup(cfg); }
          }, 2000);
          return;
        }
        openPopup(cfg);
      }, (cfg.settings.popupDelaySeconds || 8) * 1000);
    }).catch(function (e) { console.log("[SpinWheel] config error", e); });
  }

  var tries = 0;
  (function waitForEcwid() {
    if (window.Ecwid && Ecwid.OnAPILoaded && Ecwid.OnPageLoaded) {
      Ecwid.OnPageLoaded.add(function (page) { pageType = String((page && page.type) || ""); });
      Ecwid.OnAPILoaded.add(start);
    } else if (tries++ < 50) {
      setTimeout(waitForEcwid, 200);
    } else {
      start(); // Ecwid not found (e.g. a test page): start anyway
    }
  })();

  // ---------- popup UI ----------
  var CSS =
    ".psw-overlay{position:fixed;inset:0;background:rgba(10,15,30,.6);z-index:2147483000;display:flex;align-items:center;justify-content:center;padding:16px;font-family:inherit;animation:psw-fade .25s ease}" +
    "@keyframes psw-fade{from{opacity:0}to{opacity:1}}" +
    ".psw-card{position:relative;background:#fff;border-radius:16px;max-width:760px;width:100%;display:flex;gap:24px;align-items:center;padding:28px;box-shadow:0 20px 60px rgba(0,0,0,.35);box-sizing:border-box}" +
    ".psw-wheelbox{position:relative;flex:0 0 auto;width:320px;height:320px}" +
    ".psw-wheelbox canvas{width:320px;height:320px;display:block}" +
    ".psw-pointer{position:absolute;top:-6px;left:50%;transform:translateX(-50%);width:0;height:0;border-left:16px solid transparent;border-right:16px solid transparent;border-top:30px solid #111;filter:drop-shadow(0 2px 2px rgba(0,0,0,.3));z-index:2}" +
    ".psw-side{flex:1 1 auto;min-width:0;color:#1d1d1f}" +
    ".psw-side h2{margin:0 0 8px;font-size:28px;line-height:1.15}" +
    ".psw-side p{margin:0 0 16px;font-size:15px;line-height:1.45;color:#444}" +
    ".psw-input{width:100%;box-sizing:border-box;padding:12px 14px;border:1px solid #ccc;border-radius:10px;font-size:16px;margin-bottom:10px}" +
    ".psw-btn{width:100%;padding:13px 16px;border:0;border-radius:10px;background:#E63946;color:#fff;font-size:17px;font-weight:700;letter-spacing:.5px;cursor:pointer}" +
    ".psw-btn[disabled]{opacity:.6;cursor:default}" +
    ".psw-err{color:#c0392b;font-size:14px;min-height:18px;margin-top:8px}" +
    ".psw-close{position:absolute;top:10px;right:14px;background:none;border:0;font-size:26px;line-height:1;color:#888;cursor:pointer}" +
    ".psw-code{display:flex;gap:8px;margin:12px 0 6px}" +
    ".psw-code input{flex:1;font-size:20px;font-weight:700;letter-spacing:1px;text-align:center;padding:10px;border:2px dashed #E63946;border-radius:10px;background:#fff7f7;color:#1d1d1f;min-width:0}" +
    ".psw-code button{padding:0 16px;border:0;border-radius:10px;background:#1D3557;color:#fff;font-weight:600;cursor:pointer}" +
    ".psw-small{font-size:13px;color:#666}" +
    ".psw-note{font-size:12px;color:#888;margin-top:10px}" +
    "@media (max-width:640px){.psw-card{flex-direction:column;padding:20px 16px;gap:12px}.psw-wheelbox,.psw-wheelbox canvas{width:260px;height:260px}.psw-side{width:100%;text-align:center}.psw-side h2{font-size:22px}}";

  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }

  function openPopup(cfg) {
    if (document.querySelector(".psw-overlay")) return;
    var st = cfg.settings || {};
    var segs = cfg.segments;

    var style = el("style"); style.textContent = CSS; document.head.appendChild(style);
    var overlay = el("div", "psw-overlay");
    var card = el("div", "psw-card");
    var close = el("button", "psw-close", "&times;"); close.setAttribute("aria-label", "Close");
    var wheelBox = el("div", "psw-wheelbox");
    var pointer = el("div", "psw-pointer");
    var canvas = document.createElement("canvas");
    var side = el("div", "psw-side");
    side.innerHTML =
      "<h2>" + esc(st.title || "Spin to win!") + "</h2>" +
      "<p>" + esc(st.subtitle || "") + "</p>" +
      '<input class="psw-input" type="email" placeholder="Your email address" autocomplete="email">' +
      '<button class="psw-btn">' + esc(st.buttonText || "SPIN") + "</button>" +
      '<div class="psw-err"></div>' +
      '<div class="psw-note">One spin per email. Coupons are single-use.</div>';

    wheelBox.appendChild(pointer); wheelBox.appendChild(canvas);
    card.appendChild(close); card.appendChild(wheelBox); card.appendChild(side);
    overlay.appendChild(card); document.body.appendChild(overlay);

    var wheel = makeWheel(canvas, segs);
    wheel.draw(0);

    var input = side.querySelector(".psw-input");
    var btn = side.querySelector(".psw-btn");
    var err = side.querySelector(".psw-err");
    var spinning = false;

    function closePopup() {
      if (spinning) return;
      var s = getState() || {};
      if (!s.played) setState({ closedAt: Date.now() });
      overlay.remove();
    }
    close.onclick = closePopup;
    overlay.addEventListener("click", function (e) { if (e.target === overlay) closePopup(); });

    btn.onclick = function () {
      var email = input.value.trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) { err.textContent = "Please enter a valid email address."; return; }
      err.textContent = "";
      btn.disabled = true; btn.textContent = "Spinning…"; spinning = true;

      doSpin(email).then(function (res) {
        var show = function () {
          spinning = false;
          setState({ played: true });
          showResult(side, res);
        };
        if (res.alreadyPlayed) { wheel.draw(wheel.angleFor(res.index)); show(); }
        else wheel.spinTo(res.index, show);
      }).catch(function (e) {
        spinning = false; btn.disabled = false; btn.textContent = st.buttonText || "SPIN";
        err.textContent = e.message || "Something went wrong. Please try again.";
      });
    };
  }

  function showResult(side, res) {
    var offer = esc(res.description || res.label);
    var isWin = res.win !== undefined ? res.win : !!res.code;
    if (isWin && res.code) {
      var how = res.manual
        ? "Write this code in the <b>order comments</b> at checkout and we will add your gift to the order:"
        : "Use this code at checkout:";
      side.innerHTML =
        "<h2>" + (res.alreadyPlayed ? "You already played!" : "🎉 Congratulations!") + "</h2>" +
        '<p style="font-size:17px;color:#1d1d1f;font-weight:600">' + offer + "</p>" +
        "<p>" + how + "</p>" +
        '<div class="psw-code"><input readonly value="' + esc(res.code) + '"><button>Copy</button></div>' +
        (res.expires ? '<div class="psw-small">Valid until ' + esc(res.expires) + " · one order only</div>" : "") +
        '<button class="psw-btn" style="margin-top:16px">Continue shopping</button>';
      var codeInput = side.querySelector(".psw-code input");
      var copyBtn = side.querySelector(".psw-code button");
      copyBtn.onclick = function () {
        var done = function () { copyBtn.textContent = "Copied!"; };
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(res.code).then(done, function () { codeInput.select(); document.execCommand("copy"); done(); });
        else { codeInput.select(); document.execCommand("copy"); done(); }
      };
    } else {
      side.innerHTML =
        "<h2>" + (res.alreadyPlayed ? "You already played" : "So close!") + "</h2>" +
        "<p>" + offer + "</p>" +
        '<button class="psw-btn" style="margin-top:8px">Continue shopping</button>';
    }
    side.querySelector(".psw-btn:last-child").onclick = function () {
      var o = document.querySelector(".psw-overlay"); if (o) o.remove();
    };
  }

  // ---------- wheel drawing + animation ----------
  function makeWheel(canvas, segs) {
    var dpr = window.devicePixelRatio || 1;
    var size = 640;                       // drawn at high res, shown at CSS size
    canvas.width = size * dpr; canvas.height = size * dpr;
    var ctx = canvas.getContext("2d");
    ctx.scale(dpr, dpr);
    var n = segs.length, arc = (2 * Math.PI) / n, r = size / 2 - 12, c = size / 2;
    var current = 0;

    function draw(rot) {
      current = rot;
      ctx.clearRect(0, 0, size, size);
      // outer ring
      ctx.beginPath(); ctx.arc(c, c, r + 10, 0, 2 * Math.PI); ctx.fillStyle = "#111"; ctx.fill();
      for (var i = 0; i < n; i++) {
        var a0 = rot - Math.PI / 2 + i * arc, a1 = a0 + arc;
        ctx.beginPath(); ctx.moveTo(c, c); ctx.arc(c, c, r, a0, a1); ctx.closePath();
        ctx.fillStyle = segs[i].color; ctx.fill();
        ctx.strokeStyle = "rgba(255,255,255,.6)"; ctx.lineWidth = 2; ctx.stroke();
        // label
        ctx.save();
        ctx.translate(c, c); ctx.rotate(a0 + arc / 2);
        ctx.textAlign = "right"; ctx.textBaseline = "middle";
        ctx.fillStyle = segs[i].textColor || "#fff";
        var fs = n > 8 ? 24 : 30;
        ctx.font = "bold " + fs + "px system-ui, -apple-system, Segoe UI, Roboto, sans-serif";
        var text = segs[i].label;
        while (ctx.measureText(text).width > r - 70 && fs > 14) { fs -= 2; ctx.font = "bold " + fs + "px system-ui, sans-serif"; }
        ctx.fillText(text, r - 22, 0);
        ctx.restore();
      }
      // centre cap
      ctx.beginPath(); ctx.arc(c, c, 44, 0, 2 * Math.PI); ctx.fillStyle = "#fff"; ctx.fill();
      ctx.lineWidth = 6; ctx.strokeStyle = "#111"; ctx.stroke();
      ctx.beginPath(); ctx.arc(c, c, 14, 0, 2 * Math.PI); ctx.fillStyle = "#E63946"; ctx.fill();
    }

    // rotation that puts the middle of segment i under the top pointer
    function angleFor(i) {
      var t = -(i + 0.5) * arc;
      return ((t % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
    }

    function spinTo(index, done) {
      var jitter = (Math.random() - 0.5) * arc * 0.6;     // land a bit off-centre, looks natural
      var start = current;
      var target = 6 * 2 * Math.PI + angleFor(index) + jitter;
      var dur = 5200, t0 = null;
      function step(ts) {
        if (!t0) t0 = ts;
        var p = Math.min(1, (ts - t0) / dur);
        var e = 1 - Math.pow(1 - p, 4);                   // ease-out
        draw(start + (target - start) * e);
        if (p < 1) requestAnimationFrame(step); else done && done();
      }
      requestAnimationFrame(step);
    }

    return { draw: draw, spinTo: spinTo, angleFor: angleFor };
  }
})();
