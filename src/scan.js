// Pure analysis: turns page HTML (+ GTM container JS) into a list of tracking issues.
const W = { critical: 30, high: 18, medium: 9, low: 4 };
const ORDER = { critical: 3, high: 2, medium: 1, low: 0 };
export function analyse(html = "", container = "", url = "") {
  const all = html + "\n" + container;
  const uniq = (re, s) => [...new Set([...s.matchAll(re)].map((m) => m[0]))];
  const gtm = uniq(/GTM-[A-Z0-9]{4,8}/g, html);
  const ga4 = uniq(/\bG-(?=[A-Z0-9]*\d)[A-Z0-9]{8,12}\b/g, all);
  const ua = /UA-\d{4,10}-\d+/.test(html) || /google-analytics\.com\/analytics\.js/.test(html);
  const aw = /AW-\d{6,12}/.test(all);
  const gtagLoaded = /googletagmanager\.com\/gtag\/js/.test(html);
  const cmp = /cookiebot|onetrust|cookieyes|usercentrics|iubenda|termly|osano|complianz|cookie-?law/i.test(all);
  const consent = /gtag\(\s*['"]consent['"]/.test(all) || /['"]consent['"]\s*,\s*['"]default['"]/.test(all) || /consent_?mode|ad_user_data/i.test(all);
  const platform = /cdn\.shopify\.com|Shopify\.theme/.test(html) ? "Shopify" : /woocommerce/i.test(html) ? "WooCommerce" : /Magento_|mage\/cookies/.test(html) ? "Magento" : /bigcommerce/i.test(html) ? "BigCommerce" : null;
  const ecom = /add_to_cart|view_item|begin_checkout|['"]purchase['"]/.test(all);
  const scripts = (html.match(/<script\b/gi) || []).length;
  const tracking = gtm.length || ga4.length || ua;
  const issues = [];
  const add = (id, severity, title, why, fix) => issues.push({ id, severity, title, why, fix });
  if (!tracking) add("no-tracking", "critical", "No analytics tag detected", "Without GA4 or GTM you cannot see which marketing brings in sales.", "Install a GTM container and a GA4 configuration tag, then verify in Tag Assistant.");
  if (ua) add("legacy-ua", "critical", "Old Universal Analytics code is still on the page", "Universal Analytics stopped processing data, so this code only slows the site and confuses reports.", "Remove the UA tag and confirm GA4 is collecting.");
  if (gtm.length && gtagLoaded && ga4.length) add("duplicate-ga4", "high", "GA4 may be loaded twice (directly and through GTM)", "Double loading can inflate sessions and conversions and mislead ad bidding.", "Keep GA4 in GTM only and remove the hard-coded gtag snippet, then compare event counts.");
  if (platform && !ecom) add("no-ecom-events", "high", `No e-commerce events detected on ${platform} store`, "Without view_item, add_to_cart and purchase events, Google Ads cannot optimise for real sales.", "Implement the GA4 e-commerce data layer and tags, and test with a real test order.");
  if (tracking && !cmp && !consent) add("no-consent", "high", "No cookie consent or Consent Mode signals found", "Australian privacy expectations and Google's Consent Mode v2 rules put ad measurement at risk without consent signals.", "Add a consent banner and set Consent Mode v2 defaults before tags fire.");
  if (cmp && !consent) add("cmp-no-mode", "medium", "Cookie banner found but Consent Mode defaults not visible", "A banner that does not pass consent to Google tags can leave conversions unmodelled.", "Check the banner integrates with Consent Mode v2 inside GTM.");
  if (platform && tracking && !aw) add("no-ads-tag", "medium", "No Google Ads conversion tag visible", "A store running ads needs a conversion tag so bidding can learn from purchases.", "Add the Google Ads conversion tag with Enhanced Conversions in GTM.");
  if (gtm.length > 1) add("multi-gtm", "medium", `${gtm.length} GTM containers found on one page`, "Multiple containers often hide duplicate tags and slow pages.", "Consolidate into one container or document why each exists.");
  if (scripts > 40) add("heavy-scripts", "low", `Heavy script load (${scripts} script tags)`, "Too many scripts slow the page, which hurts conversion rate and ad quality.", "Audit and remove unused tags and third-party scripts.");
  if (url.startsWith("http:")) add("no-https", "medium", "Site was reached over insecure HTTP", "Browsers warn visitors and tracking can be blocked.", "Force HTTPS redirects site-wide.");
  issues.sort((a, b) => ORDER[b.severity] - ORDER[a.severity]);
  const score = Math.max(0, 100 - issues.reduce((s, i) => s + W[i.severity], 0));
  return { issues, score, platform, gtm };
}
export const showCount = (n) => (n <= 2 ? n : n >= 5 ? 3 : 2);
