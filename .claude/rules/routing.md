---
paths:
  - "src/app/**"
  - "src/constants/routes.js"
  - "src/features/**/*.jsx"
---

# Routing

The page map (every planned route, its access level and issue) is in [docs/ROUTES.md](../../docs/ROUTES.md). Update it in the same PR when a route is added, renamed or removed.

## Router

- **Hash router** (`createHashRouter`). GitHub Pages has no fallback for client-side paths, so deep links only work after `#`: `https://<owner>.github.io/fueleuf/#/cars/123`. Do not switch to a browser router or the 404.html redirect trick; it breaks deep links in an installed iOS app.
- One route table: `src/app/routes.jsx`. The app wraps it in a hash router (`src/app/router.js`), and tests wrap the same table in a memory router.
- Every page is lazy-loaded (`lazyPage(() => import(...))`), so each page is its own chunk.

## URLs

- Resource style, lowercase, kebab-case, plural nouns: `/cars`, `/cars/new`, `/cars/:carId`, `/cars/:carId/edit`.
- Create = `/new`, edit = `/:id/edit`. No verbs other than these, and no `/my` prefix: everything a user sees already belongs to their own family.
- Params are named `<entity>Id` (`carId`, `expenseId`) and hold UUIDs.
- Filters, sorting and preselection go in the query string (`/expenses?car=<id>&from=2026-01-01`), so Back and reload keep them. Read and write them with `useSearchParams`.
- Paths are constants in `src/constants/routes.js`. Never type a path in a component: use `ROUTES.X`, and `generatePath(ROUTES.X, { carId })` for paths with params.

## Layouts and access

Nested layout routes do the access checks, so a page never checks access itself:

```
RootLayout (focus management, update prompt)
├── RequireSignedOut        /sign-in; signed in → back to `state.from`, or home
├── /install                public, signed in or not
└── RequireAuth             not signed in → /sign-in, with `state.from` = the original URL
    ├── /invite/:token      with or without a family (the page explains an existing family)
    ├── RequireNoFamily     /onboarding; arrived with a family → home
    └── RequireFamily       no family → /onboarding
        └── AppLayout       header + bottom tabs
            ├── member pages
            └── RequireAdmin    non-admin → "no access" page
                └── admin pages
```

Guards live in `src/app/guards/`, `AppLayout` in `src/components/layout/`. They show `LoadingScreen` while the session or family loads, and throw a failed load to the route's error page. The auth state comes from `useAuth()` (`lib/auth/`), the family from `useMembership()` (`lib/family/`, a cached query shared by every page).

Built so far: everything above. `RequireAdmin` shows `NoAccessPage` in place (no redirect). `RequireNoFamily` decides once, when the membership first loads: a family created on the onboarding page itself does not redirect, so the page can navigate on to the first-car step (`/cars/new`) and then the invite step.

## Every page

- Has one `<h1>`. After navigation, focus moves to it (`lib/routing/useRouteFocus.js`, used in `RootLayout`).
- Calls `usePageTitle(t('...'))` from `lib/routing/`, so the tab and screen readers announce "<page> · FueLeuf".
- Errors in a page or a failed chunk load show `RouteErrorPage` (route `errorElement`), never a blank screen.
- Unknown paths show `NotFoundPage` (catch-all `*`).
