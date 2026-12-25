import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
const sw = await readFile(new URL('../.output/public/sw.js', import.meta.url), 'utf8')
assert.match(sw, /precacheAndRoute/, 'Expected a generated Workbox precache')
assert.doesNotMatch(sw, /school_logo\//, 'School logos must be loaded on demand, not precached')
assert.doesNotMatch(sw, /school-planning-illustration-transparent\.png/, 'The large hero illustration must not be precached')
console.log('PWA precache excludes the large school image catalogue.')
