# Max Opti AI site + free tracking scanner

Layout: public/ (website), src/worker.js (API + weekly cron), src/scan.js (scanner rules), test/ (tests).

Run tests:   npm test            Local preview (fake store at demo-store.test): npm run preview  -> http://localhost:8787

## Deploy (replaces your current repo contents)
1. Put these files in your GitHub repo (keep wrangler.jsonc at the root). Cloudflare redeploys with `npx wrangler deploy`.
2. wrangler.jsonc asks for a KV namespace named DB. Recent Wrangler creates it automatically; if the build says it cannot, create a KV namespace in the dashboard and add its id under kv_namespaces.
3. Worker > Settings > Variables and Secrets (all optional, the site works in demo mode without them):
   STRIPE_SECRET_KEY, STRIPE_PRICE_MONITOR, STRIPE_PRICE_CARE, STRIPE_WEBHOOK_SECRET   (real payments)
   RESEND_API_KEY, MAIL_FROM, OWNER_EMAIL                                                (weekly emails, request alerts)
   ANTHROPIC_API_KEY, CLAUDE_MODEL                                                       (Claude-written action plan)
4. Easiest payments (no code): in Stripe create two monthly Payment Links (A$49 Monitor, A$199 Care). Add variables PAYMENT_LINK_MONITOR and PAYMENT_LINK_CARE (the link URLs), STRIPE_WEBHOOK_SECRET, and optionally STRIPE_PORTAL_URL (Stripe customer portal link for "Manage billing"). Set each link's after-payment redirect to https://YOUR-DOMAIN/?paid=1#scan.
   Alternative using the API: STRIPE_SECRET_KEY plus the price IDs above.
   Stripe: create two monthly prices, add a webhook to https://YOUR-DOMAIN/api/stripe-webhook for checkout.session.completed.
5. Add a Cloudflare rate-limiting rule on /api/scan for extra abuse protection.

## Google Ads audit (beta): how to test with a real account
1. Open /ads.html on your deployed site, enter your email and click "Get my script".
2. In Google Ads: Tools > Bulk actions > Scripts > + > paste the script > Authorize > Run.
   (For many accounts, paste it into a Manager (MCC) account's scripts and loop over child accounts later.)
3. The page updates by itself when the data arrives. Nothing in the ad account is changed: the script only reads statistics.
Note: the script has been syntax-checked but not yet run inside a real Google Ads account. Check the script's log for "Max Opti AI upload status: 200".
