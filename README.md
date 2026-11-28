# Aeris Air Intelligence

A futuristic-feeling, installable static PWA for observed India CPCB air readings, route comparisons, personal scenario planning, local community actions, and optional Gen-AI guidance. Responsive layouts fit phones and tablets; use the **Use on mobile** button for install steps and a copyable app link.

## Seven working tabs

- **Intelligence Hub:** select a city or use GPS, inspect the observed station AQI and pollutant sub-indices, refresh, share, export, and log a check-in.
- **Exposure Twin:** compare time, commute, and filter choices against the station AQI with an illustrative AQI-hours index. It is not a concentration or inhaled-dose estimate.
- **Clean-Air Routes:** geocode places with Photon (Nominatim fallback), draw an OSRM road route, query nearby CPCB stations, and compare travel-mode assumptions. Transit durations and corridor air are not measured.
- **What-If Lab:** compare behavior scenarios using the selected station AQI and clearly labeled emissions assumptions.
- **AI Copilot:** connect a model provider and ask questions grounded in the observed CPCB snapshot and app scenario state.
- **Impact Ledger:** save check-ins and actions locally, track the checklist, and export or reset your ledger.
- **Community:** compare live stations returned for the selected city, join local challenges, draft an AI advisory, and save local observations.

## Free data and AI services

- **Observed air data:** public CPCB station readings through `api.dharun.dev` (third-party India API).
- **Geocoding:** Photon / OpenStreetMap, with Nominatim as a fallback.
- **Road routing:** public OSRM server. Public services have shared capacity and can change availability or usage limits.
- **AI:** Gemini 3.8 Flash is selected as the free-tier option by default. It requires your own Google AI Studio API key; create one at https://aistudio.google.com/apikey and paste it into AI Copilot. Google free access and quotas can change. OpenRouter's `openrouter/free` router is also available with an OpenRouter key. Groq, OpenAI, Anthropic, and local Ollama options are included.
- Gemini 503/504 overload responses are retried twice with short backoff; quota errors are identified separately.

Live CPCB, Photon, and OSRM features do not need your AI key. The app does not include, mint, or share API keys. Create your own [Gemini API key](https://aistudio.google.com/apikey) or [OpenRouter key](https://openrouter.ai/settings/keys) and paste it into AI Copilot. The key remains in the active tab's memory and is cleared when the page closes; provider and model preferences are saved locally. When you ask AI, your prompt and the displayed air snapshot are sent to that provider. Review provider privacy terms before use. Static GitHub Pages cannot protect a shared server-side secret.

## Data integrity and offline use

- The app uses reported CPCB station values as its only air-quality measurements. It does not fetch weather or air-quality forecast models.
- Exposure, route, and What-If scores are explicitly illustrative comparisons. Route endpoints do not indicate pollution across the whole trip; mode timing and CO₂ factors are assumptions.
- Offline mode can show the last saved station snapshot. Its source timestamp remains visible; a saved value is not a new reading.
- Service-worker cache version: `aeris-app-shell-v3.1.0`.
- This is informational and does not replace official pollution alerts or professional medical advice.

## Update the existing GitHub Pages site

The package is for the current repository and URL:

- Repository: [ashishkr1616-jpg/aeris-urban-air-quality-assistant](https://github.com/ashishkr1616-jpg/aeris-urban-air-quality-assistant)
- Site: [ashishkr1616-jpg.github.io/aeris-urban-air-quality-assistant](https://ashishkr1616-jpg.github.io/aeris-urban-air-quality-assistant/)

Extract the ZIP and upload its seven files to the repository root on the existing `main` branch. Keep unrelated repository files. Commit the changes, then wait for the existing GitHub Pages deployment to finish. This ZIP does not publish anything by itself.


## Automated quality checks

The repository includes a dependency-free Node.js regression suite.

Run locally with Node.js 20 or newer:

```bash
npm test
```

The suite currently checks:

- document language and mobile viewport metadata;
- the seven primary navigation sections and matching page containers;
- duplicate HTML IDs;
- JavaScript syntax in inline script blocks;
- common accidental API-key/token patterns in the public HTML;
- session-only LLM key handling and omitted credentials;
- HTML escaping in the AI Markdown rendering path;
- absence of `eval`, `new Function`, and `document.write`;
- accessibility foundations (focus visibility, reduced motion, live regions);
- PWA manifest metadata, service-worker lifecycle, and local assets;
- presence of key user-facing controls.

GitHub Actions runs these checks on pushes and pull requests. A failed check blocks the custom Pages deployment job. These are regression checks, not a substitute for browser-based end-to-end testing, a professional penetration test, a full WCAG audit, or the Hack2Skill evaluator. Third-party CPCB proxy, geocoding, routing, and AI-provider availability must be tested in the target browser and network environment.

## Competition submission notes

- Public source repository: this repository.
- Deployed project: https://ashishkr1616-jpg.github.io/aeris-urban-air-quality-assistant/
- The project is a static PWA. Users provide their own AI-provider key in the active browser session; no shared API secret is embedded in the public source.
- AI features are optional. Live CPCB station data and the non-AI application features remain separate from the LLM connection.
