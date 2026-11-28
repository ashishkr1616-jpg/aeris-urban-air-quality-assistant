# Shared AI Copilot — Cloudflare Worker

This Worker keeps the OpenRouter key server-side. The GitHub Pages site never receives it.

## Security defaults

- Only accepts requests from `https://ashishkr1616-jpg.github.io`.
- Uses Cloudflare Durable Objects to limit each IP to 20 AI requests per hour and the entire public site to 100 requests per day.
- Restricts payload size, message count, message length, model choice, output tokens, and request time.
- Does not log prompts or provider responses.
- Never returns the upstream provider error body or API key to visitors.

The Worker is public by design, so anonymous users share your OpenRouter account quota. The per-IP limit reduces abuse but is not a hard global spend cap. Set a spending limit in OpenRouter and monitor usage.

## Deploy

1. Create/sign in to a Cloudflare account: https://dash.cloudflare.com/
2. On your laptop, install Node.js LTS and run:
   `npm install -g wrangler`
3. Open PowerShell in the `cloudflare-worker` folder and run `powershell -ExecutionPolicy Bypass -File .\\deploy.ps1`.
4. Sign in to Cloudflare in the browser when prompted.
5. When Wrangler asks for `OPENROUTER_API_KEY`, paste your OpenRouter key directly into that terminal prompt. It is saved as a private Worker secret; do not paste it into GitHub, source files, screenshots, or chat.
6. Copy the deployed `workers.dev` URL shown by Wrangler and send only that URL back so it can be connected to the website.

## Connect the website

Set `PUBLIC_AI_ENDPOINT` in the site's `index.html` to the deployed Worker URL ending in `/` (no trailing path required), then commit and publish the site. Until this is set, the public Copilot remains in local fallback mode.

## Change limits

Edit `RATE_LIMIT` and `RATE_WINDOW_MS` in `src/index.js`. Current defaults: 20 requests per IP per hour and 100 requests globally per day. Keep an OpenRouter account usage/spend limit enabled too.
