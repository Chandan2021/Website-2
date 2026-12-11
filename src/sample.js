// Realistic fake account so people can see a report without connecting anything.
export const sampleSnapshot = () => ({ v: 1, days: 30, currency: "AUD", name: "Sample Stone Supplies (demo data)", timezone: "Australia/Sydney",
  campaigns: [
    { id: "1", name: "Search | Pavers | Brand", status: "ENABLED", type: "SEARCH", searchNet: true, contentNet: false, budget: 40, cost: 980, clicks: 610, impr: 7400, conv: 52, value: 14200, lostBudget: 0.02, lostRank: 0.1 },
    { id: "2", name: "Search | Pavers | Generic", status: "ENABLED", type: "SEARCH", searchNet: true, contentNet: true, budget: 120, cost: 3150, clicks: 1380, impr: 61000, conv: 41, value: 9800, lostBudget: 0.34, lostRank: 0.58 },
    { id: "3", name: "Search | Tiles", status: "ENABLED", type: "SEARCH", searchNet: false, contentNet: false, budget: 60, cost: 1260, clicks: 520, impr: 22000, conv: 31, value: 7900, lostBudget: 0.27, lostRank: 0.22 },
    { id: "4", name: "Shopping | All products", status: "ENABLED", type: "SHOPPING", searchNet: false, contentNet: false, budget: 50, cost: 870, clicks: 700, impr: 29000, conv: 0, value: 0, lostBudget: 0, lostRank: 0 }],
  keywords: [
    { campaign: "Search | Pavers | Generic", adGroup: "Cheap pavers", text: "cheap pavers", match: "BROAD", qs: 3, cost: 410, clicks: 220, conv: 0 },
    { campaign: "Search | Pavers | Generic", adGroup: "Pavers", text: "pavers sydney", match: "PHRASE", qs: 7, cost: 760, clicks: 310, conv: 14 },
    { campaign: "Search | Tiles", adGroup: "Outdoor tiles", text: "outdoor tiles", match: "BROAD", qs: 4, cost: 330, clicks: 140, conv: 0 },
    { campaign: "Search | Pavers | Generic", adGroup: "Used pavers", text: "second hand pavers", match: "BROAD", qs: 2, cost: 190, clicks: 95, conv: 0 }],
  terms: [
    { campaign: "Search | Pavers | Generic", term: "second hand pavers free", cost: 120, clicks: 60, conv: 0 },
    { campaign: "Search | Pavers | Generic", term: "paver installation jobs", cost: 85, clicks: 41, conv: 0 },
    { campaign: "Search | Tiles", term: "bathroom tiles diy", cost: 64, clicks: 30, conv: 0 },
    { campaign: "Search | Pavers | Generic", term: "paver moulds", cost: 52, clicks: 26, conv: 0 }],
  ads: [
    { campaign: "Search | Pavers | Generic", adGroup: "Cheap pavers", status: "ENABLED", approval: "APPROVED", strength: "POOR", type: "RESPONSIVE_SEARCH_AD" },
    { campaign: "Search | Pavers | Generic", adGroup: "Pavers", status: "ENABLED", approval: "APPROVED", strength: "GOOD", type: "RESPONSIVE_SEARCH_AD" },
    { campaign: "Search | Pavers | Generic", adGroup: "Pavers", status: "ENABLED", approval: "APPROVED", strength: "AVERAGE", type: "RESPONSIVE_SEARCH_AD" },
    { campaign: "Search | Tiles", adGroup: "Outdoor tiles", status: "ENABLED", approval: "DISAPPROVED", strength: "AVERAGE", type: "RESPONSIVE_SEARCH_AD" }] });
