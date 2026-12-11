// Google sign-in (OAuth) + Google Ads REST API helpers. Needs: GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_ADS_DEV_TOKEN, TOKEN_KEY.
const SCOPE = "https://www.googleapis.com/auth/adwords";
const N = (x) => Number(x) || 0;
export const enabled = (env) => !!(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET && env.GOOGLE_ADS_DEV_TOKEN && env.TOKEN_KEY);
const base = (env) => "https://googleads.googleapis.com/" + (env.GOOGLE_ADS_API_VERSION || "v21"); // update to Google's current version
export const authUrl = (env, origin, state) => "https://accounts.google.com/o/oauth2/v2/auth?" + new URLSearchParams({ client_id: env.GOOGLE_CLIENT_ID, redirect_uri: origin + "/api/ads/google/callback", response_type: "code", scope: SCOPE, access_type: "offline", prompt: "consent", state });
const key = async (env) => crypto.subtle.importKey("raw", await crypto.subtle.digest("SHA-256", new TextEncoder().encode(env.TOKEN_KEY)), "AES-GCM", false, ["encrypt", "decrypt"]);
const b64 = (u) => btoa(String.fromCharCode(...u)), unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
export async function seal(env, text) { const iv = crypto.getRandomValues(new Uint8Array(12)); return b64(iv) + "." + b64(new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await key(env), new TextEncoder().encode(text)))); }
export async function unseal(env, s) { const [i, c] = s.split("."); return new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(i) }, await key(env), unb64(c))); }
const tok = async (env, params) => (await fetch("https://oauth2.googleapis.com/token", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET, ...params }) })).json();
export const exchange = (env, origin, code) => tok(env, { code, redirect_uri: origin + "/api/ads/google/callback", grant_type: "authorization_code" });
export async function accessToken(env, refresh) { const d = await tok(env, { refresh_token: refresh, grant_type: "refresh_token" }); if (!d.access_token) throw new Error("Google sign-in expired. Please reconnect."); return d.access_token; }
export const revoke = (token) => fetch("https://oauth2.googleapis.com/revoke", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ token }) }).catch(() => {});
const H = (env, at, login) => ({ authorization: "Bearer " + at, "developer-token": env.GOOGLE_ADS_DEV_TOKEN, "content-type": "application/json", ...(login ? { "login-customer-id": String(login) } : {}) });
export async function listCustomers(env, at) { const r = await fetch(base(env) + "/customers:listAccessibleCustomers", { headers: H(env, at) }); const d = await r.json(); return (d.resourceNames || []).map((x) => x.split("/")[1]); }
export async function gaql(env, at, cid, login, query) {
  const r = await fetch(`${base(env)}/customers/${cid}/googleAds:search`, { method: "POST", headers: H(env, at, login), body: JSON.stringify({ query, pageSize: 10000 }) });
  const d = await r.json(); if (!r.ok) throw new Error(d.error?.message || "Google Ads request failed"); return d.results || [];
}
export async function listAccounts(env, at) {
  const out = [];
  for (const id of (await listCustomers(env, at)).slice(0, 15)) {
    try {
      const c = (await gaql(env, at, id, null, "SELECT customer.descriptive_name, customer.manager FROM customer LIMIT 1"))[0]?.customer || {};
      if (!c.manager) { out.push({ id, name: c.descriptiveName || id, login: "" }); continue; }
      const kids = await gaql(env, at, id, id, "SELECT customer_client.id, customer_client.descriptive_name, customer_client.manager FROM customer_client WHERE customer_client.level = 1");
      for (const k of kids) if (!k.customerClient.manager) out.push({ id: String(k.customerClient.id), name: k.customerClient.descriptiveName || String(k.customerClient.id), login: id });
    } catch {}
  }
  return out.slice(0, 40);
}
const D = "segments.date DURING LAST_30_DAYS";
export async function fetchSnapshot(env, at, cid, login) {
  const q = (s) => gaql(env, at, cid, login, s);
  const [cu, ca, kw, st, ad] = await Promise.all([
    q("SELECT customer.descriptive_name, customer.currency_code FROM customer LIMIT 1"),
    q(`SELECT campaign.id, campaign.name, campaign.status, campaign.advertising_channel_type, campaign.network_settings.target_search_network, campaign.network_settings.target_content_network, campaign_budget.amount_micros, metrics.cost_micros, metrics.clicks, metrics.impressions, metrics.conversions, metrics.conversions_value, metrics.search_budget_lost_impression_share, metrics.search_rank_lost_impression_share FROM campaign WHERE ${D} AND campaign.status != 'REMOVED'`),
    q(`SELECT campaign.name, ad_group.name, ad_group_criterion.keyword.text, ad_group_criterion.keyword.match_type, ad_group_criterion.quality_info.quality_score, metrics.cost_micros, metrics.clicks, metrics.conversions FROM keyword_view WHERE ${D} AND ad_group_criterion.status = 'ENABLED' AND metrics.cost_micros > 0 ORDER BY metrics.cost_micros DESC LIMIT 300`),
    q(`SELECT campaign.id, campaign.name, search_term_view.search_term, metrics.cost_micros, metrics.clicks, metrics.conversions FROM search_term_view WHERE ${D} AND metrics.cost_micros > 0 ORDER BY metrics.cost_micros DESC LIMIT 300`),
    q("SELECT campaign.name, ad_group.name, ad_group_ad.status, ad_group_ad.policy_summary.approval_status, ad_group_ad.ad_strength, ad_group_ad.ad.type FROM ad_group_ad WHERE ad_group_ad.status != 'REMOVED' AND campaign.status = 'ENABLED' AND ad_group.status = 'ENABLED' LIMIT 500")]);
  const c = cu[0]?.customer || {};
  return { v: 1, days: 30, currency: c.currencyCode || "AUD", name: c.descriptiveName || cid,
    campaigns: ca.map((r) => ({ id: String(r.campaign.id), name: r.campaign.name, status: r.campaign.status, type: r.campaign.advertisingChannelType, searchNet: !!r.campaign.networkSettings?.targetSearchNetwork, contentNet: !!r.campaign.networkSettings?.targetContentNetwork, budget: N(r.campaignBudget?.amountMicros) / 1e6, cost: N(r.metrics.costMicros) / 1e6, clicks: N(r.metrics.clicks), impr: N(r.metrics.impressions), conv: N(r.metrics.conversions), value: N(r.metrics.conversionsValue), lostBudget: N(r.metrics.searchBudgetLostImpressionShare), lostRank: N(r.metrics.searchRankLostImpressionShare) })),
    keywords: kw.map((r) => ({ campaign: r.campaign.name, adGroup: r.adGroup.name, text: r.adGroupCriterion.keyword.text, match: r.adGroupCriterion.keyword.matchType, qs: N(r.adGroupCriterion.qualityInfo?.qualityScore), cost: N(r.metrics.costMicros) / 1e6, clicks: N(r.metrics.clicks), conv: N(r.metrics.conversions) })),
    terms: st.map((r) => ({ campaignId: String(r.campaign.id), campaign: r.campaign.name, term: r.searchTermView.searchTerm, cost: N(r.metrics.costMicros) / 1e6, clicks: N(r.metrics.clicks), conv: N(r.metrics.conversions) })),
    ads: ad.map((r) => ({ campaign: r.campaign.name, adGroup: r.adGroup.name, status: r.adGroupAd.status, approval: r.adGroupAd.policySummary?.approvalStatus || "", strength: r.adGroupAd.adStrength || "", type: r.adGroupAd.ad?.type || "" })) };
}
export async function mutate(env, at, cid, login, resource, operations) {
  const r = await fetch(`${base(env)}/customers/${cid}/${resource}:mutate`, { method: "POST", headers: H(env, at, login), body: JSON.stringify({ operations }) });
  const d = await r.json(); if (!r.ok) throw new Error(d.error?.message || "Google Ads rejected the change"); return d;
}
