/**
 * Spin to Win – backend for your own Ecwid store (Cloudflare Worker)
 * ------------------------------------------------------------------
 * What it does
 *   GET  /config  -> wheel labels, colours and popup texts (NO odds)
 *   POST /spin    -> { email } : picks the prize on the server, creates a
 *                    one-time Ecwid discount coupon, returns the code
 *   GET  /leads?key=ADMIN_KEY -> list of emails that played (CSV)
 *
 * Settings you add in Cloudflare (Worker > Settings > Variables and Secrets)
 *   ECWID_STORE_ID      (Text)    e.g. 11141338
 *   ECWID_SECRET_TOKEN  (Secret)  secret_xxx from Ecwid > Develop apps
 *   ADMIN_KEY           (Secret)  any long password you choose, for /leads
 *   ALLOWED_ORIGINS     (Text)    your store address(es), comma separated,
 *                                 e.g. https://shop.example.com,https://example.company.site
 * KV namespace binding (Worker > Settings > Bindings > KV namespace)
 *   SPINS
 */

// ===== 1. YOUR PRIZES =====================================================
// label       : short text printed on the wheel (keep it short)
// description : full offer text shown to the winner
// type        : PERCENT (value = % off), ABS (value = ₹ off), SHIPPING (free shipping),
//               GIFT (free product - see productIds), NONE (no prize)
// minOrder    : minimum order subtotal in ₹ for the coupon to work (0 = none)
// productIds  : GIFT only - Ecwid product ID(s) of the free item(s). The coupon then
//               gives 100% off only on those products. Leave [] and the winner gets a
//               code to write in the order comments; your team adds the gift by hand.
// weight      : relative chance. Bigger number = more often (they don't need to add up to 100).
const SEGMENTS = [
  { label: "FREE Merch",     description: "Win FREE Precihole merchandise",
    color: "#C1121F", textColor: "#FFFFFF", type: "GIFT",    value: 100,  minOrder: 0,     productIds: [], weight: 3  },
  { label: "FREE Accessory", description: "Get a FREE accessory on purchases of ₹10,000 and above",
    color: "#1D3557", textColor: "#FFFFFF", type: "GIFT",    value: 100,  minOrder: 10000, productIds: [], weight: 5  },
  { label: "Try again",      description: "No Win - Try your luck again on your next visit",
    color: "#E9C46A", textColor: "#1D3557", type: "NONE",                                                  weight: 20 },
  { label: "5% OFF",         description: "Get 5% OFF on orders worth ₹2,500",
    color: "#2A9D8F", textColor: "#FFFFFF", type: "PERCENT", value: 5,    minOrder: 2500,                  weight: 22 },
  { label: "Better luck",    description: "No Win - Better luck next time!",
    color: "#457B9D", textColor: "#FFFFFF", type: "NONE",                                                  weight: 20 },
  { label: "₹500 OFF",       description: "Get flat ₹500 OFF on orders above ₹5,000.",
    color: "#F4A261", textColor: "#1D3557", type: "ABS",     value: 500,  minOrder: 5000,                  weight: 10 },
  { label: "₹100 OFF",       description: "Get flat ₹100 OFF on your next order worth ₹1,000",
    color: "#6A4C93", textColor: "#FFFFFF", type: "ABS",     value: 100,  minOrder: 1000,                  weight: 25 },
  { label: "₹1000 OFF",      description: "Get flat ₹1000 OFF on orders above ₹50,000.",
    color: "#111111", textColor: "#FFD166", type: "ABS",     value: 1000, minOrder: 50000,                 weight: 5  },
];

// ===== 2. YOUR SETTINGS ===================================================
const SETTINGS = {
  title: "Spin to win!",
  subtitle: "Enter your email for a chance to win a discount on your order.",
  buttonText: "SPIN",
  popupDelaySeconds: 8,     // popup appears after this many seconds on the store
  showAgainAfterDays: 3,    // if the visitor closes without playing
  couponValidDays: 7,       // coupon expiry
  couponPrefix: "SPIN",     // codes look like SPIN-7KQ2XA9M
  maxSpinsPerIpPerDay: 3,   // basic abuse protection
};

// ===== code below normally needs no changes ===============================

export default {
  async fetch(request, env) {
    const cors = corsHeaders(request, env);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });

    const url = new URL(request.url);
    try {
      if (url.pathname === "/config" && request.method === "GET") {
        return json({
          settings: SETTINGS,
          segments: SEGMENTS.map(s => ({ label: s.label, color: s.color, textColor: s.textColor || "#FFFFFF" })),
        }, cors);
      }

      if (url.pathname === "/spin" && request.method === "POST") {
        return await handleSpin(request, env, cors);
      }

      if (url.pathname === "/leads" && request.method === "GET") {
        return await handleLeads(url, env);
      }

      return json({ error: "Not found" }, cors, 404);
    } catch (err) {
      console.log("Spin wheel error:", err && err.stack ? err.stack : err);
      return json({ error: "Something went wrong. Please try again in a minute." }, cors, 500);
    }
  },
};

async function handleSpin(request, env, cors) {
  const body = await request.json().catch(() => ({}));
  const email = String(body.email || "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || email.length > 200) {
    return json({ error: "Please enter a valid email address." }, cors, 400);
  }

  // One spin per email: return the earlier result instead of a new prize
  const emailKey = "email:" + email;
  const previous = await env.SPINS.get(emailKey, "json");
  if (previous) return json({ alreadyPlayed: true, ...previous }, cors);

  // Limit spins per network (IP) per day
  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  const ipKey = "ip:" + ip;
  const ipCount = parseInt((await env.SPINS.get(ipKey)) || "0", 10);
  if (ipCount >= SETTINGS.maxSpinsPerIpPerDay) {
    return json({ error: "Too many spins from this network today. Please try tomorrow." }, cors, 429);
  }
  await env.SPINS.put(ipKey, String(ipCount + 1), { expirationTtl: 86400 });

  // The SERVER decides the prize, so nobody can fake a win from the browser
  const index = pickWeightedIndex();
  const seg = SEGMENTS[index];

  let code = null;
  let expires = null;
  let manual = false;
  if (seg.type !== "NONE") {
    const coupon = await createEcwidCoupon(seg, env);
    code = coupon.code;
    expires = coupon.expires;
    manual = coupon.manual;
  }

  const result = { index, label: seg.label, description: seg.description || seg.label, win: seg.type !== "NONE", code, expires, manual };
  await env.SPINS.put(emailKey, JSON.stringify({ ...result, at: new Date().toISOString() }));
  return json(result, cors);
}

async function createEcwidCoupon(seg, env) {
  const code = SETTINGS.couponPrefix + "-" + randomCode(8);
  const now = new Date();
  const exp = new Date(now.getTime() + SETTINGS.couponValidDays * 86400000);
  const expires = exp.toISOString().slice(0, 10);

  // GIFT without product IDs: no Ecwid coupon, the team adds the gift by hand
  const productIds = (seg.productIds || []).filter(Boolean);
  if (seg.type === "GIFT" && productIds.length === 0) {
    return { code, expires, manual: true };
  }

  const coupon = {
    name: "Spin to Win - " + seg.label,
    code: code,
    discountType: seg.type === "GIFT" ? "PERCENT" : seg.type,   // PERCENT | ABS | SHIPPING
    discount: seg.type === "GIFT" ? 100 : Number(seg.value || 0),
    status: "ACTIVE",
    launchDate: ecwidDate(now),
    expirationDate: ecwidDate(exp),
    usesLimit: "SINGLE",               // the code works for one order only
    applicationLimit: "UNLIMITED",
  };
  if (Number(seg.minOrder) > 0) coupon.totalLimit = Number(seg.minOrder);
  if (seg.type === "GIFT") coupon.catalogLimit = { products: productIds.map(Number), categories: [] };

  const res = await fetch(`https://app.ecwid.com/api/v3/${env.ECWID_STORE_ID}/discount_coupons`, {
    method: "POST",
    headers: {
      Authorization: "Bearer " + env.ECWID_SECRET_TOKEN,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(coupon),
  });
  if (!res.ok) {
    throw new Error("Ecwid coupon API " + res.status + ": " + (await res.text()));
  }
  return { code, expires, manual: false };
}

async function handleLeads(url, env) {
  if (!env.ADMIN_KEY || url.searchParams.get("key") !== env.ADMIN_KEY) {
    return new Response("Forbidden", { status: 403 });
  }
  const rows = [["email", "prize", "offer", "coupon", "gift_added_by_hand", "expires", "played_at"]];
  let cursor;
  do {
    const page = await env.SPINS.list({ prefix: "email:", cursor });
    for (const k of page.keys) {
      const v = (await env.SPINS.get(k.name, "json")) || {};
      rows.push([k.name.slice(6), v.label || "", v.description || "", v.code || "", v.manual ? "yes" : "", v.expires || "", v.at || ""]);
    }
    cursor = page.list_complete ? null : page.cursor;
  } while (cursor);
  const csv = rows.map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n");
  return new Response(csv, {
    headers: { "Content-Type": "text/csv", "Content-Disposition": 'attachment; filename="spin-wheel-leads.csv"' },
  });
}

// ---------- helpers ----------
function pickWeightedIndex() {
  const total = SEGMENTS.reduce((s, x) => s + Math.max(0, x.weight || 0), 0);
  const r = (crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296) * total;
  let acc = 0;
  for (let i = 0; i < SEGMENTS.length; i++) {
    acc += Math.max(0, SEGMENTS[i].weight || 0);
    if (r < acc) return i;
  }
  return SEGMENTS.length - 1;
}

function randomCode(len) {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no 0/O/1/I to avoid confusion
  const bytes = crypto.getRandomValues(new Uint8Array(len));
  return Array.from(bytes, b => chars[b % chars.length]).join("");
}

function ecwidDate(d) {
  const p = n => String(n).padStart(2, "0");
  return `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())} ` +
         `${p(d.getUTCHours())}:${p(d.getUTCMinutes())}:${p(d.getUTCSeconds())} +0000`;
}

function corsHeaders(request, env) {
  const origin = request.headers.get("Origin") || "";
  const allowed = String(env.ALLOWED_ORIGINS || "").split(",").map(s => s.trim()).filter(Boolean);
  const allowOrigin = allowed.length === 0 ? "*" : (allowed.includes(origin) ? origin : allowed[0]);
  return {
    "Access-Control-Allow-Origin": allowOrigin,
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Vary": "Origin",
  };
}

function json(data, cors, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json", ...cors },
  });
}
