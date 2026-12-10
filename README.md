# TeaLeaf Field Scout

Shared React and TypeScript foundation for the TeaLeaf Field Scout web frontend. It includes the branded application shell, design system, shared UI, hooks, utilities, and HTTP client.

## Local development

Use Node.js 24.15 or later within the Node 24 release line, or Node.js 26.

```sh
npm ci
npm run dev
```

Open http://localhost:5173/login. The root URL opens Login, and the shared foundation remains available at `/home`. Sign-in validates the form locally and reports that the service is unavailable until there is an approved Identity API contract. Production builds use hash routing and relative assets for static hosting under a project path.

## Checks

```sh
npm run typecheck
npm run lint
npm run build
npm test
npx playwright install chromium
npm run test:e2e
```

## Feature integration

- Keep features in `src/features/<name>` with domain, application, infrastructure, and presentation layers. Expose public entry points for services, HTTP adapters, and lazy route pages.
- Wire adapters, feature providers, and route guards in `src/app`. Protected routes should mount the layout inside the feature's authentication and authorization guards. Navigation only controls presentation.
- Register nested route objects in `src/app/routing/routes.tsx` and use typed route handles for breadcrumbs. Pass registered navigation links, account details, and actions to the shell from feature composition.
- Configure the shared HTTP client in feature composition when an approved API contract is available. Keep credentials and other secrets out of client-side environment values.
