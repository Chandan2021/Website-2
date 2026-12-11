// Google Ads audit engine: pure function, snapshot in -> findings out. No AI needed for these rules.
const n = (x) => Number(x) || 0;
const sum = (a, k) => a.reduce((s, r) => s + n(r[k]), 0);
const W = { critical: 30, high: 18, medium: 9, low: 4 };
const ORDER = { critical: 3, high: 2, medium: 1, low: 0 };
const r2 = (x) => Math.round(x * 100) / 100;
export function audit(s) {
  const C = s.campaigns || [], K = s.keywords || [], T = s.terms || [], A = s.ads || [];
  const cost = sum(C, "cost"), conv = sum(C, "conv"), value = sum(C, "value");
  const cpa = conv ? cost / conv : null, roas = cost ? value / cost : null;
  const minSpend = Math.max(20, cost * 0.01);
  const F = [];
  const add = (id, severity, title, why, action, evidence = [], impact = 0) => F.push({ id, severity, title, why, action, evidence: evidence.slice(0, 10), impact: r2(impact) });
  const live = C.filter((c) => c.status === "ENABLED");
  if (cost > 100 && conv === 0) add("no-conversions", "critical", "No conversions recorded in the last 30 days", "Spend with zero tracked conversions means Google cannot optimise and you cannot judge results. Conversion tracking may be broken.", "Check conversion actions and the website tag first, then re-run this audit.", [{ spend: r2(cost) }], cost);
  const zc = live.filter((c) => n(c.cost) >= Math.max(50, cost * 0.03) && n(c.conv) === 0 && conv > 0);
  if (zc.length) add("zero-conv-campaigns", "high", `${zc.length} campaign${zc.length > 1 ? "s" : ""} spending with no conversions`, "These campaigns are using budget without delivering results while the rest of the account converts.", "Review targeting and landing pages, or pause until fixed.", zc.map((c) => ({ campaign: c.name, spend: r2(n(c.cost)) })), sum(zc, "cost"));
  const wk = K.filter((k) => n(k.cost) >= minSpend && n(k.conv) === 0).sort((a, b) => n(b.cost) - n(a.cost));
  if (wk.length) add("wasted-keywords", "high", `${wk.length} keyword${wk.length > 1 ? "s" : ""} spent money with no conversions`, "These keywords took clicks and budget but never produced a conversion in 30 days.", "Lower bids, tighten match type or pause them.", wk.map((k) => ({ keyword: k.text, match: k.match, campaign: k.campaign, spend: r2(n(k.cost)), clicks: n(k.clicks) })), sum(wk, "cost"));
  const wt = T.filter((t) => n(t.cost) >= minSpend / 2 && n(t.conv) === 0).sort((a, b) => n(b.cost) - n(a.cost));
  if (wt.length) add("negative-candidates", "high", `${wt.length} search terms to review as negative keywords`, "People searched these terms, clicked, and did not convert. Blocking irrelevant ones stops the waste.", "Review the list and add the irrelevant terms as negative keywords after your approval.", wt.map((t) => ({ term: t.term, campaign: t.campaign, spend: r2(n(t.cost)) })), sum(wt, "cost"));
  const cn = live.filter((c) => c.type === "SEARCH" && c.contentNet);
  if (cn.length) add("search-on-display", "high", "Display Network is switched on in Search campaigns", "Search campaigns that also run on the Display Network usually waste budget on low-intent placements.", "Turn off the Display Network setting in these campaigns.", cn.map((c) => ({ campaign: c.name, spend: r2(n(c.cost)) })), sum(cn, "cost") * 0.2);
  const bad = A.filter((a) => /DISAPPROVED/i.test(a.approval || ""));
  if (bad.length) add("disapproved-ads", "critical", `${bad.length} disapproved ad${bad.length > 1 ? "s" : ""}`, "Disapproved ads do not run, so you lose impressions and may have no ad running in some ad groups.", "Open each ad's policy details and edit or replace it.", bad.map((a) => ({ campaign: a.campaign, adGroup: a.adGroup })));
  const byG = {}; for (const a of A) if (/ENABLED/i.test(a.status || "") && !/DISAPPROVED/i.test(a.approval || "")) { const k = a.campaign + "||" + a.adGroup; byG[k] = (byG[k] || 0) + 1; }
  const thin = Object.entries(byG).filter(([, c]) => c < 2);
  if (thin.length) add("single-ad", "medium", `${thin.length} ad group${thin.length > 1 ? "s" : ""} with only one active ad`, "A single ad leaves nothing to test, so you cannot find out what wording performs best.", "Add a second responsive search ad with different headlines.", thin.map(([k]) => ({ campaign: k.split("||")[0], adGroup: k.split("||")[1] })));
  const weak = A.filter((a) => /POOR/i.test(a.strength || ""));
  if (weak.length) add("poor-ad-strength", "medium", `${weak.length} ad${weak.length > 1 ? "s" : ""} rated Poor for ad strength`, "Poor ad strength usually means too few or too similar headlines, which limits delivery.", "Add more distinct headlines and descriptions.", weak.map((a) => ({ campaign: a.campaign, adGroup: a.adGroup })));
  const lq = K.filter((k) => n(k.qs) > 0 && n(k.qs) <= 4 && n(k.cost) >= minSpend).sort((a, b) => n(b.cost) - n(a.cost));
  if (lq.length) add("low-quality-score", "medium", `${lq.length} spending keyword${lq.length > 1 ? "s" : ""} with Quality Score 4 or lower`, "Low Quality Score raises your cost per click and lowers your ad position.", "Match the ad text and landing page to each keyword, or split the keyword into its own ad group.", lq.map((k) => ({ keyword: k.text, qs: n(k.qs), spend: r2(n(k.cost)) })), sum(lq, "cost") * 0.2);
  const lim = live.filter((c) => n(c.lostBudget) > 0.2 && n(c.conv) > 0 && (cpa === null || n(c.cost) / n(c.conv) <= cpa)).sort((a, b) => n(b.lostBudget) - n(a.lostBudget));
  if (lim.length) add("budget-limited-winners", "medium", `${lim.length} good campaign${lim.length > 1 ? "s" : ""} limited by budget`, "These campaigns convert at or below your account average cost but miss impressions because the daily budget runs out.", "Consider raising the daily budget by about 20% and watch the cost per conversion.", lim.map((c) => ({ campaign: c.name, lostToBudget: Math.round(n(c.lostBudget) * 100) + "%", dailyBudget: r2(n(c.budget)) })));
  const lr = live.filter((c) => n(c.lostRank) > 0.5 && n(c.cost) >= minSpend);
  if (lr.length) add("lost-to-rank", "medium", `${lr.length} campaign${lr.length > 1 ? "s" : ""} losing over half of impressions to ad rank`, "Competitors are ranking above you. Raising bids alone is costly; quality and relevance usually help more.", "Improve ad relevance, landing pages and Quality Score before raising bids.", lr.map((c) => ({ campaign: c.name, lostToRank: Math.round(n(c.lostRank) * 100) + "%" })));
  const sp = live.filter((c) => c.type === "SEARCH" && c.searchNet);
  if (sp.length) add("search-partners", "low", "Search Partners enabled", "Search Partners traffic often converts worse. Test excluding it and compare.", "Run an experiment with Search Partners off.", sp.map((c) => ({ campaign: c.name })));
  const top = [...C].sort((a, b) => n(b.cost) - n(a.cost))[0];
  if (top && cost && n(top.cost) / cost > 0.6 && C.length > 1) add("spend-concentration", "low", "Over 60% of spend sits in one campaign", "Heavy concentration raises risk if that campaign performs worse.", "Check whether other campaigns deserve more budget.", [{ campaign: top.name, share: Math.round((n(top.cost) / cost) * 100) + "%" }]);
  F.sort((a, b) => ORDER[b.severity] - ORDER[a.severity] || b.impact - a.impact);
  const score = Math.round(100 / (1 + F.reduce((t, f) => t + W[f.severity], 0) / 50));
  const waste = r2(sum(F.filter((f) => ["wasted-keywords", "negative-candidates", "zero-conv-campaigns"].includes(f.id)).map((f) => ({ v: f.impact })), "v") * 0.7);
  const negatives = wt.slice(0, 25).map((t) => ({ term: t.term, campaign: t.campaign, campaignId: t.campaignId || "", matchType: "EXACT" }));
  return { currency: s.currency || "AUD", summary: { campaigns: C.length, spend: r2(cost), conversions: r2(conv), cpa: cpa === null ? null : r2(cpa), roas: roas === null ? null : r2(roas) }, score, estimatedWaste: waste, findings: F, proposed: { negatives } };
}
