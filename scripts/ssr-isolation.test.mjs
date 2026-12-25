import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createSSRApp } from 'vue'
import { initializeApp, deleteApp } from 'firebase/app'
import { VueFire, useSSRInitialState } from 'vuefire'

test('VueFire SSR payload belongs to the request, not the shared Firebase app', async () => {
  // No connection to Firebase: these synthetic values model already-fetched data.
  const firebaseApp = initializeApp({ projectId: 'demo-sgp1' }, 'ssr-isolation-test')
  try {
    const firstApp = createSSRApp({})
    firstApp.use(VueFire, { firebaseApp })
    const firstPayload = useSSRInitialState(undefined, firebaseApp, firstApp)
    const firstKey = 'https://demo-sgp1-default-rtdb.firebaseio.com/application_odds/first'
    firstPayload.r[firstKey] = { fixture: 'first' }

    const secondApp = createSSRApp({})
    secondApp.use(VueFire, { firebaseApp })
    const secondPayload = useSSRInitialState(undefined, firebaseApp, secondApp)
    assert.notStrictEqual(firstPayload, secondPayload)
    assert.deepEqual(Object.keys(secondPayload.r), [], 'A fresh request must not inherit another request’s data')

    const secondKey = 'https://demo-sgp1-default-rtdb.firebaseio.com/application_odds/second'
    secondPayload.r[secondKey] = { fixture: 'second' }
    assert.deepEqual(Object.keys(firstPayload.r), [firstKey])
    assert.deepEqual(Object.keys(secondPayload.r), [secondKey])
    assert.strictEqual(useSSRInitialState(undefined, firebaseApp, firstApp), firstPayload)
  } finally {
    await deleteApp(firebaseApp)
  }
})
