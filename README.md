# Signal Harbour site + free tracking scanner

Layout: public/ (website), src/worker.js (API + weekly cron), src/scan.js (scanner rules), test/ (tests).

Run tests:   npm test            Local preview (fake store at demo-store.test): npm run preview  -> http://localhost:8787

## Deploy (replaces your current repo contents)
1. Put these files in your GitHub repo (keep wrangler.jsonc at the root). Cloudflare redeploys with `npx wrangler deploy`.
2. wrangler.jsonc asks for a KV namespace named DB. Recent Wrangler creates it automatically; if the build says it cannot, create a KV namespace in the dashboard and add its id under kv_namespaces.
3. Worker > Settings > Variables and Secrets (all optional, the site works in demo mode without them):
   STRIPE_SECRET_KEY, STRIPE_PRICE_MONITOR, STRIPE_PRICE_CARE, STRIPE_WEBHOOK_SECRET   (real payments)
   RESEND_API_KEY, MAIL_FROM, OWNER_EMAIL                                                (weekly emails, request alerts)
   ANTHROPIC_API_KEY, CLAUDE_MODEL                                                       (Claude-written action plan)
4. Stripe: create two monthly prices, add a webhook to https://YOUR-DOMAIN/api/stripe-webhook for checkout.session.completed.
5. Add a Cloudflare rate-limiting rule on /api/scan for extra abuse protection.
