# Deploying SellerOne

Two parts: the website on Vercel, and the Analyzer search server on a small Linux VM.

## 1. Website (Vercel)

```bash
npm run build:dist                      # builds dist/ with the Analyzer (the .vercel project link inside it is kept)
cd dist && npx vercel deploy --prod --yes
```

Environment variables (Vercel project settings, Production):

| Name                                  | Used by                                                                        |
| ------------------------------------- | ------------------------------------------------------------------------------ |
| `TOKENHARBOR_API_KEY`, `_2` ... `_10` | AI assistant (used in random order)                                            |
| `GROQ_API_KEY`                        | AI assistant backup                                                            |
| `SHADOWFAX_TOKEN`                     | Shadowfax courier tracking (required for Shadowfax)                            |
| `PROXY_KEY`                           | `api/search.js` to the search server; must equal the server's `PROXY_KEY`      |
| `ANALYZER_ORIGIN`                     | `api/search.js`: the search server's HTTPS address (required for the Analyzer) |

Without `ANALYZER=1` (`python3 build/make_static.py`) the Analyzer page and its menu links are left out of the build.

## 2. Analyzer search server (Linux VM)

- Any small x86-64 Ubuntu VM works (the Oracle Cloud Always Free E2.1.Micro is enough). It needs Python 3 and the Lightpanda binary.
- Copy `server/server.py` and `server/scraper.py` to `~/app`, and put the Lightpanda binary at `~/app/lightpanda-bin/lightpanda`.
- Run it as a service listening on `127.0.0.1:8765` with:
  `HOST=127.0.0.1 PORT=8765 PUBLIC=1 DAILY_LIMIT=20 PROXY_KEY=<long random string>`
- Put an HTTPS proxy (for example Caddy) in front of it and open ports 80 and 443 in the VM firewall and the cloud network rules.
- Update after a code change: copy `server/server.py` and `server/scraper.py` over and restart the service.

In `PUBLIC=1` mode the server answers nobody except the Vercel function: a request without the right `PROXY_KEY` gets "not found",
and a search without a valid Google login gets 401.

## Notes

- Meesho or Flipkart may block datacenter addresses. If every search returns nothing, that is the cause, not a bug.
- Rotate keys by changing them in Vercel and in `.env.local`; never commit them.

## Sales file insights (the + button in the assistant)

The file is read in the visitor's browser (`site/insights-core.js`, run in a Web Worker). Only a short summary of numbers goes to
`api/insights.js`, which checks it field by field, counts it against a **10 per month** allowance and asks the AI with no tools.

One-time setup: run the last section of `docs/supabase-setup.sql` ("Sales file insights") in the Supabase SQL editor. It creates
the two counter tables and the `use_insight()` / `refund_insight()` functions. Until it is run the feature refuses requests
(it never fails open), so nobody can use it for free. No new environment variables are needed.

Tests: `npm test` covers the reader (including hostile files) and the endpoint (limits, refunds, fail-closed).
