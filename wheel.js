/**
 * Spin to Win – storefront popup for Ecwid
 * Ecwid loads this file on every store page (the "customJsUrl" of your custom app).
 *
 * CHANGE ONE LINE: put your Cloudflare Worker address below.
 * Use "DEMO" to try the look without a backend (fake prizes, no real coupons).
 */
(function () {
  // Loaded both by Ecwid (store pages) and by the website footer (all pages): run only once.
  if (window.__pswLoaded) return;
  window.__pswLoaded = true;
  var STORE_URL = "https://www.preciholesports.com/store";   // where "Shop now" goes on non-store pages
  var onStore = false;                                        // true when the Ecwid store is on this page
  var goStoreAfterClose = false;
  var API = "https://offerzone.erpadmin-7d5.workers.dev"; // <-- change this

  // Seasonal look. "christmas" = festive colours, snow and lights. Set to "" after the season.
  var THEME = "christmas";
  var THEMES = {
    christmas: {
      logo: "https://cdn.prod.website-files.com/6620af48dd64ef7d12853691/6620af48dd64ef7d128536bf_647306cf1599f3a16b7b726d_pspl-logo-white-R1-p-500.png",
      title: "Christmas Spin & Win",
      subtitle: "Unwrap a Christmas deal on air rifles, air pistols and shooting accessories. Enter your email and take your shot!",
      buttonText: "TAKE YOUR SHOT 🎯",
      // slice colours, used in turn around the wheel
      palette: [
        { color: "#B3121F", textColor: "#FFFFFF" },  // Christmas red
        { color: "#2B2B2B", textColor: "#F3D9A4" },  // Precihole charcoal
        { color: "#F6EADB", textColor: "#B3121F" },  // Precihole beige
        { color: "#146B3A", textColor: "#FFFFFF" }   // Christmas green
      ],
      target: true   // shooting-target bullseye in the middle of the wheel
    }
  };

  // Products that should NOT appear anywhere in the store (lists, search, related products,
  // product page) but can still be added to the cart by the wheel. 884560430 = Free Goodies (SKU 2027)
  var HIDE_PRODUCT_IDS = [884560430];

  if (window.__spinWheelLoaded) return;
  window.__spinWheelLoaded = true;

  var STORE_KEY = "psw_state_v1";
  var started = false;
  var pageType = "";

  // ---------- small storage helpers (storage can be blocked in some browsers) ----------
  function getState() { try { return JSON.parse(localStorage.getItem(STORE_KEY) || "null"); } catch (e) { return null; } }
  function setState(v) { try { localStorage.setItem(STORE_KEY, JSON.stringify(v)); } catch (e) {} }
  // closed during this visit? (sessionStorage is cleared when the browser/tab session ends)
  function closedThisVisit() { try { return sessionStorage.getItem("psw_closed") === "1"; } catch (e) { return false; } }
  function markClosedThisVisit() { try { sessionStorage.setItem("psw_closed", "1"); } catch (e) {} }
  function shouldShow(settings) {
    var s = getState();
    if (s && s.played) return false;                 // already spun: never again
    if (closedThisVisit()) return false;             // closed it earlier in this visit
    if (!s || !s.closedAt) return true;
    var days = settings && settings.showAgainAfterDays != null ? Number(settings.showAgainAfterDays) : 3;
    if (!(days > 0)) return true;                    // 0 = show again on the next visit
    return Date.now() - s.closedAt > days * 86400000;
  }

  // ---------- backend calls ----------
  var DEMO_CFG = {
    settings: { title: "Spin to win!", subtitle: "Enter your email for a chance to win a discount on your order.", buttonText: "SPIN", popupDelaySeconds: 1, showAgainAfterDays: 3 },
    segments: [
      { label: "FREE Goodies", color: "#C1121F", textColor: "#FFFFFF" },
      { label: "Better luck", color: "#457B9D", textColor: "#FFFFFF" },
      { label: "FREE Accessory", color: "#1D3557", textColor: "#FFFFFF" },
      { label: "Better luck", color: "#E9C46A", textColor: "#FFFFFF" },
      { label: "5% OFF", color: "#2A9D8F", textColor: "#FFFFFF" },
      { label: "Better luck", color: "#457B9D", textColor: "#FFFFFF" },
      { label: "₹500 OFF", color: "#F4A261", textColor: "#FFFFFF" },
      { label: "₹100 OFF", color: "#6A4C93", textColor: "#FFFFFF" },
      { label: "Better luck", color: "#457B9D", textColor: "#FFFFFF" },
      { label: "₹1000 OFF", color: "#111111", textColor: "#FFFFFF" }
    ]
  };
  function getConfig() {
    if (API === "DEMO") return Promise.resolve(DEMO_CFG);
    return fetch(API + "/config").then(function (r) { return r.json(); });
  }
  function doSpin(email) {
    if (API === "DEMO") {
      var i = Math.floor(Math.random() * DEMO_CFG.segments.length);
      var lab = DEMO_CFG.segments[i].label;
      var none = /try again|better luck/i.test(lab);
      var isGift = /FREE/.test(lab);
      return new Promise(function (ok) {
        setTimeout(function () { ok({ index: i, label: lab, description: lab, win: !none, isGift: isGift,
          surprise: lab === "FREE Goodies",
          gift: isGift && lab !== "FREE Goodies" ? { id: 0, name: "Precihole merchandise (demo)", image: "" } : null,
          code: none ? null : "SPIN-DEMO1234", expires: "2026-12-31", manual: false }); }, 400);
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
      if (cfg && cfg.hideProducts) addHiddenIds(cfg.hideProducts);
      if (cfg && cfg.giftRules) setGiftRules(cfg.giftRules);
      if (cfg && cfg.excludeIds) EXCLUDE_IDS = cfg.excludeIds.map(Number);
      if (cfg && cfg.excludeNote) EXCLUDE_NOTE = cfg.excludeNote;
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
      onStore = true;
      Ecwid.OnPageLoaded.add(function (page) { pageType = String((page && page.type) || ""); });
      Ecwid.OnPageLoaded.add(blockHiddenProductPage);
      Ecwid.OnPageLoaded.add(checkGiftCart);
      Ecwid.OnPageLoaded.add(function (page) { verifySpinCoupon(page && page.type); });
      if (Ecwid.OnCartChanged) Ecwid.OnCartChanged.add(function (cart) {
        syncGiftsWithCoupon(cart);
        if (pageType === "CART" || /^CHECKOUT/.test(pageType)) setTimeout(function () { checkGiftCart({ type: pageType }); verifySpinCoupon(pageType); }, 900);
      });
      Ecwid.OnPageLoaded.add(function (page) {
        if (page && (page.type === "CART" || /^CHECKOUT/.test(String(page.type)))) {
          try { Ecwid.Cart.get(syncGiftsWithCoupon); } catch (e) {}
        }
      });
      Ecwid.OnAPILoaded.add(hideProductsInStore);
      Ecwid.OnAPILoaded.add(start);
      Ecwid.OnAPILoaded.add(watchCouponMinimum);
    } else if (tries++ < 50 && (document.querySelector('script[src*="ecwid.com"]') || tries < 6)) {
      // keep waiting only while an Ecwid store script is on the page (home, blog etc. start after ~1 s)
      setTimeout(waitForEcwid, 200);
    } else {
      start(); // Ecwid not found (e.g. a test page): start anyway
    }
  })();

  // ---------- free gifts: only with other products + the winner's coupon ----------
  // Default rule for Free Goodies; the backend sends the full list (incl. Free Accessory).
  var GIFT_RULES = [{ id: 884560430, coupon: "FREE GOODIES - Spin to Win gift", minOrder: 0 }];
  var EXCLUDE_IDS = [], EXCLUDE_NOTE = "";          // products Spin to Win codes don't apply to (PP75)
  function isExcluded(id) { return EXCLUDE_IDS.indexOf(Number(id)) >= 0; }
  function setGiftRules(rules) { if (rules && rules.length) GIFT_RULES = rules; }
  function ruleFor(id) {
    for (var i = 0; i < GIFT_RULES.length; i++) if (Number(GIFT_RULES[i].id) === Number(id)) return GIFT_RULES[i];
    return null;
  }
  function couponKey(name) { return String(name || "").split(" - ")[0].trim().toUpperCase(); }   // "FREE GOODIES"
  function checkGiftCart(page) {
    var type = String((page && page.type) || "");
    var atCheckout = /^CHECKOUT/.test(type), atCart = type === "CART";
    if (!atCheckout && !atCart) return;
    try {
      Ecwid.Cart.get(function (cart) {
        var items = (cart && cart.items) || [], gifts = [], paid = 0, hasExcl = false;
        items.forEach(function (it) {
          var pr = it.product || {}, rule = ruleFor(pr.id);
          if (isExcluded(pr.id)) hasExcl = true;
          if (rule) gifts.push(rule);
          else if (!isExcluded(pr.id) && (pr.selectedPrice || pr.price || 0) > 0) paid += (pr.selectedPrice || pr.price) * (it.quantity || 1);
        });
        if (!gifts.length) { hideToast(); return; }
        var applied = String((cart && cart.couponName) || "").toUpperCase();
        var bad = gifts.filter(function (g) {
          return paid <= 0 || applied.indexOf(couponKey(g.coupon)) < 0 || (g.minOrder > 0 && paid < g.minOrder);
        });
        if (!bad.length) { hideToast(); return; }
        var g = bad[0];
        var pp = hasExcl ? " (PP75 Champion Air Pistol doesn't count)" : "";
        var msg = paid <= 0
          ? (hasExcl ? "Free gifts can't be used with PP75 Champion Air Pistol. Please add other products to your cart, or remove the gift."
                     : "Your FREE gift can only be ordered together with other products. Please add products to your cart.")
          : (g.minOrder > 0 && paid < g.minOrder)
            ? "Your FREE gift needs an order of " + rupees(g.minOrder) + " or more" + pp + ". Add " + rupees(Math.ceil(g.minOrder - paid)) + " more, or remove the gift."
            : "Your FREE gift comes with your Spin to Win code. Please apply your code at checkout.";
        showToast(msg);
        if (atCheckout) { try { Ecwid.openPage("cart"); } catch (e) {} }
      });
    } catch (e) {}
  }
  // Like the other offers: the Spin to Win code decides. Code applied -> gift added to the cart;
  // code removed -> gift taken out. Customers can't keep a gift without its code.
  var syncing = false, lastSync = 0;
  function syncGiftsWithCoupon(cart) {
    if (syncing || !cart || !GIFT_RULES.length) return;
    var items = cart.items || [], applied = String(cart.couponName || "").toUpperCase(), paid = 0;
    items.forEach(function (it) {
      var pr = it.product || {};
      if (!ruleFor(pr.id) && !isExcluded(pr.id)) paid += (pr.selectedPrice || pr.price || 0) * (it.quantity || 1);
    });
    var toRemove = [], toAdd = null, removedName = "";
    GIFT_RULES.forEach(function (rule) {
      var has = applied.indexOf(couponKey(rule.coupon)) >= 0;
      var idx = [];
      items.forEach(function (it, i) { if (Number((it.product || {}).id) === Number(rule.id)) idx.push(i); });
      var qty = 0; idx.forEach(function (i) { qty += items[i].quantity || 1; });
      if (!has && idx.length) {                                   // gift without its code -> take it out
        toRemove = toRemove.concat(idx); removedName = (items[idx[0]].product || {}).name || "free gift";
      } else if (has && qty > 1) {                                 // more than one gift -> keep exactly one
        toRemove = toRemove.concat(idx); toAdd = toAdd || rule;
      } else if (has && !idx.length && paid > 0 && !(rule.minOrder > 0 && paid < rule.minOrder)) {
        toAdd = toAdd || rule;                                     // code applied -> add the gift
      }
    });
    if (!toRemove.length && !toAdd) return;
    if (Date.now() - lastSync < 800) return;           // avoid loops while Ecwid updates the cart
    lastSync = Date.now();
    syncing = true;
    var done = function () { syncing = false; };
    var add = function () {
      if (!toAdd) return done();
      try { Ecwid.Cart.addProduct({ id: Number(toAdd.id), quantity: 1, callback: function (ok) {
        done(); if (ok) showToast("Your FREE gift has been added to your cart. Merry Christmas! 🎄", true);
      } }); } catch (e) { done(); }
    };
    if (toRemove.length) {
      toRemove.sort(function (a, b) { return b - a; });
      try { Ecwid.Cart.removeProducts(toRemove, function () {
        if (!toAdd && removedName) showToast("The " + removedName + " comes with your Spin to Win code. Apply your code to get it.");
        add();
      }); } catch (e) { done(); }
    } else add();
  }

  var toasts = {};
  function showToast(msg, good, key, action) {
    key = key || "gift";
    var t = toasts[key];
    if (!t) {
      t = toasts[key] = el("div");
      t.style.cssText = "position:fixed;left:50%;transform:translateX(-50%);z-index:2147483647;max-width:92vw;width:520px;box-sizing:border-box;color:#fff;padding:12px 40px 12px 16px;border-radius:12px;box-shadow:0 8px 24px rgba(0,0,0,.3);font:600 15px/1.4 system-ui,-apple-system,Segoe UI,Roboto,sans-serif";
      t.style.top = (key === "gift" ? 16 : 96) + "px";
      var x = el("button", "", "&times;");
      x.style.cssText = "position:absolute;right:8px;top:6px;background:none;border:0;color:#fff;font-size:22px;cursor:pointer";
      x.onclick = function () { hideToast(key); };
      var b = el("button");
      b.style.cssText = "display:none;margin-top:8px;padding:7px 16px;border:0;border-radius:8px;background:#fff;color:#B3121F;font-weight:800;cursor:pointer";
      t.appendChild(el("span")); t.appendChild(b); t.appendChild(x);
      document.body.appendChild(t);
    }
    t.firstChild.textContent = "🎁 " + msg;
    t.style.background = good ? "#146B3A" : "#B3121F";
    var btn = t.childNodes[1];
    if (action) { btn.textContent = action.label; btn.onclick = action.run; btn.style.display = "block"; }
    else btn.style.display = "none";
    t.style.display = "block";
    clearTimeout(t._timer);
    if (good) t._timer = setTimeout(function () { hideToast(key); }, 6000);
  }
  function hideToast(key) { var t = toasts[key || "gift"]; if (t) t.style.display = "none"; }

  // ---------- Spin to Win codes work only for the signed-in winner ----------
  // The coupon name ends with the winner's email ("... - name@mail.com"). At the cart/checkout we
  // compare it with the customer signed in to the store; checkout is blocked until they match.
  function spinEmailOf(couponName) {
    var n = String(couponName || "");
    if (!/spin to win/i.test(n)) return null;
    var m = n.match(/ - ([^\s]+@[^\s]+)\s*$/);
    return m ? m[1].toLowerCase() : null;
  }
  function maskMail(e) {
    var p = String(e).split("@"); if (p.length < 2) return e;
    var u = p[0]; return (u.length <= 2 ? u[0] + "*" : u[0] + "*****" + u[u.length - 1]) + "@" + p[1];
  }
  function verifySpinCoupon(type) {
    type = String(type || pageType || "");
    if (type !== "CART" && !/^CHECKOUT/.test(type)) return;
    try {
      Ecwid.Cart.get(function (cart) {
        var spinEmail = spinEmailOf(cart && cart.couponName);
        if (!spinEmail) { hideToast("verify"); return; }
        var check = function (customer) {
          var me = customer && customer.email ? String(customer.email).trim().toLowerCase() : null;
          if (me === spinEmail) { hideToast("verify"); return; }
          var signIn = { label: "Sign in", run: function () { try { Ecwid.openPage("account", { returnurl: location.href }); } catch (e) {} } };
          showToast(me
            ? "This Spin to Win code belongs to " + maskMail(spinEmail) + ". You are signed in as " + maskMail(me) + ". Please sign in with the email you used to spin."
            : "Please sign in with " + maskMail(spinEmail) + " (the email you used to spin) to use this Spin to Win code.",
            false, "verify", signIn);
          if (/^CHECKOUT/.test(type)) { try { Ecwid.openPage("cart"); } catch (e) {} }
        };
        if (Ecwid.Customer && Ecwid.Customer.get) Ecwid.Customer.get(check); else check(null);
      });
    } catch (e) {}
  }

  // ---------- hide the gift product from the store ----------
  function isHiddenId(id) { return HIDE_PRODUCT_IDS.indexOf(Number(id)) >= 0; }
  function blockHiddenProductPage(page) {
    if (!page || String(page.type) !== "PRODUCT" || !isHiddenId(page.productId)) return;
    try { Ecwid.openPage("category", { id: 0 }); } catch (e) { try { history.back(); } catch (e2) {} }
  }
  var hiding = false, hideCss = null, hideScan = null;
  function addHiddenIds(ids) {
    var changed = false;
    (ids || []).forEach(function (id) { id = Number(id); if (id && HIDE_PRODUCT_IDS.indexOf(id) < 0) { HIDE_PRODUCT_IDS.push(id); changed = true; } });
    if (changed && hiding) { updateHideCss(); if (hideScan) hideScan(); }
  }
  function updateHideCss() {
    if (!hideCss) return;
    hideCss.textContent = HIDE_PRODUCT_IDS.length
      ? HIDE_PRODUCT_IDS.map(function (id) { return ".grid-product--id-" + id; }).join(",") + "{display:none!important}"
      : "";
  }
  function hideProductsInStore() {
    if (hiding || !document.body) return;
    hiding = true;
    // product cards in categories, search results and featured lists
    hideCss = el("style");
    document.head.appendChild(hideCss);
    updateHideCss();
    // anything else that links to the product (related products, recently viewed, widgets),
    // but never inside the cart / checkout, where the winner's gift must stay visible
    hideScan = function () {
      if (!HIDE_PRODUCT_IDS.length || /^(CART|CHECKOUT|ORDER)/.test(pageType)) return;
      var linkRe = new RegExp("(/p/|-p)(" + HIDE_PRODUCT_IDS.join("|") + ")(?![0-9])");
      var links = document.querySelectorAll('a[href*="' + HIDE_PRODUCT_IDS.join('"],a[href*="') + '"]');
      for (var i = 0; i < links.length; i++) {
        if (!linkRe.test(links[i].getAttribute("href") || "")) continue;
        var card = links[i].closest('.grid-product, [class*="related-products__item"], [class*="recently-viewed"] li, .ec-related-products li');
        if (card && !card.closest(".ec-cart, .ec-minicart, [class*='ec-cart']")) card.style.display = "none";
      }
    };
    var t = null;
    new MutationObserver(function () { if (!t) t = setTimeout(function () { t = null; hideScan(); }, 300); })
      .observe(document.body, { childList: true, subtree: true });
    hideScan();
  }

  // ---------- "Add ₹X more to use your coupon" ----------
  // Ecwid shows "The cart subtotal is too low for the entered coupon." when a coupon's
  // minimum order isn't reached. We swap that text for one that says how much to add.
  var LOW_RE = /subtotal is too low/i;
  var NOTAPPLY_RE = /doesn.t apply to the items/i;
  var ANY_RE = /subtotal is too low|doesn.t apply to the items/i;
  var watching = false;
  function watchCouponMinimum() {
    if (watching || !window.MutationObserver || !document.body) return;
    watching = true;
    var timer = null, busy = false;
    var check = function () {
      timer = null;
      if (busy) return;
      var node = findLowText();
      if (!node) return;
      busy = true;
      rewriteLow(node).then(function () { busy = false; }, function () { busy = false; });
    };
    new MutationObserver(function () {
      if (!timer) timer = setTimeout(check, 250);
    }).observe(document.body, { childList: true, subtree: true, characterData: true });
  }
  function findLowText() {
    var w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null), n;
    while ((n = w.nextNode())) { if (ANY_RE.test(n.nodeValue)) return n; }
    return null;
  }
  function findCouponCode(node) {
    var el = node.parentElement;
    for (var i = 0; i < 8 && el; i++) {
      var inputs = el.querySelectorAll("input");
      for (var j = 0; j < inputs.length; j++) {
        var v = (inputs[j].value || "").trim();
        if (/^[A-Za-z0-9-]{4,40}$/.test(v)) return v.toUpperCase();
      }
      el = el.parentElement;
    }
    var st = getState();
    return (st && st.code) || "";
  }
  function getCartSubtotal() {
    return new Promise(function (ok) {
      try {
        Ecwid.Cart.get(function (cart) {
          var sub = cart && cart.subtotal;
          var hasExcl = ((cart && cart.items) || []).some(function (it) { return isExcluded((it.product || {}).id); });
          if (typeof sub !== "number" || hasExcl) {
            sub = 0;
            ((cart && cart.items) || []).forEach(function (it) {
              var pr = it.product || {};
              if (isExcluded(pr.id)) return;
              sub += (pr.selectedPrice || pr.price || 0) * (it.quantity || 0);
            });
          }
          ok(sub);
        });
      } catch (e) { ok(null); }
    });
  }
  function getCouponInfo(code) {
    if (!code || API === "DEMO") return Promise.resolve(null);
    return fetch(API + "/coupon?code=" + encodeURIComponent(code))
      .then(function (r) { return r.ok ? r.json() : null; })
      .catch(function () { return null; });
  }
  function rupees(n) {
    try { return "₹" + Number(n).toLocaleString("en-IN", { maximumFractionDigits: 0 }); } catch (e) { return "₹" + Math.round(n); }
  }
  // what is in the cart besides PP75 (excluded) and the free gifts
  function getCartMix() {
    return new Promise(function (ok) {
      try {
        Ecwid.Cart.get(function (cart) {
          var hasExcl = false, other = 0;
          ((cart && cart.items) || []).forEach(function (it) {
            var pr = it.product || {};
            if (isExcluded(pr.id)) { hasExcl = true; return; }
            if (ruleFor(pr.id)) return;
            other += (pr.selectedPrice || pr.price || 0) * (it.quantity || 1);
          });
          ok({ hasExcl: hasExcl, other: other });
        });
      } catch (e) { ok({ hasExcl: false, other: 0 }); }
    });
  }
  function rewriteLow(textNode) {
    var code = findCouponCode(textNode);
    var notApply = NOTAPPLY_RE.test(textNode.nodeValue);
    return Promise.all([getCouponInfo(code), getCartSubtotal(), getCartMix()]).then(function (v) {
      var info = v[0] || {}, sub = v[1], mix = v[2] || {}, msg = null, giftBtn = false;
      var isSpin = /^SPIN-/i.test(code);
      var pp75Only = isSpin && mix.hasExcl && !(mix.other > 0);
      if (pp75Only && EXCLUDE_NOTE) {
        // only PP75 (+ maybe the gift) in the cart: no Spin to Win code or gift on it
        msg = "Spin to Win codes and free gifts can't be used on PP75 Champion Air Pistol. Add other products to your cart to use this code.";
      } else if (notApply && isSpin && !info.giftId && EXCLUDE_NOTE) {
        msg = "This Spin to Win code can't be used on PP75 Champion Air Pistol. Add other products to use it.";
      } else if (notApply && info.giftId) {
        var need = Number(info.minOrder) || 0;
        if (need > 0 && mix.other < need) {
          msg = "This code is for your FREE gift" + (info.giftName ? " (" + info.giftName + ")" : "") +
                ". It needs an order of " + rupees(need) + " or more" + (mix.hasExcl ? " (PP75 Champion Air Pistol doesn't count)" : "") +
                ". Add " + rupees(Math.ceil(need - mix.other)) + " more.";
        } else {
          msg = "This code is for your FREE gift" + (info.giftName ? " (" + info.giftName + ")" : "") +
                ". Add it to your cart first, then click Apply again.";
          giftBtn = true;
        }
      } else if (notApply && v[0]) {
        msg = "This Spin to Win code can't be used on the products in your cart. Some products are not part of this offer.";
      } else if (!notApply) {
        var min = info.minOrder;
        msg = (min && sub != null && min > sub)
          ? "Add " + rupees(Math.ceil(min - sub)) + " more to use your coupon " + code + " (minimum order " + rupees(min) + ")."
          : "Add more items to your cart to use this coupon.";
      }
      if (!msg || !ANY_RE.test(textNode.nodeValue)) return;     // leave other messages alone
      textNode.nodeValue = msg;                                 // change only Ecwid's text
      if (giftBtn) addGiftButton(textNode.parentElement, info);
    });
  }
  function addGiftButton(near, info) {
    if (!near || !near.parentElement || near.parentElement.querySelector(".psw-addgift")) return;
    var b = document.createElement("button");
    b.type = "button";
    b.className = "psw-addgift";
    b.textContent = "🎁 Add my free gift to cart";
    b.style.cssText = "margin:6px 0 2px;padding:8px 14px;border:0;border-radius:8px;background:#B3121F;color:#fff;font-weight:700;cursor:pointer;font-size:14px";
    b.onclick = function () {
      b.disabled = true; b.textContent = "Adding…";
      try {
        Ecwid.Cart.addProduct({ id: Number(info.giftId), quantity: 1, callback: function (ok) {
          b.textContent = ok ? "Added ✓ Now click Apply again" : "Sorry, the gift is out of stock";
        } });
      } catch (e) { b.disabled = false; b.textContent = "🎁 Add my free gift to cart"; }
    };
    near.parentElement.insertBefore(b, near.nextSibling);
  }

  // ---------- popup UI ----------
  var CSS =
    ".psw-overlay{position:fixed;inset:0;background:rgba(10,15,30,.6);z-index:2147483647;display:flex;align-items:flex-start;justify-content:center;padding:16px;overflow-y:auto;overflow-x:hidden;-webkit-overflow-scrolling:touch;caret-color:transparent;font-family:inherit;animation:psw-fade .25s ease}" +
    "@keyframes psw-fade{from{opacity:0}to{opacity:1}}" +
    ".psw-card{position:relative;margin:auto;background:#fff;border-radius:16px;max-width:760px;width:100%;display:flex;gap:24px;align-items:center;padding:28px;box-shadow:0 20px 60px rgba(0,0,0,.35);box-sizing:border-box}" +
    ".psw-wheelbox{position:relative;flex:0 0 auto;width:320px;height:320px}" +
    ".psw-wheelbox canvas{width:320px;height:320px;display:block}" +
    ".psw-pointer{position:absolute;top:-6px;left:50%;transform:translateX(-50%);width:0;height:0;border-left:16px solid transparent;border-right:16px solid transparent;border-top:30px solid #111;filter:drop-shadow(0 2px 2px rgba(0,0,0,.3));z-index:2}" +
    ".psw-side{flex:1 1 auto;min-width:0;color:#1d1d1f}" +
    ".psw-side h2{margin:0 0 8px;font-size:28px;line-height:1.15}" +
    ".psw-side p{margin:0 0 16px;font-size:15px;line-height:1.45;color:#444}" +
    ".psw-input{caret-color:auto;width:100%;box-sizing:border-box;padding:12px 14px;border:1px solid #ccc;border-radius:10px;font-size:16px;margin-bottom:10px}" +
    ".psw-btn{width:100%;padding:13px 16px;border:0;border-radius:10px;background:#E63946;color:#fff;font-size:17px;font-weight:700;letter-spacing:.5px;cursor:pointer}" +
    ".psw-btn[disabled]{opacity:.6;cursor:default}" +
    ".psw-err{color:#c0392b;font-size:14px;min-height:18px;margin-top:8px}" +
    ".psw-close{position:absolute;top:10px;right:14px;background:none;border:0;font-size:26px;line-height:1;color:#888;cursor:pointer}" +
    ".psw-code{display:flex;gap:8px;margin:12px 0 6px}" +
    ".psw-code input{cursor:default;outline:none;flex:1;font-size:20px;font-weight:700;letter-spacing:1px;text-align:center;padding:10px;border:2px dashed #E63946;border-radius:10px;background:#fff7f7;color:#1d1d1f;min-width:0}" +
    ".psw-code button{padding:0 16px;border:0;border-radius:10px;background:#1D3557;color:#fff;font-weight:600;cursor:pointer}" +
    ".psw-small{font-size:13px;color:#666}" +
    ".psw-note{font-size:12px;color:#888;margin-top:10px}" +
    ".psw-mailbox{margin:10px 0 4px;padding:12px 14px;border-radius:10px;background:#F2FBF5;border:2px dashed #146B3A;color:#1d1d1f;font-size:15px;line-height:1.45;text-align:left}" +
    ".psw-mailbox span{display:block;margin-top:4px;font-size:13px;color:#555}" +
    ".psw-remind{position:fixed;inset:0;z-index:20;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(6,12,30,.55);animation:psw-fade .2s ease}" +
    ".psw-remind-box{position:relative;background:#FFFCF7;border-radius:16px;max-width:400px;width:100%;box-sizing:border-box;padding:24px 22px 18px;text-align:center;box-shadow:0 20px 60px rgba(0,0,0,.45);border-top:8px solid #B3121F;color:#1d1d1f}" +
    ".psw-remind-box h3{margin:8px 0 6px;font-size:22px;color:#B3121F}" +
    ".psw-remind-box p{margin:0 0 12px;font-size:15px;line-height:1.45;color:#444}" +
    ".psw-remind-code{font-size:22px;font-weight:800;letter-spacing:1px;padding:10px;border:2px dashed #146B3A;border-radius:10px;background:#F2FBF5;margin-bottom:6px;user-select:all}" +
    ".psw-remind-box .psw-btn{background:linear-gradient(180deg,#1A8A4A,#11603A);animation:none}" +
    ".psw-remind-skip{display:block;width:100%;margin-top:8px;padding:8px;background:none;border:0;color:#666;font-size:14px;text-decoration:underline;cursor:pointer}" +
    // ---- Christmas theme ----
    ".psw-xmas{background:radial-gradient(ellipse at 50% 0%,rgba(28,52,104,.94),rgba(6,12,30,.96) 70%)}" +
    ".psw-moon{position:absolute;top:5%;right:7%;width:70px;height:70px;border-radius:50%;background:radial-gradient(circle at 35% 35%,#FFFBE6,#F3D9A4);box-shadow:0 0 50px 14px rgba(255,236,180,.35);z-index:0}" +
    ".psw-sleigh{position:fixed;bottom:3%;left:0;width:380px;z-index:0;filter:drop-shadow(0 0 10px rgba(255,236,190,.35));animation:psw-fly 14s linear infinite}" +
    ".psw-sleigh svg{width:100%;display:block;overflow:visible;position:relative;z-index:1;animation:psw-glide 1.6s ease-in-out infinite}" +
    "@keyframes psw-fly{0%{transform:translate(-420px,3px) rotate(-1deg)}25%{transform:translate(22vw,-4px) rotate(1deg)}50%{transform:translate(48vw,2px) rotate(-.5deg)}75%{transform:translate(74vw,-4px) rotate(1deg)}100%{transform:translate(110vw,2px) rotate(-1deg)}}" +
    "@keyframes psw-glide{0%,100%{transform:translateY(0) rotate(-1deg)}50%{transform:translateY(-6px) rotate(1.5deg)}}" +
    ".psw-deer{transform-box:fill-box;transform-origin:50% 50%;animation:psw-gallop .44s ease-in-out infinite alternate}" +
    "@keyframes psw-gallop{from{transform:translateY(2px) rotate(-3deg)}to{transform:translateY(-6px) rotate(4deg)}}" +
    ".psw-legF,.psw-legB{transform-box:fill-box;transform-origin:50% 0;animation:psw-run .44s ease-in-out infinite alternate}" +
    ".psw-legB{animation-name:psw-runB}" +
    "@keyframes psw-run{from{transform:rotate(-38deg)}to{transform:rotate(28deg)}}" +
    "@keyframes psw-runB{from{transform:rotate(30deg)}to{transform:rotate(-34deg)}}" +
    ".psw-nose{filter:drop-shadow(0 0 4px #FF2D2D) drop-shadow(0 0 8px #FF6B6B);animation:psw-glow 1s ease-in-out infinite alternate}" +
    "@keyframes psw-glow{from{opacity:.75}to{opacity:1}}" +
    ".psw-sarm{transform-box:fill-box;transform-origin:0% 50%;animation:psw-swave .7s ease-in-out infinite alternate}" +
    "@keyframes psw-swave{from{transform:rotate(-14deg)}to{transform:rotate(10deg)}}" +
    ".psw-dust{position:absolute;left:3%;color:#FFE9A8;text-shadow:0 0 6px #FFD36B;animation:psw-dust 1.3s linear infinite;z-index:0}" +
    "@keyframes psw-dust{0%{opacity:0;transform:translate(0,0) scale(1)}15%{opacity:1}100%{opacity:0;transform:translate(-150px,18px) scale(.3) rotate(180deg)}}" +
    ".psw-xmas .psw-card{max-width:840px;background:#FFFCF7;overflow:hidden;padding:104px 28px 40px 96px;z-index:1}" +
    ".psw-band{position:absolute;left:0;right:0;top:0;height:52px;background:#2B2B2B;display:flex;align-items:center;justify-content:center;gap:10px;color:#F3D9A4;font-size:13px;letter-spacing:2px;text-transform:uppercase;z-index:3}" +
    ".psw-band img{height:26px;display:block}" +
    ".psw-band:after{content:'';position:absolute;left:0;right:0;bottom:-10px;height:10px;background:repeating-linear-gradient(135deg,#B3121F 0 14px,#fff 14px 28px,#146B3A 28px 42px,#fff 42px 56px)}" +
    ".psw-orn{position:absolute;top:62px;width:2px;background:#C9A227;transform-origin:top center;animation:psw-swing 2.8s ease-in-out infinite;z-index:2}" +
    ".psw-orn:after{content:'';position:absolute;bottom:-15px;left:-7px;width:16px;height:16px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#fff 0 2px,var(--c) 3px);box-shadow:0 0 8px var(--c)}" +
    ".psw-orn:before{content:'';position:absolute;bottom:-2px;left:-3px;width:8px;height:4px;background:#C9A227;border-radius:1px}" +
    "@keyframes psw-swing{0%,100%{transform:rotate(9deg)}50%{transform:rotate(-9deg)}}" +
    ".psw-drift{position:absolute;left:0;right:0;bottom:0;height:34px;z-index:3;pointer-events:none}" +
    ".psw-xmas .psw-side h2{color:#B3121F;display:flex;align-items:center;gap:10px}" +
    ".psw-xmas .psw-side h2 svg{flex:0 0 auto}" +
    ".psw-xmas .psw-close{color:#F3D9A4;top:12px;z-index:6}" +
    ".psw-xmas .psw-btn{background:linear-gradient(180deg,#1A8A4A,#11603A);animation:psw-pulse 1.8s infinite}" +
    ".psw-xmas .psw-btn[disabled]{animation:none}" +
    "@keyframes psw-pulse{0%{box-shadow:0 0 0 0 rgba(26,138,74,.6)}70%{box-shadow:0 0 0 14px rgba(26,138,74,0)}100%{box-shadow:0 0 0 0 rgba(26,138,74,0)}}" +
    ".psw-xmas .psw-code input{border-color:#146B3A;background:#F2FBF5}" +
    ".psw-xmas .psw-code button{background:#B3121F}" +
    ".psw-xmas .psw-pointer{border-top-color:#D4A017}" +
    ".psw-snow{position:absolute;inset:0;pointer-events:none;overflow:hidden;z-index:0}" +
    ".psw-flake{position:absolute;top:-24px;color:#fff;opacity:.9;text-shadow:0 0 4px rgba(255,255,255,.8);animation:psw-fall linear infinite}" +
    "@keyframes psw-fall{0%{transform:translate(0,-24px) rotate(0)}50%{transform:translate(18px,50vh) rotate(180deg)}100%{transform:translate(-12px,105vh) rotate(360deg)}}" +
    ".psw-bulb{position:absolute;width:10px;height:10px;margin:-5px 0 0 -5px;border-radius:50%;z-index:3;box-shadow:0 0 8px 2px currentColor;background:currentColor;animation:psw-twinkle 1.2s ease-in-out infinite}" +
    "@keyframes psw-twinkle{0%,100%{opacity:1}50%{opacity:.35}}" +
    ".psw-spinning .psw-bulb{animation-duration:.25s}" +
    // Santa
    ".psw-santa{position:absolute;left:-90px;bottom:-34px;width:124px;height:155px;z-index:5;transform-origin:50% 100%;animation:psw-bob 2.4s ease-in-out infinite}" +
    ".psw-santa svg{width:100%;height:100%;display:block;overflow:visible}" +
    "@keyframes psw-bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-4px)}}" +
    ".psw-arm{transform-box:fill-box;transform-origin:0% 50%;transform:rotate(-30deg)}" +
    ".psw-santa.psw-push{animation:psw-lean 1s ease-in-out}" +
    "@keyframes psw-lean{0%{transform:none}30%{transform:rotate(-6deg) translateX(-4px)}60%{transform:rotate(9deg) translateX(10px)}100%{transform:none}}" +
    ".psw-push .psw-arm{animation:psw-shove 1s ease-in-out forwards}" +
    "@keyframes psw-shove{0%{transform:rotate(-30deg)}30%{transform:rotate(-75deg)}60%{transform:rotate(30deg)}100%{transform:rotate(-15deg)}}" +
    ".psw-santa.psw-cheer{animation:psw-jump .5s ease-in-out 3}" +
    "@keyframes psw-jump{0%,100%{transform:translateY(0)}50%{transform:translateY(-14px)}}" +
    ".psw-cheer .psw-arm{animation:psw-wave .3s ease-in-out 10 alternate}" +
    "@keyframes psw-wave{from{transform:rotate(-95deg)}to{transform:rotate(-55deg)}}" +
    ".psw-bubble{position:absolute;left:-84px;bottom:124px;background:#fff;color:#B3121F;font-weight:800;font-size:14px;padding:7px 11px;border-radius:14px;box-shadow:0 4px 12px rgba(0,0,0,.25);opacity:0;transform:scale(.5);transform-origin:20% 100%;transition:opacity .2s,transform .25s cubic-bezier(.3,1.7,.5,1);z-index:6;white-space:nowrap;pointer-events:none}" +
    ".psw-bubble:after{content:'';position:absolute;left:26px;bottom:-7px;border:7px solid transparent;border-bottom:0;border-top-color:#fff}" +
    ".psw-bubble.psw-show{opacity:1;transform:scale(1)}" +
    // win burst
    ".psw-burst{position:absolute;inset:0;pointer-events:none;overflow:hidden;z-index:7}" +
    ".psw-piece{position:absolute;top:-34px;animation:psw-drop linear forwards}" +
    "@keyframes psw-drop{0%{transform:translateY(0) rotate(0)}100%{transform:translateY(620px) rotate(600deg);opacity:.2}}" +
    ".psw-deco{position:absolute;font-size:28px;line-height:1;z-index:4;pointer-events:none}" +
    // ---- gift box (FREE Goodies / gift prizes) ----
    ".psw-giftbox{position:relative;width:150px;height:132px;margin:2px auto 6px}" +
    ".psw-gb-rays{position:absolute;left:50%;top:44%;width:190px;height:190px;margin:-95px 0 0 -95px;border-radius:50%;background:repeating-conic-gradient(rgba(242,194,48,.55) 0 10deg,rgba(242,194,48,0) 10deg 24deg);opacity:0;animation:psw-rays 6s linear infinite,psw-in .4s ease 1.1s forwards;-webkit-mask:radial-gradient(circle,#000 30%,transparent 70%);mask:radial-gradient(circle,#000 30%,transparent 70%)}" +
    "@keyframes psw-rays{to{transform:rotate(360deg)}}" +
    "@keyframes psw-in{to{opacity:1}}" +
    ".psw-gb-prize{position:absolute;left:50%;top:64px;width:78px;height:78px;margin-left:-39px;border-radius:50%;background:#fff;box-shadow:0 0 0 4px #F2C230,0 6px 18px rgba(0,0,0,.25);display:flex;align-items:center;justify-content:center;font-size:40px;overflow:hidden;opacity:0;transform:scale(.3);animation:psw-prize .7s cubic-bezier(.3,1.6,.5,1) 1.05s forwards;z-index:1}" +
    ".psw-gb-prize img{width:100%;height:100%;object-fit:cover}" +
    "@keyframes psw-prize{to{opacity:1;top:0;transform:scale(1)}}" +
    ".psw-gb-box{position:absolute;left:50%;bottom:0;width:96px;height:62px;margin-left:-48px;background:linear-gradient(180deg,#D0152A,#9E0F1E);border-radius:4px;z-index:2;animation:psw-shake .9s ease-in-out}" +
    ".psw-gb-box:before{content:'';position:absolute;left:50%;top:0;bottom:0;width:16px;margin-left:-8px;background:linear-gradient(90deg,#E8B520,#F7D35A,#E8B520)}" +
    ".psw-gb-lid{position:absolute;left:50%;bottom:58px;width:108px;height:22px;margin-left:-54px;background:linear-gradient(180deg,#E01B32,#B3121F);border-radius:4px;z-index:3;transform-origin:15% 100%;animation:psw-shake .9s ease-in-out,psw-lid .55s cubic-bezier(.3,1.5,.5,1) .9s forwards}" +
    ".psw-gb-lid:before{content:'';position:absolute;left:50%;top:0;bottom:0;width:16px;margin-left:-8px;background:linear-gradient(90deg,#E8B520,#F7D35A,#E8B520)}" +
    ".psw-gb-bow{position:absolute;left:50%;top:-20px;width:44px;height:22px;margin-left:-22px}" +
    ".psw-gb-bow:before,.psw-gb-bow:after{content:'';position:absolute;top:2px;width:20px;height:16px;border:5px solid #F2C230;border-radius:50% 50% 10% 50%;box-sizing:border-box}" +
    ".psw-gb-bow:before{left:0;transform:rotate(-20deg)}.psw-gb-bow:after{right:0;transform:scaleX(-1) rotate(-20deg)}" +
    "@keyframes psw-shake{0%,100%{transform:rotate(0)}15%{transform:rotate(-6deg)}30%{transform:rotate(6deg)}45%{transform:rotate(-5deg)}60%{transform:rotate(5deg)}75%{transform:rotate(-3deg)}}" +
    "@keyframes psw-lid{to{transform:translate(-30px,-46px) rotate(-28deg)}}" +
    ".psw-gb-spark{position:absolute;color:#F2C230;font-size:16px;opacity:0;animation:psw-spark 1.4s ease-out 1.1s infinite;z-index:4}" +
    "@keyframes psw-spark{0%{opacity:0;transform:scale(.2)}30%{opacity:1;transform:scale(1.1)}100%{opacity:0;transform:scale(.4) translateY(-14px)}}" +
    ".psw-gift-name{font-weight:700;color:#1d1d1f;font-size:18px;margin:2px 0 6px}" +
    ".psw-btn-gift{background:linear-gradient(180deg,#E01B32,#B3121F)!important;animation:none!important;margin-top:10px}" +
    "@media (prefers-reduced-motion:reduce){.psw-gb-box,.psw-gb-lid,.psw-gb-rays,.psw-gb-spark{animation:none!important}.psw-gb-prize{animation:none!important;opacity:1;top:0;transform:none}.psw-gb-lid{transform:translate(-30px,-46px) rotate(-28deg)}}" +
    "@media (prefers-reduced-motion:reduce){.psw-flake,.psw-sleigh{display:none}.psw-bulb,.psw-orn,.psw-santa,.psw-xmas .psw-btn{animation:none!important}}" +
    "@media (max-width:640px){.psw-deco{display:none}.psw-giftbox{transform:scale(.85);margin:-8px auto -6px}.psw-xmas .psw-card{padding:92px 16px 34px}.psw-band span{display:none}.psw-santa{left:-50px;bottom:-6px;width:80px;height:100px}.psw-bubble{left:-40px;bottom:96px;font-size:12px}.psw-xmas .psw-wheelbox{margin-bottom:8px}.psw-sleigh{width:250px}.psw-moon{width:44px;height:44px}.psw-card{flex-direction:column;padding:20px 16px;gap:12px}.psw-wheelbox,.psw-wheelbox canvas{width:260px;height:260px}.psw-side{width:100%;text-align:center}.psw-side h2{font-size:22px}}";

  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }

  var wonResult = null, codeCopied = false, reminded = false;   // for the "save your code" reminder
  var savedOverflow = null;
  function lockPageScroll() {
    if (savedOverflow !== null) return;
    savedOverflow = [document.documentElement.style.overflow, document.body.style.overflow];
    document.documentElement.style.overflow = "hidden";
    document.body.style.overflow = "hidden";
  }
  function closeOverlay() {
    var o = document.querySelector(".psw-overlay");
    if (o) o.remove();
    if (goStoreAfterClose && !onStore) { goStoreAfterClose = false; location.href = STORE_URL; }
    if (savedOverflow !== null) {
      document.documentElement.style.overflow = savedOverflow[0];
      document.body.style.overflow = savedOverflow[1];
      savedOverflow = null;
    }
  }

  function copyText(text, input) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(text).catch(function () { legacy(); });
    } catch (e) {}
    legacy();
    return Promise.resolve();
    function legacy() {
      var t = input || document.createElement("input");
      if (!input) { t.value = text; t.style.position = "fixed"; t.style.opacity = "0"; document.body.appendChild(t); }
      t.select(); try { document.execCommand("copy"); } catch (e) {}
      if (!input) t.remove();
    }
  }

  // Before closing: if a code was won and not copied, remind the customer to save it (once)
  function requestClose() {
    var overlay = document.querySelector(".psw-overlay");
    if (!overlay) return;
    if (!wonResult || codeCopied || reminded) return closeOverlay();
    reminded = true;
    var r = el("div", "psw-remind");
    r.innerHTML =
      '<div class="psw-remind-box" role="dialog" aria-label="Save your coupon code">' +
        '<div style="font-size:38px;line-height:1">🎁</div>' +
        "<h3>Don't lose your coupon!</h3>" +
        "<p>Copy your code and save it (a note or screenshot works). You'll need it at checkout.</p>" +
        '<div class="psw-remind-code">' + esc(wonResult.code) + "</div>" +
        (wonResult.expires ? '<div class="psw-small">Valid until ' + esc(wonResult.expires) + " · one order only</div>" : "") +
        '<button class="psw-btn" data-r="copy" style="margin-top:14px">Copy code &amp; close</button>' +
        '<button class="psw-remind-skip" data-r="skip">I\'ve saved it, close</button>' +
      "</div>";
    overlay.appendChild(r);
    r.querySelector('[data-r="copy"]').onclick = function () {
      var b = this; codeCopied = true;
      copyText(wonResult.code).then(function () {
        b.textContent = "Copied! ✓";
        setTimeout(closeOverlay, 700);
      });
    };
    r.querySelector('[data-r="skip"]').onclick = closeOverlay;
    r.addEventListener("click", function (e) { if (e.target === r) r.remove(); });   // click outside = back to popup
  }

  function openPopup(cfg) {
    if (document.querySelector(".psw-overlay")) return;
    var st = cfg.settings || {};
    var segs = cfg.segments;
    var theme = THEMES[THEME];
    if (theme) {
      st = Object.assign({}, st, { title: theme.title, subtitle: theme.subtitle, buttonText: theme.buttonText });
      segs = segs.map(function (sg, i) {
        var pc = theme.palette[i % theme.palette.length];
        // avoid two equal colours meeting where the wheel closes
        if (i === segs.length - 1 && segs.length % theme.palette.length === 1) pc = theme.palette[1];
        return Object.assign({}, sg, { color: pc.color, textColor: pc.textColor });
      });
    }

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
      '<div class="psw-note">' + (cfg.emailCodes ? "📧 Your code will be sent to this email. One spin per email." : "One spin per email. Coupons are single-use.") + '</div>';

    wheelBox.appendChild(pointer); wheelBox.appendChild(canvas);
    card.appendChild(close); card.appendChild(wheelBox); card.appendChild(side);
    overlay.appendChild(card); document.body.appendChild(overlay);
    lockPageScroll();
    var fx = theme ? decorateChristmas(overlay, card, wheelBox) : null;

    var wheel = makeWheel(canvas, segs, theme && theme.target);
    wheel.draw(0);

    // slow "attract" rotation until the customer spins
    var idle = !!theme && !(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);
    (function idleLoop() {
      if (!idle || !document.body.contains(canvas)) return;
      wheel.draw(wheel.current() + 0.0045);
      requestAnimationFrame(idleLoop);
    })();

    var input = side.querySelector(".psw-input");
    var btn = side.querySelector(".psw-btn");
    var err = side.querySelector(".psw-err");
    var spinning = false;

    function closePopup() {
      if (spinning) return;
      var s = getState() || {};
      if (!s.played) { setState({ closedAt: Date.now() }); markClosedThisVisit(); }
      requestClose();
    }
    close.onclick = closePopup;
    overlay.addEventListener("click", function (e) { if (e.target === overlay) closePopup(); });

    btn.onclick = function () {
      var email = input.value.trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) { err.textContent = "Please enter a valid email address."; return; }
      err.textContent = "";
      btn.disabled = true; btn.textContent = "Spinning…"; spinning = true;

      doSpin(email).then(function (res) {
        idle = false;
        var show = function () {
          spinning = false;
          setState({ played: true, code: res.code || null });
          showResult(side, res);
          if (fx && !res.alreadyPlayed) fx.afterSpin(res);
        };
        if (res.alreadyPlayed) { wheel.draw(wheel.angleFor(res.index)); show(); }
        else if (fx) fx.beforeSpin(function () { wheel.spinTo(res.index, show); });
        else wheel.spinTo(res.index, show);
      }).catch(function (e) {
        spinning = false; btn.disabled = false; btn.textContent = st.buttonText || "SPIN";
        err.textContent = e.message || "Something went wrong. Please try again.";
      });
    };
  }

  function giftBoxHTML(gift) {
    var prize = gift && gift.image
      ? '<img alt="" src="' + esc(gift.image) + '">'
      : (gift && gift.mystery ? '<span style="font-size:46px;font-weight:900;color:#B3121F;font-family:Georgia,serif">?</span>' : "🌟");
    return '<div class="psw-giftbox">' +
      '<div class="psw-gb-rays"></div>' +
      '<div class="psw-gb-prize">' + prize + '</div>' +
      '<div class="psw-gb-box"></div>' +
      '<div class="psw-gb-lid"><div class="psw-gb-bow"></div></div>' +
      '<span class="psw-gb-spark" style="left:6px;top:30px">✦</span>' +
      '<span class="psw-gb-spark" style="right:4px;top:18px;animation-delay:1.4s">✦</span>' +
      '<span class="psw-gb-spark" style="right:20px;top:70px;animation-delay:1.7s">✧</span>' +
      '<span class="psw-gb-spark" style="left:22px;top:84px;animation-delay:1.25s">✧</span>' +
      '</div>';
  }

  function copyButton(side, code) {
    var codeInput = side.querySelector(".psw-code input");
    var copyBtn = side.querySelector(".psw-code button");
    if (!copyBtn) return;
    copyBtn.onclick = function () {
      codeCopied = true;
      var done = function () { copyBtn.textContent = "Copied!"; };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(code).then(done, function () { codeInput.select(); document.execCommand("copy"); done(); });
      else { codeInput.select(); document.execCommand("copy"); done(); }
    };
  }

  function showResult(side, res) {
    wonResult = res && res.code ? res : null; codeCopied = false; reminded = false;
    try { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); } catch (e) {}
    var offer = esc(res.description || res.label);
    var isWin = res.win !== undefined ? res.win : !!res.code;
    var isGift = res.isGift || /FREE/i.test(res.label || "");
    var gift = res.gift || null;
    var hasCode = !!(res.code || res.emailed);
    var thisCode = res.emailed ? "the code from your email" : "this code";
    var codeBox = res.emailed
      ? '<div class="psw-mailbox">📧 ' +
          (res.alreadyPlayed
            ? (res.resent ? "We've sent your code again to <b>" + esc(res.sentTo) + "</b>." : "Your code was sent to <b>" + esc(res.sentTo) + "</b>.")
            : "Your code has been sent to <b>" + esc(res.sentTo) + "</b>.") +
          '<span>Check your inbox and spam folder.' + (res.expires ? " Valid until " + esc(res.expires) + " · one order only." : "") +
          " Sign in to the store with this email at checkout to use it." + (EXCLUDE_NOTE ? " " + esc(EXCLUDE_NOTE) + "." : "") + "</span></div>"
      : res.code
        ? '<div class="psw-code"><input readonly value="' + esc(res.code) + '"><button>Copy</button></div>' +
          '<div class="psw-small">' + (res.expires ? "Valid until " + esc(res.expires) + " · one order only · " : "") +
          "sign in with the email you used to spin" + (EXCLUDE_NOTE ? " · " + esc(EXCLUDE_NOTE) : "") + "</div>"
        : "";
    var heading = res.alreadyPlayed ? "You already played!" : "🎉 Congratulations!";

    if (isWin && hasCode && isGift && res.surprise) {
      side.innerHTML =
        giftBoxHTML({ mystery: true }) +
        '<h2 style="justify-content:center;text-align:center">' + heading + "</h2>" +
        '<div class="psw-gift-name" style="text-align:center">You\'ve won FREE Precihole goodies! 🎁</div>' +
        '<p style="margin-bottom:4px;text-align:center">Apply ' + thisCode + ' at checkout and we\'ll pack a <b>surprise gift</b> with your order:</p>' +
        codeBox +
        '<button class="psw-btn" style="margin-top:12px">Continue shopping</button>';
      copyButton(side, res.code);
    } else if (isWin && hasCode && isGift) {
      var how, giftBtn = "";
      if (gift && !res.manual) {
        how = "Apply " + thisCode + " at checkout and your FREE gift will be <b>added to your order automatically</b>" +
              (res.minOrder > 0 ? " (on orders of <b>" + rupees(res.minOrder) + "</b> and above)" : "") + ":";
      } else {
        how = "Write " + thisCode + " in the <b>order comments</b> at checkout and we will add your gift to the order:";
      }
      side.innerHTML =
        giftBoxHTML(gift) +
        '<h2 style="justify-content:center;text-align:center">' + heading + "</h2>" +
        (gift && gift.name ? '<div class="psw-gift-name" style="text-align:center">Your FREE gift: ' + esc(gift.name) + "</div>"
                           : '<p style="font-size:17px;color:#1d1d1f;font-weight:600;text-align:center;margin-bottom:6px">' + offer + "</p>") +
        '<p style="margin-bottom:4px">' + how + "</p>" +
        codeBox + giftBtn +
        '<button class="psw-btn" style="margin-top:10px">Continue shopping</button>';
      copyButton(side, res.code);
      var gb = side.querySelector("[data-psw-gift]");
      if (gb) gb.onclick = function () {
        gb.disabled = true; gb.textContent = "Adding…";
        try {
          Ecwid.Cart.addProduct({ id: Number(gift.id), quantity: 1, callback: function (ok) {
            gb.textContent = ok ? "Added to cart ✓" : "Sorry, this gift is out of stock";
          } });
        } catch (e) { gb.disabled = false; gb.textContent = "Add my free gift to cart 🎁"; }
      };
    } else if (isWin && hasCode) {
      var how2 = res.manual
        ? "Write " + thisCode + " in the <b>order comments</b> at checkout and we will add your gift to the order:"
        : "Use " + thisCode + " at checkout" + (res.minOrder > 0 ? " (minimum order <b>" + rupees(res.minOrder) + "</b>)" : "") + ":";
      side.innerHTML =
        "<h2>" + heading + "</h2>" +
        '<p style="font-size:17px;color:#1d1d1f;font-weight:600">' + offer + "</p>" +
        "<p>" + how2 + "</p>" + codeBox +
        '<button class="psw-btn" style="margin-top:16px">Continue shopping</button>';
      copyButton(side, res.code);
    } else {
      side.innerHTML =
        "<h2>" + (res.alreadyPlayed ? "You already played" : "So close!") + "</h2>" +
        "<p>" + offer + "</p>" +
        '<button class="psw-btn" style="margin-top:8px">Continue shopping</button>';
    }
    // crosshair back in the heading for the Christmas look
    var h2 = side.querySelector("h2");
    if (THEMES[THEME] && h2 && !isGift) h2.insertAdjacentHTML("afterbegin", CROSSHAIR);
    var lastBtn = side.querySelector(".psw-btn:last-child");
    if (!onStore) lastBtn.textContent = "Shop now";          // home page, blog etc.: take them to the store
    lastBtn.onclick = function () {
      if (!onStore) goStoreAfterClose = true;
      requestClose();
    };
  }

  // ---------- Christmas decorations ----------
  var SANTA_SVG =
    '<svg viewBox="0 0 124 155" aria-hidden="true">' +
    // boots + legs
    '<rect x="38" y="122" width="16" height="18" fill="#9E0F1E"/><rect x="66" y="122" width="16" height="18" fill="#9E0F1E"/>' +
    '<rect x="33" y="136" width="24" height="14" rx="6" fill="#1B1B1B"/><rect x="63" y="136" width="24" height="14" rx="6" fill="#1B1B1B"/>' +
    // body
    '<path d="M22 126 Q16 80 60 72 Q104 80 98 126 Z" fill="#C8102E"/>' +
    '<rect x="56" y="78" width="8" height="42" fill="#fff"/>' +
    '<rect x="20" y="117" width="80" height="11" rx="5.5" fill="#fff"/>' +
    '<rect x="21" y="101" width="78" height="10" fill="#1B1B1B"/>' +
    '<rect x="52" y="98.5" width="16" height="15" rx="2" fill="none" stroke="#D4A017" stroke-width="3"/>' +
    // left arm on the hip
    '<path d="M30 84 Q12 98 20 114" stroke="#C8102E" stroke-width="13" fill="none" stroke-linecap="round"/>' +
    '<rect x="13" y="108" width="14" height="5" rx="2" fill="#fff" transform="rotate(20 20 110)"/>' +
    '<circle cx="21" cy="117" r="7" fill="#1B1B1B"/>' +
    // head
    '<circle cx="60" cy="50" r="18" fill="#F6C9A8"/>' +
    '<circle cx="49" cy="55" r="4.5" fill="#F28B82" opacity=".75"/><circle cx="71" cy="55" r="4.5" fill="#F28B82" opacity=".75"/>' +
    '<path d="M48 41 q5 -3 9 0 M63 41 q5 -3 9 0" stroke="#fff" stroke-width="2.6" fill="none" stroke-linecap="round"/>' +
    '<circle cx="53" cy="47" r="2.6" fill="#222"/><circle cx="67" cy="47" r="2.6" fill="#222"/>' +
    '<circle cx="53.8" cy="46.2" r=".8" fill="#fff"/><circle cx="67.8" cy="46.2" r=".8" fill="#fff"/>' +
    '<path d="M40 52 Q40 90 60 94 Q80 90 80 52 Q74 66 60 66 Q46 66 40 52Z" fill="#fff"/>' +
    '<path d="M60 59 Q51 52 44 60 Q52 64 60 61 Q68 64 76 60 Q69 52 60 59Z" fill="#fff" stroke="#E6E6E6" stroke-width=".8"/>' +
    '<ellipse cx="60" cy="68" rx="5" ry="3" fill="#B3121F"/>' +
    '<circle cx="60" cy="55" r="3.6" fill="#E98A6E"/>' +
    // hat
    '<path d="M40 40 Q46 10 72 9 Q96 11 104 34 L95 37 Q88 23 76 25 Q82 33 80 40 Z" fill="#C8102E"/>' +
    '<circle cx="102" cy="38" r="7" fill="#fff"/>' +
    '<rect x="36" y="33" width="48" height="11" rx="5.5" fill="#fff"/>' +
    // right arm (animated) - reaches toward the wheel
    '<g class="psw-arm"><path d="M88 88 L116 88" stroke="#C8102E" stroke-width="13" stroke-linecap="round"/>' +
    '<rect x="108" y="81" width="6" height="14" rx="2" fill="#fff"/><circle cx="121" cy="88" r="7" fill="#1B1B1B"/></g>' +
    '</svg>';

  // Reindeer facing right. Outer <g> places it, inner <g> gallops (CSS), legs swing (CSS).
  function deer(x, y, delay, lead) {
    var fur = "#9C5B2E", dark = "#6E3D1C", belly = "#EBCFA6";
    return '<g transform="translate(' + x + ',' + y + ')"><g class="psw-deer" style="animation-delay:' + delay + 's">' +
      // back legs (hip at -14,4)
      '<g class="psw-legB" style="animation-delay:' + delay + 's">' +
        '<path d="M-16 4 L-19 26" stroke="' + dark + '" stroke-width="4.5" stroke-linecap="round"/>' +
        '<path d="M-10 4 L-8 26" stroke="' + fur + '" stroke-width="4.5" stroke-linecap="round"/>' +
        '<rect x="-22" y="25" width="6" height="4" rx="1.5" fill="#2B1A0E"/><rect x="-11" y="25" width="6" height="4" rx="1.5" fill="#2B1A0E"/>' +
      '</g>' +
      // front legs (shoulder at 12,4)
      '<g class="psw-legF" style="animation-delay:' + (delay - 0.22) + 's">' +
        '<path d="M10 4 L8 26" stroke="' + dark + '" stroke-width="4.5" stroke-linecap="round"/>' +
        '<path d="M15 4 L19 26" stroke="' + fur + '" stroke-width="4.5" stroke-linecap="round"/>' +
        '<rect x="5" y="25" width="6" height="4" rx="1.5" fill="#2B1A0E"/><rect x="16" y="25" width="6" height="4" rx="1.5" fill="#2B1A0E"/>' +
      '</g>' +
      '<path d="M-22 -6 q-6 -3 -4 4 q3 2 6 0z" fill="#fff"/>' +                               // tail
      '<ellipse cx="0" cy="0" rx="22" ry="11" fill="' + fur + '"/>' +                            // body
      '<ellipse cx="2" cy="6" rx="15" ry="4.5" fill="' + belly + '"/>' +                         // belly
      '<path d="M9 -6 L19 -25 L28 -21 L20 3Z" fill="' + fur + '"/>' +                           // neck
      '<path d="M15 -14 L25 -11" stroke="' + belly + '" stroke-width="5" stroke-linecap="round"/>' +
      // harness: red strap + gold bell, collar
      '<rect x="-5" y="-11" width="6" height="22" rx="2" fill="#B3121F"/>' +
      '<circle cx="-2" cy="13" r="3" fill="#F2C230" stroke="#B8860B" stroke-width=".8"/>' +
      '<path d="M13 -10 L24 -6" stroke="#B3121F" stroke-width="4" stroke-linecap="round"/>' +
      '<circle cx="18" cy="-5" r="2.6" fill="#F2C230" stroke="#B8860B" stroke-width=".8"/>' +
      // antlers
      '<path d="M25 -30 L21 -44 M22 -39 L15 -43 M23 -35 L17 -35 M29 -30 L32 -45 M31 -40 L38 -44 M30 -35 L36 -34" stroke="#5A3A1E" stroke-width="2.4" fill="none" stroke-linecap="round"/>' +
      // head
      '<ellipse cx="22" cy="-28" rx="4.5" ry="2.2" fill="' + dark + '" transform="rotate(-35 22 -28)"/>' +   // ear
      '<ellipse cx="30" cy="-25" rx="9.5" ry="7" fill="' + fur + '" transform="rotate(12 30 -25)"/>' +
      '<ellipse cx="38" cy="-21" rx="5.5" ry="4.2" fill="#C9894F"/>' +
      '<circle cx="30" cy="-28" r="1.7" fill="#1B1B1B"/><circle cx="30.6" cy="-28.6" r=".5" fill="#fff"/>' +
      (lead
        ? '<circle cx="43" cy="-21.5" r="3.4" fill="#FF2D2D" class="psw-nose"/>'
        : '<circle cx="43" cy="-21.5" r="2.4" fill="#2B1A0E"/>') +
      '</g></g>';
  }
  var SLEIGH_SVG =
    '<svg viewBox="0 0 410 112" aria-hidden="true">' +
    // traces from the sleigh to the reindeer (behind them)
    '<path d="M150 62 C 200 66, 270 62, 352 50" stroke="#D4A017" stroke-width="1.8" fill="none"/>' +
    '<path d="M118 40 C 170 30, 250 36, 352 44" stroke="#C9A227" stroke-width="1.2" fill="none" stroke-dasharray="1 0"/>' +
    deer(192, 66, 0, false) + deer(262, 62, -0.15, false) + deer(334, 58, -0.3, true) +
    '<g class="psw-ride">' +
      // gift sack with presents
      '<ellipse cx="42" cy="50" rx="23" ry="20" fill="#8B5A2B"/>' +
      '<path d="M30 34 q12 -8 24 0" stroke="#6B4220" stroke-width="3" fill="none"/>' +
      '<rect x="24" y="22" width="15" height="15" rx="2" fill="#2F6FD1"/><path d="M31.5 22 V37 M24 29.5 H39" stroke="#F2C230" stroke-width="2.5"/>' +
      '<rect x="42" y="18" width="13" height="17" rx="2" fill="#146B3A"/><path d="M48.5 18 V35 M42 26 H55" stroke="#F2C230" stroke-width="2.5"/>' +
      // Santa
      '<circle cx="88" cy="56" r="19" fill="#C8102E"/>' +
      '<circle cx="90" cy="36" r="10" fill="#F6C9A8"/>' +
      '<path d="M81 38 Q82 56 91 57 Q100 56 100 38 Q96 44 90.5 44 Q85 44 81 38Z" fill="#fff"/>' +
      '<circle cx="93.5" cy="34" r="1.4" fill="#222"/><circle cx="97" cy="38" r="1.8" fill="#E98A6E"/>' +
      '<path d="M80 31 Q84 18 96 20 Q103 22 101 30 Z" fill="#C8102E"/>' +
      '<path d="M82 22 Q72 20 70 30" stroke="#C8102E" stroke-width="6" fill="none" stroke-linecap="round"/>' +
      '<circle cx="70" cy="31" r="4" fill="#fff"/>' +
      '<rect x="78" y="28" width="25" height="5.5" rx="2.7" fill="#fff"/>' +
      '<g class="psw-sarm"><path d="M98 50 L117 40" stroke="#C8102E" stroke-width="7" stroke-linecap="round"/><circle cx="119" cy="39" r="4.2" fill="#1B1B1B"/></g>' +
      // sleigh body
      '<path d="M12 56 L128 56 Q146 56 150 42 Q160 38 160 50 Q156 86 122 88 L36 88 Q10 86 12 56Z" fill="#B3121F"/>' +
      '<path d="M12 56 L128 56 Q146 56 150 42" stroke="#F2C230" stroke-width="4" fill="none" stroke-linecap="round"/>' +
      '<path d="M30 74 q10 -12 20 0 q10 12 20 0 q10 -12 20 0 q10 12 20 0" stroke="#F2C230" stroke-width="2.4" fill="none"/>' +
      '<circle cx="156" cy="44" r="3.5" fill="#F2C230"/>' +
      // runners
      '<path d="M42 88 V100 M114 88 V100" stroke="#C9A227" stroke-width="4"/>' +
      '<path d="M8 101 L132 101 Q156 101 160 86 Q162 76 152 76" stroke="#F2C230" stroke-width="4.5" fill="none" stroke-linecap="round"/>' +
    '</g></svg>';

  function decorateChristmas(overlay, card, wheelBox) {
    overlay.className += " psw-xmas";
    var t = THEMES[THEME] || {};
    // night sky: moon, flying sleigh, snow
    overlay.insertBefore(el("div", "psw-moon"), overlay.firstChild);
    var sleigh = el("div", "psw-sleigh", SLEIGH_SVG);
    for (var d = 0; d < 14; d++) {
      var sp = el("span", "psw-dust", d % 3 ? "✦" : "✧");
      sp.style.top = (58 + Math.random() * 22) + "%";
      sp.style.fontSize = (8 + Math.random() * 9) + "px";
      sp.style.animationDelay = (-Math.random() * 1.4) + "s";
      sp.style.animationDuration = (1.1 + Math.random() * 0.6) + "s";
      sleigh.appendChild(sp);
    }
    overlay.insertBefore(sleigh, overlay.firstChild);
    // keep the sleigh in the empty space below (or above) the popup, never behind it
    var placeSleigh = function () {
      if (!document.body.contains(sleigh)) return;
      var r = card.getBoundingClientRect(), H = window.innerHeight;
      var full = window.innerWidth <= 640 ? 250 : 380;                 // normal sleigh width
      var hFor = function (w) { return w * 112 / 410 + w * 0.05 + 18; };   // sleigh height + tilt/bobbing room
      var below = H - r.bottom - 6, above = r.top - 6;
      var room = Math.max(below, above);
      var w = Math.min(full, (room - 18) / (112 / 410 + 0.05));       // shrink to fit the free space
      if (w < 170) { sleigh.style.display = "none"; return; }          // too little space: don't fly over the popup
      sleigh.style.width = w + "px";
      sleigh.style.display = "";
      sleigh.style.bottom = "auto";
      sleigh.style.top = (below >= above ? r.bottom + 6 + w * 0.025 + 6 : r.top - hFor(w) + w * 0.025) + "px";
    };
    setTimeout(placeSleigh, 0);
    window.addEventListener("resize", placeSleigh);
    overlay.addEventListener("scroll", placeSleigh);
    if (window.ResizeObserver) new ResizeObserver(placeSleigh).observe(card);
    var snow = el("div", "psw-snow");
    for (var i = 0; i < 50; i++) {
      var f = el("span", "psw-flake", Math.random() < 0.55 ? "❄" : "•");
      f.style.left = (Math.random() * 100) + "%";
      f.style.fontSize = (10 + Math.random() * 16) + "px";
      f.style.animationDuration = (7 + Math.random() * 8) + "s";
      f.style.animationDelay = (-Math.random() * 15) + "s";
      snow.appendChild(f);
    }
    overlay.insertBefore(snow, overlay.firstChild);
    // twinkling lights around the wheel
    var colors = ["#FFD166", "#FF4D4D", "#3DDC84", "#FFFFFF"];
    for (var j = 0; j < 16; j++) {
      var a = (j / 16) * 2 * Math.PI;
      var b = el("span", "psw-bulb");
      b.style.left = (50 + 49.2 * Math.cos(a)) + "%";
      b.style.top = (50 + 49.2 * Math.sin(a)) + "%";
      b.style.color = colors[j % colors.length];
      b.style.animationDelay = ((j % 4) * 0.3) + "s";
      wheelBox.appendChild(b);
    }
    // brand band with the Precihole Sports logo
    var band = el("div", "psw-band", (t.logo ? '<img alt="Precihole Sports" src="' + t.logo + '">' : "") + "<span>· Merry Christmas ·</span>");
    card.insertBefore(band, card.firstChild);
    // swinging ornaments under the band
    var orn = [["6%", 14, "#D4A017"], ["17%", 22, "#B3121F"], ["28%", 10, "#146B3A"], ["40%", 18, "#2F6FD1"], ["86%", 12, "#B3121F"], ["94%", 20, "#D4A017"]];
    for (var k = 0; k < orn.length; k++) {
      var o = el("span", "psw-orn");
      o.style.left = orn[k][0]; o.style.height = orn[k][1] + "px";
      o.style.setProperty("--c", orn[k][2]);
      o.style.animationDelay = (-k * 0.45) + "s";
      card.appendChild(o);
    }
    // crosshair icon next to the title
    var h2 = card.querySelector(".psw-side h2");
    if (h2) h2.insertAdjacentHTML("afterbegin", CROSSHAIR);
    // snow drift along the bottom + tree
    card.appendChild(el("div", "psw-drift",
      '<svg viewBox="0 0 840 34" preserveAspectRatio="none" width="100%" height="34"><path d="M0 34 L0 18 Q40 4 90 16 T190 14 T300 18 T410 10 T520 18 T630 12 T740 18 T840 10 L840 34Z" fill="#fff"/><path d="M0 34 L0 24 Q60 14 120 24 T260 22 T400 26 T540 20 T680 26 T840 20 L840 34Z" fill="#EAF2FB"/></svg>'));
    var tree = el("div", "psw-deco", "🎄"); tree.style.right = "18px"; tree.style.bottom = "16px";
    card.appendChild(tree);
    // Santa standing next to the wheel
    var santa = el("div", "psw-santa", SANTA_SVG);
    var bubble = el("div", "psw-bubble", "");
    wheelBox.appendChild(santa); wheelBox.appendChild(bubble);

    function say(text, ms) {
      bubble.textContent = text;
      bubble.className = "psw-bubble psw-show";
      clearTimeout(say.t);
      if (ms) say.t = setTimeout(function () { bubble.className = "psw-bubble"; }, ms);
    }
    setTimeout(function () { say("Ho ho ho! Try your luck!", 3500); }, 900);

    return {
      // Santa shoves the wheel, then the spin starts
      beforeSpin: function (go) {
        say("Ho ho ho! Here goes!", 2600);
        santa.className = "psw-santa psw-push";
        wheelBox.className += " psw-spinning";
        setTimeout(go, 520);                     // wheel starts as the arm swings through
        setTimeout(function () { santa.className = "psw-santa"; }, 1050);
      },
      afterSpin: function (res) {
        wheelBox.className = wheelBox.className.replace(" psw-spinning", "");
        var win = res.win !== undefined ? res.win : !!res.code;
        if (win) {
          say("Ho ho ho! You won! 🎉", 4000);
          santa.className = "psw-santa psw-cheer";
          setTimeout(function () { santa.className = "psw-santa"; }, 1700);
          burst(card);
        } else {
          say("Ho ho ho! Next time!", 3500);
        }
      }
    };
  }

  function burst(card) {
    var box = el("div", "psw-burst");
    var items = ["🎁", "⭐", "❄️", "🎄", "🔔", "✨", "🎁", "⭐"];
    for (var i = 0; i < 40; i++) {
      var p = el("span", "psw-piece", items[i % items.length]);
      p.style.left = (Math.random() * 100) + "%";
      p.style.fontSize = (16 + Math.random() * 16) + "px";
      p.style.animationDuration = (1.8 + Math.random() * 1.6) + "s";
      p.style.animationDelay = (Math.random() * 0.6) + "s";
      box.appendChild(p);
    }
    card.appendChild(box);
    setTimeout(function () { box.remove(); }, 4200);
  }
  var CROSSHAIR = '<svg width="30" height="30" viewBox="0 0 30 30" aria-hidden="true"><circle cx="15" cy="15" r="12" fill="none" stroke="#B3121F" stroke-width="2.5"/><circle cx="15" cy="15" r="6" fill="none" stroke="#146B3A" stroke-width="2.5"/><circle cx="15" cy="15" r="2" fill="#B3121F"/><path d="M15 0v7M15 23v7M0 15h7M23 15h7" stroke="#2B2B2B" stroke-width="2"/></svg>';

  // ---------- wheel drawing + animation ----------
  function makeWheel(canvas, segs, targetCap) {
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
      ctx.beginPath(); ctx.arc(c, c, r + 10, 0, 2 * Math.PI); ctx.fillStyle = targetCap ? "#2B2B2B" : "#111"; ctx.fill();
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
      if (targetCap) {
        // shooting target: rings + crosshair
        var rings = [[54, "#2B2B2B"], [48, "#FFFFFF"], [38, "#B3121F"], [28, "#FFFFFF"], [18, "#B3121F"], [9, "#D4A017"]];
        for (var k = 0; k < rings.length; k++) {
          ctx.beginPath(); ctx.arc(c, c, rings[k][0], 0, 2 * Math.PI); ctx.fillStyle = rings[k][1]; ctx.fill();
        }
        ctx.strokeStyle = "rgba(43,43,43,.75)"; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(c - 48, c); ctx.lineTo(c + 48, c); ctx.moveTo(c, c - 48); ctx.lineTo(c, c + 48); ctx.stroke();
      } else {
        ctx.beginPath(); ctx.arc(c, c, 44, 0, 2 * Math.PI); ctx.fillStyle = "#fff"; ctx.fill();
        ctx.lineWidth = 6; ctx.strokeStyle = "#111"; ctx.stroke();
        ctx.beginPath(); ctx.arc(c, c, 14, 0, 2 * Math.PI); ctx.fillStyle = "#E63946"; ctx.fill();
      }
    }

    // rotation that puts the middle of segment i under the top pointer
    function angleFor(i) {
      var t = -(i + 0.5) * arc;
      return ((t % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
    }

    function spinTo(index, done) {
      var jitter = (Math.random() - 0.5) * arc * 0.6;     // land a bit off-centre, looks natural
      var start = current % (2 * Math.PI);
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

    return { draw: draw, spinTo: spinTo, angleFor: angleFor, current: function () { return current; } };
  }
})();
