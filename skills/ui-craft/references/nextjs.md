# Next.js: Pages Router and App Router

## Detection
- `pages/` (or `src/pages/`) → Pages Router; `app/` (or `src/app/`) → App Router. Both can exist in one project; follow the rules of whichever router the route you're changing lives in.
- Read the version from `package.json`. 15+: the `params` and `searchParams` passed to pages/layouts are Promises (`await` on the server, `use()` on the client).

## Server / client boundary (App Router)
- Components are server components by default. Put `"use client"` on the interactive leaf (filter bar, button, form), not on the page or layout.
- Only serializable props cross from server to client (no functions; watch out for `Date`, `Map`). Don't ship large data; trim it to what the client needs.
- Providers (theme, context) are gathered in a single `"use client"` file and wrapped in the root layout.
- Anything using runtime CSS-in-JS (Emotion, styled-components) is a client component; see the stack adapter for the registry setup.

## View state in the URL
Filters, search, tabs, sort, page and the selected record live in the URL: a reload, the back button and a shared link all open the same view.

| | Pages Router | App Router |
|---|---|---|
| Read | `useRouter()` (`next/router`) → `router.query`. Empty on the first render of a static page; wait for `router.isReady` | `useSearchParams()` (`next/navigation`) on the client; the page's `searchParams` prop on the server |
| Write | `router.replace({ pathname: router.pathname, query }, undefined, { shallow: true, scroll: false })` | `` router.replace(`${pathname}?${params}`, { scroll: false }) ``; for client-only state, `window.history.replaceState` (synced with `useSearchParams` since 14.1) |
| Watch out | `query` also contains dynamic route params; keep them when writing | wrap the component that uses `useSearchParams` in `<Suspense>`, or the static build fails |

Shared rules:
- Filter changes use `replace` (doesn't pollute history); meaningful navigation (going to a detail page) uses `push` or `Link`.
- Write text search to the URL with a 300ms debounce; the field's own value updates immediately.
- Validate values coming from the URL: an allow-list, a length limit (e.g. 60), a numeric range; fall back to the default when invalid.
- Don't write default values to the URL (no param means default); use short, readable keys and values.
- Reset dependent state (selection, page number) when a filter changes.
- If the project already has a library like `nuqs`, use it; adding a new dependency is the user's call.

## Loading, error, not found
| | Pages Router | App Router |
|---|---|---|
| Loading | component state (`status: 'loading'`) + a skeleton that mimics the layout; `router.events` for route transitions | `loading.tsx` (a Suspense boundary for the segment) or `<Suspense fallback={…}>` around the slow part |
| Error | component state + "Try again"; `pages/500`, `pages/404` | `error.tsx` (`"use client"`, `reset()` → "Try again"), `global-error.tsx` |
| Not found | `getServerSideProps` / `getStaticProps` → `{ notFound: true }` | `notFound()` + `not-found.tsx` |

- `loading.tsx` and `fallback` are that page's skeleton, not a generic spinner.

## Images and fonts
- `next/image`: `width` + `height`, or `fill` + `sizes` (without `sizes`, a `fill` image is downloaded at viewport width). Prioritize the largest image in the initial viewport (`priority` or your version's equivalent); reserve its space with `aspect-ratio` (0 shift).
- The `images` setting in `next.config` (remotePatterns, loader, `unoptimized`) is a global setting; ask.
- `next/font`: in `_app` on Pages, in the root layout on App; bind it to a token with `variable: '--font-sans'`.

## Hydration
- Don't read `window`, `localStorage`, `innerWidth`, `Date.now()` or `Math.random()` during the first render; the server and client will draw differently. Split mobile/desktop with CSS breakpoints or a server-provided value (User-Agent).
- If you need a browser-only value, read it after mount and show a skeleton until then. Use `suppressHydrationWarning` only when unavoidable (e.g. a clock).

## Navigation and focus
- Internal links use `next/link`; filter links use `scroll={false}`.
- Both routers announce route changes to screen readers. On in-page view changes, don't lose focus: move it to the new heading or the top of the list.

## Performance
- Heavy client pieces (cropper, editor, chart) use `next/dynamic`; in the App Router, `ssr: false` can only be used inside a client component.
- Start the import early on user intent (hover, focus, drag start).
- This skill covers UI quality. For React/Next.js runtime performance (request waterfalls, re-renders, server caching, bundle size), follow the `vercel-react-best-practices` skill when it is installed.
