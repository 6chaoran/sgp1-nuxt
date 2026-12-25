# SSR isolation and App Hosting bandwidth

## Observed problem

A small read-only production HTTP sample showed:

- `/`: 3,539,192 bytes of HTML; 2,731,954 bytes in the Nuxt hydration JSON.
- `/schools/admiralty`: 2,822,447 bytes of HTML; 2,760,696 bytes in the hydration JSON.
- The home response retained 305 database bindings, including individual
  ballot histories and reviews for 101 schools. The next detail response
  retained all 305 bindings and added exactly three for the requested school.
- Both HTML responses returned `cdn-cache-status: miss` without a cache-control
  header. A sampled fingerprinted Nuxt JS resource was already a CDN hit.

The cross-route accumulation is consistent with the older VueFire SSR state
being attached to a shared Firebase app, rather than the request's Vue app.
This evidence explains bandwidth amplification, but does not prove that bot
traffic or deployments caused the December increase.

## Changes

- Pin compatible Nuxt VueFire 1.3.0 and VueFire 3.4.0. The new module passes
  the request's Vue app explicitly to the SSR initial-state API.
- Only subscribe to reviews in the browser when the reviews dialog is opened;
  keep the school profile and history server-rendered for SEO.
- Cache public HTML for five minutes at the CDN, one minute in browsers.
  Do not apply this policy to API or future private/personalized routes.
  If authentication or server-side location/identity enters these pages,
  revisit the cache policy first.
- Exclude school logos and the large hero illustration from the PWA app-shell
  precache; serve logos on demand with a finite static cache TTL.
- Add a deterministic, offline VueFire isolation test to PR CI.
- Provide an HTTP regression check for a warm production-mode Nuxt process.

## Verification before merging/deploying

Use Node.js 22, as configured in CI. Run:

```sh
npm ci
npm run test:ssr-isolation
npm run typecheck
NITRO_PRESET=firebase-app-hosting npm run build
npm run verify:pwa-precache
```

Start an actual production-mode server on port 3000 using the built output
or Firebase App Hosting emulator; leave it running for the whole sequence.
Then, in a second terminal:

```sh
SGP1_BASE_URL=http://127.0.0.1:3000 npm run verify:ssr-payload
```

Use a Firebase emulator with representative seeded records when possible.
The HTTP check defaults to two actual public school IDs; to test a fixture
database, provide `SGP1_TEST_SCHOOLS=first,second` matching those records.
The test visits home, both detail pages, and home again, checks that only
route-appropriate database bindings appear in the serialized Nuxt payload,
and checks the CDN cache-control header and absence of Set-Cookie. It logs
only response byte sizes and binding counts, not database contents. Also
run the existing school-history and accessibility checks, including opening
a review dialog, to confirm that client-side data fetching still works.

After a reviewed deployment, from the same client/region, request the same
public URL twice via GET and inspect `cache-control` and `cdn-cache-status`.
Edge caching may require a warm request and is not guaranteed on a local
server. Compare the Firebase App Hosting Usage tab's cached/uncached CDN
bytes over several days, alongside request count. Measure bytes per request,
not just cache hits: cached outgoing bandwidth is still billable after the
free allowance. Avoid load testing the production website.

See [VueFire upgrade guide](https://v3.vuefire.vuejs.org/nuxt/upgrading.html)
and [Firebase App Hosting cache guidance](https://firebase.google.com/docs/app-hosting/optimize-cache).
