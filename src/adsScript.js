// Google Ads Script that collects 30-day aggregates and sends them to your API. Runs inside the customer's account.
export const makeScript = (url, token) => `/* Max Opti AI data sync. Read-only: it only reads statistics and sends them to ${url} */
var URL = '${url}', TOKEN = '${token}';
function q(g) { var o = [], it = AdsApp.search(g); while (it.hasNext()) o.push(it.next()); return o; }
function N(x) { return Number(x) || 0; }
function main() {
  var a = AdsApp.currentAccount();
  var d = { v: 1, days: 30, currency: a.getCurrencyCode(), name: a.getName(), timezone: a.getTimeZone() };
  d.campaigns = q("SELECT campaign.id, campaign.name, campaign.status, campaign.advertising_channel_type, campaign.network_settings.target_search_network, campaign.network_settings.target_content_network, campaign_budget.amount_micros, metrics.cost_micros, metrics.clicks, metrics.impressions, metrics.conversions, metrics.conversions_value, metrics.search_budget_lost_impression_share, metrics.search_rank_lost_impression_share FROM campaign WHERE segments.date DURING LAST_30_DAYS AND campaign.status != 'REMOVED'").map(function (r) {
    return { id: String(r.campaign.id), name: r.campaign.name, status: String(r.campaign.status), type: String(r.campaign.advertisingChannelType), searchNet: !!r.campaign.networkSettings.targetSearchNetwork, contentNet: !!r.campaign.networkSettings.targetContentNetwork, budget: N(r.campaignBudget.amountMicros) / 1e6, cost: N(r.metrics.costMicros) / 1e6, clicks: N(r.metrics.clicks), impr: N(r.metrics.impressions), conv: N(r.metrics.conversions), value: N(r.metrics.conversionsValue), lostBudget: N(r.metrics.searchBudgetLostImpressionShare), lostRank: N(r.metrics.searchRankLostImpressionShare) }; });
  d.keywords = q("SELECT campaign.name, ad_group.name, ad_group_criterion.keyword.text, ad_group_criterion.keyword.match_type, ad_group_criterion.quality_info.quality_score, metrics.cost_micros, metrics.clicks, metrics.conversions FROM keyword_view WHERE segments.date DURING LAST_30_DAYS AND ad_group_criterion.status = 'ENABLED' AND metrics.cost_micros > 0 ORDER BY metrics.cost_micros DESC LIMIT 300").map(function (r) {
    return { campaign: r.campaign.name, adGroup: r.adGroup.name, text: r.adGroupCriterion.keyword.text, match: String(r.adGroupCriterion.keyword.matchType), qs: N(r.adGroupCriterion.qualityInfo && r.adGroupCriterion.qualityInfo.qualityScore), cost: N(r.metrics.costMicros) / 1e6, clicks: N(r.metrics.clicks), conv: N(r.metrics.conversions) }; });
  d.terms = q("SELECT campaign.name, search_term_view.search_term, metrics.cost_micros, metrics.clicks, metrics.conversions FROM search_term_view WHERE segments.date DURING LAST_30_DAYS AND metrics.cost_micros > 0 ORDER BY metrics.cost_micros DESC LIMIT 300").map(function (r) {
    return { campaign: r.campaign.name, term: r.searchTermView.searchTerm, cost: N(r.metrics.costMicros) / 1e6, clicks: N(r.metrics.clicks), conv: N(r.metrics.conversions) }; });
  d.ads = q("SELECT campaign.name, ad_group.name, ad_group_ad.status, ad_group_ad.policy_summary.approval_status, ad_group_ad.ad_strength, ad_group_ad.ad.type FROM ad_group_ad WHERE ad_group_ad.status != 'REMOVED' AND campaign.status = 'ENABLED' AND ad_group.status = 'ENABLED' LIMIT 500").map(function (r) {
    return { campaign: r.campaign.name, adGroup: r.adGroup.name, status: String(r.adGroupAd.status), approval: String(r.adGroupAd.policySummary.approvalStatus), strength: String(r.adGroupAd.adStrength), type: String(r.adGroupAd.ad.type) }; });
  var res = UrlFetchApp.fetch(URL, { method: 'post', contentType: 'application/json', headers: { Authorization: 'Bearer ' + TOKEN }, payload: JSON.stringify(d), muteHttpExceptions: true });
  Logger.log('Max Opti AI upload status: ' + res.getResponseCode() + ' ' + res.getContentText().slice(0, 200));
}
`;
