# Fullscreen digital clock

A Next.js digital clock that displays local time, works offline after the first
visit, and can be installed as a progressive web app. Click the clock to show
the controls. They let you change the font size, keep the screen awake, and
enter fullscreen.

## Development

Node.js 20.9 or newer is required.

```sh
npm install
npm start
```

Open [http://localhost:3000](http://localhost:3000). `npm run dev` also starts
the development server.

## Production and deployment

```sh
npm run build
npm run serve -- --listen 3001
```

The build produces a static site in `out/`, which can also be deployed to any
static web host. The service worker is enabled only in production. Offline
access requires a successful first visit; service workers and screen wake lock
require HTTPS or localhost, and wake lock and fullscreen depend on browser
support and permissions. Using a different port for the production preview
prevents its service worker from serving cached files during development.

When replacing an existing Angular deployment, remove its old `ngsw.json` and
ensure `/ngsw.json` returns HTTP 404 rather than a single-page-app fallback.
This lets the previous Angular service worker unregister; a refresh may be
needed before the Next.js version appears.

## Checks

```sh
npm run lint
npm run typecheck
npx playwright install chromium
npm test
```

The browser tests build and serve the production export before running.
