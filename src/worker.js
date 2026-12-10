import { analyse, showCount } from "./scan.js";
const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { "content-type": "application/json", "cache-control": "no-store" } });
const PLANS = { monitor: { name: "Monitor", aud: 49, env: "STRIPE_PRICE_MONITOR" }, care: { name: "Care", aud: 199, env: "STRIPE_PRICE_CARE" } };
const isDemo = (env) => !env.STRIPE_SECRET_KEY && !env.PAYMENT_LINK_MONITOR && !env.PAYMENT_LINK_CARE;
const payLink = (env, plan, r) => { const base = env["PAYMENT_LINK_" + plan.toUpperCase()]; return base ? base + (base.includes("?") ? "&" : "?") + new URLSearchParams({ client_reference_id: r.id, prefilled_email: r.email }) : null; };
const rid = () => [...crypto.getRandomValues(new Uint8Array(12))].map((b) => b.toString(16).padStart(2, "0")).join("");

function safeUrl(raw, env) {
  let u; try { u = new URL(/^https?:\/\//i.test(raw) ? raw : "https://" + raw); } catch { return null; }
  if (!/^https?:$/.test(u.protocol) || u.username || u.password) return null;
  if (env.ALLOW_LOCAL) return u;
  const h = u.hostname.toLowerCase();
  if (h === "localhost" || h.endsWith(".local") || h.endsWith(".internal") || !h.includes(".") || h.includes(":") || /^\d+\.\d+\.\d+\.\d+$/.test(h)) return null;
  if (u.port && !["80", "443"].includes(u.port)) return null;
  return u;
}
async function getText(url, ms = 8000, cap = 1500000) {
  const r = await fetch(url, { redirect: "follow", signal: AbortSignal.timeout(ms), headers: { "user-agent": "SignalHarbourScan/0.1 (+tracking health check)", accept: "text/html,*/*" } });
  if (!r.ok) throw new Error("status " + r.status);
  return { text: (await r.text()).slice(0, cap), type: r.headers.get("content-type") || "", final: r.url || url };
}
async function scanSite(url) {
  const page = await getText(url);
  if (!/html/i.test(page.type)) throw new Error("not html");
  let container = "";
  const id = (page.text.match(/GTM-[A-Z0-9]{4,8}/) || [])[0];
  if (id) { try { container = (await getText("https://www.googletagmanager.com/gtm.js?id=" + id, 6000, 800000)).text; } catch {} }
  return analyse(page.text, container, page.final);
}
function view(r, env) {
  const n = r.paid ? r.issues.length : showCount(r.issues.length);
  const v = { id: r.id, url: r.url, score: r.score, platform: r.platform, total: r.issues.length, paid: !!r.paid, plan: r.plan || null, issues: r.issues.slice(0, n), locked: r.issues.slice(n).map((i) => ({ severity: i.severity })), demo: isDemo(env), plans: PLANS, payLinks: Object.fromEntries(Object.keys(PLANS).map((k) => [k, payLink(env, k, r)]).filter(([, v]) => v)), billingUrl: env.STRIPE_PORTAL_URL || null };
  if (r.paid) Object.assign(v, { fixPlan: r.fixPlan, aiNote: r.aiNote, requests: r.requests || [], history: r.history || [] });
  return v;
}
const load = async (env, id) => (/^[a-f0-9]{24}$/.test(id || "") ? env.DB.get("r:" + id, "json") : null);
async function markPaid(env, r, plan, extra = {}) {
  r.paid = true; r.plan = plan; Object.assign(r, extra);
  r.fixPlan = r.issues.map((i) => ({ issue: i.title, severity: i.severity, steps: [i.fix, "Verify in GTM Preview and GA4 DebugView.", "Re-scan to confirm the issue is cleared."] }));
  r.history = [{ date: new Date().toISOString().slice(0, 10), score: r.score }];
  if (plan === "care" && env.ANTHROPIC_API_KEY) {
    try {
      const res = await fetch("https://api.anthropic.com/v1/messages", { method: "POST", headers: { "content-type": "application/json", "x-api-key": env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01" },
        body: JSON.stringify({ model: env.CLAUDE_MODEL || "claude-sonnet-5-5", max_tokens: 700, messages: [{ role: "user", content: "You are a GA4/GTM specialist. Write a short, plain-English action plan (max 180 words) for a website owner, ordered by priority, for these scan findings. Do not invent findings.\n" + JSON.stringify(r.issues.map(({ severity, title, fix }) => ({ severity, title, fix }))) }] }) });
      const d = await res.json(); r.aiNote = d.content?.[0]?.text || undefined;
    } catch {}
  }
  await env.DB.put("r:" + r.id, JSON.stringify(r));
  await env.DB.put("s:" + r.id, "1");
}
async function mail(env, to, subject, text) {
  if (!env.RESEND_API_KEY || !to) return false;
  const r = await fetch("https://api.resend.com/emails", { method: "POST", headers: { authorization: "Bearer " + env.RESEND_API_KEY, "content-type": "application/json" }, body: JSON.stringify({ from: env.MAIL_FROM || "reports@signalharbour.com", to: [to], subject, text }) });
  return r.ok;
}
async function stripeOk(raw, sig, secret) {
  const p = {}; for (const kv of (sig || "").split(",")) { const [k, v] = kv.split("="); p[k] = v; }
  if (!p.t || !p.v1 || Math.abs(Date.now() / 1000 - Number(p.t)) > 300) return false;
  const e = new TextEncoder(), key = await crypto.subtle.importKey("raw", e.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const hex = [...new Uint8Array(await crypto.subtle.sign("HMAC", key, e.encode(p.t + "." + raw)))].map((b) => b.toString(16).padStart(2, "0")).join("");
  let d = hex.length ^ p.v1.length; for (let i = 0; i < hex.length; i++) d |= hex.charCodeAt(i) ^ (p.v1.charCodeAt(i) || 0); return d === 0;
}
async function api(req, env, path) {
  const m = req.method;
  if (path === "/api/scan" && m === "POST") {
    const b = await req.json().catch(() => ({}));
    const u = safeUrl(String(b.url || ""), env), email = String(b.email || "").trim();
    if (!u) return json({ error: "Please enter a valid public website address." }, 400);
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return json({ error: "Please enter a valid email." }, 400);
    const ip = req.headers.get("cf-connecting-ip") || "x", k = `rl:${ip}:${new Date().toISOString().slice(0, 13)}`;
    const n = Number(await env.DB.get(k)) || 0;
    if (n >= 8) return json({ error: "Too many scans from your network this hour. Please try later." }, 429);
    await env.DB.put(k, String(n + 1), { expirationTtl: 3700 });
    let s; try { s = await scanSite(u.href); } catch { return json({ error: "We could not read that page. Check the address and that the site is public." }, 422); }
    const r = { id: rid(), url: u.href, email, created: Date.now(), paid: false, ...s };
    await env.DB.put("r:" + r.id, JSON.stringify(r), { expirationTtl: 2592000 });
    return json(view(r, env));
  }
  const rm = path.match(/^\/api\/report\/([a-f0-9]+)$/);
  if (rm && m === "GET") { const r = await load(env, rm[1]); return r ? json(view(r, env)) : json({ error: "Report not found" }, 404); }
  if (path === "/api/checkout" && m === "POST") {
    const b = await req.json().catch(() => ({})), r = await load(env, b.id), p = PLANS[b.plan];
    if (!r || !p) return json({ error: "Invalid request" }, 400);
    const link = payLink(env, b.plan, r); if (link) return json({ url: link });
    if (!env.STRIPE_SECRET_KEY) return json({ demo: true });
    const o = new URL(req.url).origin, f = new URLSearchParams({ mode: "subscription", "line_items[0][price]": env[p.env], "line_items[0][quantity]": "1", success_url: `${o}/?r=${r.id}#scan`, cancel_url: `${o}/?r=${r.id}#scan`, client_reference_id: r.id, customer_email: r.email, "metadata[plan]": b.plan });
    const s = await fetch("https://api.stripe.com/v1/checkout/sessions", { method: "POST", headers: { authorization: "Bearer " + env.STRIPE_SECRET_KEY, "content-type": "application/x-www-form-urlencoded" }, body: f });
    const d = await s.json(); return d.url ? json({ url: d.url }) : json({ error: "Payment could not start." }, 502);
  }
  if (path === "/api/demo-unlock" && m === "POST") {
    if (!isDemo(env)) return json({ error: "Not available" }, 403);
    const b = await req.json().catch(() => ({})), r = await load(env, b.id);
    if (!r || !PLANS[b.plan]) return json({ error: "Invalid request" }, 400);
    if (!r.paid) await markPaid(env, r, b.plan, { demo: true });
    return json(view(r, env));
  }
  if (path === "/api/stripe-webhook" && m === "POST") {
    const raw = await req.text();
    if (!env.STRIPE_WEBHOOK_SECRET || !(await stripeOk(raw, req.headers.get("stripe-signature"), env.STRIPE_WEBHOOK_SECRET))) return json({ error: "bad signature" }, 400);
    const ev = JSON.parse(raw), o = ev.data?.object || {};
    if (ev.type === "checkout.session.completed") { const r = await load(env, o.client_reference_id); if (r && !r.paid) await markPaid(env, r, o.metadata?.plan || "monitor", { stripeCustomer: o.customer }); }
    if (ev.type === "customer.subscription.deleted") { /* extend: look up report by customer and delete its s: key */ }
    return json({ ok: true });
  }
  if (path === "/api/request" && m === "POST") {
    const b = await req.json().catch(() => ({})), r = await load(env, b.id), t = String(b.text || "").trim().slice(0, 1000);
    if (!r || !r.paid) return json({ error: "Subscribers only" }, 403);
    if (!t) return json({ error: "Please describe your request." }, 400);
    (r.requests ||= []).push({ date: new Date().toISOString(), text: t }); r.requests = r.requests.slice(-20);
    await env.DB.put("r:" + r.id, JSON.stringify(r));
    await mail(env, env.OWNER_EMAIL, "New change request: " + r.url, t);
    return json(view(r, env));
  }
  return json({ error: "Not found" }, 404);
}
async function weekly(env) {
  const ids = (await env.DB.list({ prefix: "s:" })).keys.map((k) => k.name.slice(2)); let sent = 0;
  for (const id of ids) {
    const r = await load(env, id); if (!r) continue;
    try {
      const s = await scanSite(r.url), old = new Set(r.issues.map((i) => i.id)), now = new Set(s.issues.map((i) => i.id));
      const fixed = [...old].filter((x) => !now.has(x)), fresh = [...now].filter((x) => !old.has(x));
      Object.assign(r, { issues: s.issues, score: s.score }); (r.history ||= []).push({ date: new Date().toISOString().slice(0, 10), score: s.score }); r.history = r.history.slice(-26);
      await env.DB.put("r:" + id, JSON.stringify(r));
      const text = `Weekly tracking report for ${r.url}\n\nHealth score: ${s.score}/100\nResolved since last week: ${fixed.length}\nNew issues: ${fresh.length}\nOpen issues: ${s.issues.length}\n\n` + s.issues.map((i) => `- [${i.severity}] ${i.title}`).join("\n") + "\n\nReply to this email with any change requests.";
      if (await mail(env, r.email, "Your weekly tracking report", text)) sent++;
    } catch {}
  }
  return { checked: ids.length, sent };
}
export default {
  async fetch(req, env) {
    const p = new URL(req.url).pathname;
    if (p.startsWith("/api/")) { try { return await api(req, env, p); } catch { return json({ error: "Something went wrong." }, 500); } }
    return env.ASSETS ? env.ASSETS.fetch(req) : new Response("Not found", { status: 404 });
  },
  async scheduled(_e, env, ctx) { ctx.waitUntil(weekly(env)); },
  weekly,
};
