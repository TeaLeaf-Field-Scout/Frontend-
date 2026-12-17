# Compatibility fixes

## Original transfer

- Replaced missing shared fixture imports with a feature-owned projection of the frozen seed. It retains synthetic IDs and reporting fields for estate and division membership, reviews, corrections, referral links and diagnosis dates. Each demo instance owns its store.
- Replaced missing Identity hooks and flags with an explicit fixture snapshot service and a backend-verified local session adapter. The reporting guard verifies the session before mounting the protected layout.
- Mounted lazy Analytics routes under the team shell. Report views handle queries, filters, loading and empty states, and export dialogs.
- Reused the unfiltered Filters report result for inline filter options. Refresh requests the current report and dataset freshness.
- Updated lint and test configuration to account for recovery files and support the installed Edge channel. The team's relative asset base and production hash routing were retained.

## Final migrated implementation

- React and TypeScript use Vite and React Router. Analytics separates domain models and selectors, application use cases and ports, infrastructure adapters, and presentation and route composition.
- Analytics loads scoped Tailwind theme and utilities without Preflight. Seven shadcn/ui patterns cover Alert, Badge, Button, Card, Input, Skeleton and Table. Poppins provides Analytics headings and Inter provides body text.
- Recharts renders charts. TanStack React Query manages report requests and session-scoped caching. React Hook Form and Zod support filter forms and validation, and Zod also validates API inputs where used by the adapters.
- Vitest covers component and application behavior. Playwright covers browser behavior with the installed Microsoft Edge channel. The server-generated PDF and XLSX workflow remains in place.
