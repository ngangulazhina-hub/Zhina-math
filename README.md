# Zhina Math

Zhina Math is a browser-based scientific mathematics workspace. Its calculation engine runs locally in the browser using the bundled [Math.js](https://mathjs.org/) library and Zhina's own mathematics modules. It does **not** require a Grok API key, AI service, account, or network request to calculate expressions.

## Features

- Scientific expression evaluation with degree/radian modes
- Equation and inequality solving
- Simultaneous systems
- Function graphing
- Matrix operations
- Differentiation and integration
- Trigonometry, percentages, number bases, combinatorics, and statistics
- Locally stored calculation history and angle preference
- Installable Progressive Web App (PWA) with offline application-shell caching

## Requirements

- Node.js 22.16+
- npm

## Run locally

```bash
npm ci
npm run dev
```

Open `http://localhost:8080`.

## Verify and build

```bash
npm run typecheck
npm run lint
npm test
npm run build
npm run preview
```

The mathematical regression checks are included in `npm test` and can also be run alone with `npm run test:math`.

## Offline use

The production app registers `public/sw.js` and caches the app shell and same-origin assets after the first successful online visit. Once the app has loaded and its resources have been cached, reopen it from the same HTTPS origin while offline. Calculations run locally and do not need a connection.

Important limitations:

- The first visit and first cache population require internet access (or a local development server).
- Service workers require HTTPS, except on `localhost`.
- Clearing browser/site storage removes the offline cache and locally saved history.
- Offline support is for the calculator interface and bundled assets; optional server features are not part of offline calculations.

## Deployment

The project is configured for a Vercel-compatible Nitro deployment. Connect the repository to Vercel and use the standard npm install/build settings. No Grok API key or database is required for the calculator itself.

## Project layout

```text
src/
  components/zhina/   User interface panels
  lib/math/           Local mathematics engine and regression checks
  lib/zhina/          Local application state and history
  routes/             Application routes
public/
  manifest.webmanifest
  sw.js                Offline service worker
```

## Security and privacy notes

- Do not commit `.env` files, API keys, tokens, or private deployment configuration.
- Calculation history and angle preference are stored in the browser's local storage on the device.
- This repository does not provide cloud synchronization for that local history.

## License

No license has been selected yet. Until a license is added, normal copyright restrictions apply to reuse and redistribution.
