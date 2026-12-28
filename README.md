# TeaLeaf Field Scout

Shared React and TypeScript foundation for the TeaLeaf Field Scout web frontend. It includes the branded application shell, design system, shared UI, hooks, utilities, and HTTP client.

## Local development

Use Node.js 24.15 or later within the Node 24 release line, or Node.js 26.

```sh
npm ci
npm run dev
```

Copy .env.example to .env.local for API development. Start Identity separately on port 3001 with WEB_APP_ORIGIN=http://localhost:5173 and open http://localhost:5173/login. Use VITE_DATA_SOURCE=api for live development. Use fixtures only in development with synthetic accounts. Production builds use hash routing and require a configured non-loopback service origin.

## Checks

```sh
npm run typecheck
npm run lint
npm run build
npm test
npx playwright install chromium
npm run test:e2e
```

## GitHub Pages

In the repository's **Settings → Pages**, set **Source** to **GitHub Actions**. The deployment workflow runs on `main`, validates the frontend, and publishes the `dist` directory to [TeaLeaf Field Scout](https://tealeaf-field-scout.github.io/Frontend-/).

The Pages build uses `/Frontend-/` for assets. Use hash URLs such as `/Frontend-/#/login` or `/Frontend-/#/forgot-password` for direct links and refreshes.

```sh
npm run build -- --mode github-pages
npm run preview -- --mode github-pages
```

Open `http://localhost:4173/Frontend-/` to preview the production artifact. Fixture authentication and the Review and Analytics previews run in Vite development mode. The Pages workflow builds in API mode. Live sign-in requires a reachable Identity service.

## Feature integration

- Keep features in `src/features/<name>` with domain, application, infrastructure, and presentation layers. Expose public entry points for services, HTTP adapters, and lazy route pages.
- Wire adapters, feature providers, and route guards in `src/app`. Protected routes should mount the layout inside the feature's authentication and authorization guards. Navigation only controls presentation.
- Register nested route objects in `src/app/routing/routes.tsx` and use typed route handles for breadcrumbs. Pass registered navigation links, account details, and actions to the shell from feature composition.
- Configure the shared HTTP client in feature composition when an approved API contract is available. Keep credentials and other secrets out of client-side environment values.

## Microservice API configuration

The shared frontend maintainers own `src/shared/config/api.ts`, the Vite types and
`.env.example`. Each service team owns its endpoint paths, schemas, authorization
requirements and adapter tests. Deployment maintainers supply public origins at build time.

| Service | Local origin | Variable | Module integration |
| --- | --- | --- | --- |
| Identity | http://localhost:3001 | `VITE_IDENTITY_API_URL` | Administration resolves `apiOrigin('identity')` on request. Use the Identity v1 bearer contract and handle the Administrator challenge before opening protected pages. |
| Capture | http://localhost:3002 | `VITE_CAPTURE_API_URL` | Pass `apiOrigin('capture')` to the Capture adapter after confirming its upload and authorization contracts. |
| Review | http://localhost:3003 | `VITE_REVIEW_API_URL` | Use `apiOrigin('review')` in Review composition once read and action contracts are approved. Keep preview routes separate. |
| Cases | http://localhost:3004 | `VITE_CASES_API_URL` | Use `apiOrigin('cases')` in Cases composition with the approved case schemas and role checks. |
| Analytics | http://localhost:3005 | `VITE_ANALYTICS_API_URL` | Reserve `apiOrigin('analytics')` for approved direct requests. Existing local reporting and session calls use the proxy below. |

### Local setup

1. Run `npm ci` from the frontend root. In PowerShell run
   `if (!(Test-Path .env.local)) { Copy-Item .env.example .env.local }`.
   For an existing file, add the five entries manually and preserve unrelated settings.
2. Start each needed backend using its own repository instructions. Configure its
   database, migrations and credentials on the backend and confirm it listens on
   the assigned port. For Identity check `GET /api/v1/health` and
   `GET /api/v1/health/database` before testing sign-in.
3. Run `npm run dev` and open the printed origin, normally http://localhost:5173/login.
   Restart Vite after environment changes. Setting an origin alone enables no live adapter.
4. For direct browser requests, configure the backend CORS allowlist for the exact
   frontend origin, including scheme and port. Allow required methods, headers and
   OPTIONS preflights. Configure credentials only if required by the session contract.

For the existing opt-in Analytics development proxy use the following PowerShell
commands instead of the ordinary startup command, after verifying that the local
backend serves both Analytics and local session routes.

```powershell
$env:VITE_ANALYTICS_MODE = 'local'
$env:ANALYTICS_PROXY_TARGET = 'http://127.0.0.1:3005'
npm run dev
```

The proxy requires an explicit numeric loopback target and forwards
`/api/v1/analytics/` and `/api/v1/local-auth/` unchanged. It is disabled for builds
and preview. Clear those two process variables or start a new terminal to exit local mode.

### Client and version ownership

Import `apiOrigin` from `@/shared/config/api` in composition. Use the existing
`createHttpClient` with `baseUrl: () => apiOrigin('review')`, for example, and
supply the module's timeout and session token provider. Validate responses against
the approved schemas and test the adapter before switching from pending or fixture mode.
Use service origins without paths. Identity accepts a legacy trailing `/api/v1`
and removes it. The exported `identityPaths` owns the full paths for
`POST /api/v1/auth/login` and both health checks. Other teams must confirm their
own version prefixes.

Vite exposes public client settings in the bundle. Never put secrets in `VITE_*`.
Keep `.env.local` private. Override local values with deployed origins before building
and rebuild after changes. Missing or invalid origins and production loopback
targets raise a configuration error when requested.

## Identity verification

Use npm run test:e2e -- --workers=1 with Playwright Chromium installed. After npm run build, run node tests/e2e/check-review-preview-production.mjs. Live API browser tests intercept synthetic requests. Do not put a real password, invitation or bearer in test data.

Administrator sign-in requires a password and OTP. Initial setup also requires a separate operator authorization, authenticator confirmation and private recovery code acknowledgement. Administration requires identity.users.manage. Activation is separate from login. The session is held in memory and the API validates protected operations. Review queue and detail grants are independent. The Review and Analytics owner components cannot show live domain data until their respective adapters and caller authorization are available. Cases is awaiting integration. Field Workers use Mobile only.

See the companion identity-service repository, identity.openapi.json and docs/FRONTEND.md for wire fields, consent boundaries and response handling. Treat server-side roles, account status and exact organization pairs as authoritative. Cloud deployment is deferred.
