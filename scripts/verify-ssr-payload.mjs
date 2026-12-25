import assert from 'node:assert/strict'
import { Buffer } from 'node:buffer'

const baseUrl = process.env.SGP1_BASE_URL || 'http://127.0.0.1:3000'
const schoolIds = (process.env.SGP1_TEST_SCHOOLS || 'admiralty,ai_tong').split(',')
assert.equal(schoolIds.length, 2, 'Provide exactly two comma-separated school ids')
const [first, second] = schoolIds

function databasePaths(payload) {
  const paths = new Set()
  const visit = (value) => {
    if (Array.isArray(value)) {
      value.forEach(visit)
    } else if (value && typeof value === 'object') {
      for (const [key, entry] of Object.entries(value)) {
        // VueFire SSR keys are Firebase reference URLs in Nuxt's devalue JSON.
        if (/^https?:\/\//.test(key)) {
          const path = decodeURIComponent(new URL(key).pathname).replace(/^\/+|\/+$/g, '')
          if (/^(school_profile|application_odds|school_review|announcements)(\/|$)/.test(path)) {
            paths.add(path)
          }
        }
        visit(entry)
      }
    }
  }
  visit(payload)
  return paths
}

async function verify(path, required) {
  const response = await fetch(new URL(path, baseUrl), {
    signal: AbortSignal.timeout(30_000),
    redirect: 'error',
  })
  assert.equal(response.status, 200, `${path}: expected HTTP 200`)
  const cache = response.headers.get('cache-control') || ''
  assert.match(cache, /(?:^|,\s*)public(?:,|$)/i, `${path}: public cache control missing`)
  assert.match(cache, /(?:^|,\s*)s-maxage=\d+/i, `${path}: CDN TTL missing`)
  assert.doesNotMatch(cache, /\b(private|no-store)\b/i)
  assert.equal(response.headers.get('set-cookie'), null, `${path}: shared-cache response must not set cookies`)

  const html = await response.text()
  const raw = html.match(/<script\b(?=[^>]*\bid=["']__NUXT_DATA__["'])[^>]*>([\s\S]*?)<\/script>/i)?.[1]
  assert.ok(raw, `${path}: SSR hydration payload missing`)
  const paths = databasePaths(JSON.parse(raw))
  const allowed = new Set(['announcements', ...required])
  for (const ref of required) {
    assert.ok(paths.has(ref), `${path}: missing expected data binding ${ref}`)
  }
  for (const ref of paths) {
    assert.ok(allowed.has(ref), `${path}: unexpected database binding ${ref} (possible cross-request state leak)`)
  }
  console.log(`${path}: HTML ${Buffer.byteLength(html)} B, payload ${Buffer.byteLength(raw)} B, ${paths.size} allowed data bindings`)
}

const detailRefs = id => [`school_profile/${id}`, `application_odds/${id}`]
// Use a single warm production-mode server process. Returning to the home page
// after two distinct detail requests catches an accumulating SSR payload.
await verify('/', ['school_profile'])
await verify(`/schools/${first}`, detailRefs(first))
await verify(`/schools/${second}`, detailRefs(second))
await verify('/', ['school_profile'])
await verify(`/schools/${first}`, detailRefs(first))
console.log('SSR payload isolation and public cache-header checks passed.')
