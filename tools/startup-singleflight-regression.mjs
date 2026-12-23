// Cold-start init coalescing: a load/self-heal race must not refetch the
// manifest and every built-in pass before the first frame is ready. Normal
// success, a transient fetch failure, iframe reloads and overlapping preset
// switches must all still converge on the right project.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { startHarness } from './browser-harness.mjs'

const h = await startHarness()
let browser
const errors = []
const timeout = (promise, ms, label) => new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error(`timed out waiting for ${label}`)), ms)
  promise.then(value => { clearTimeout(timer); resolve(value) }, error => { clearTimeout(timer); reject(error) })
})
const putState = async activeId => {
  const response = await fetch(`${h.url}/shader-skin/state`, {
    method: 'PUT', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ version: 3, activeId, settings: {}, overrides: {}, entries: [] }),
  })
  assert.equal(response.status, 200, 'temporary harness state setup must succeed')
}
const waitReady = async (page, presetName) => {
  await page.waitForFunction(name => {
    const player = document.getElementById('shadertoy-skin-bg')?.contentWindow?.__player
    return player?.ready === true && (!name || player.preset === name)
  }, presetName, { timeout: 45000 })
}
const trackRequests = page => {
  const seen = []
  page.on('request', request => {
    const pathname = new URL(request.url()).pathname
    if (pathname.startsWith('/shader-skin/')) seen.push(`${request.method()} ${pathname.slice('/shader-skin/'.length)}`)
  })
  return {
    seen,
    count: entry => seen.filter(item => item === entry).length,
    reset: () => { seen.length = 0 },
  }
}
const openPage = async () => {
  const page = await browser.newPage({ viewport: { width: 900, height: 600 }, deviceScaleFactor: 1 })
  page.on('pageerror', error => errors.push(error.message))
  const requests = trackRequests(page)
  return { page, requests }
}

try {
  browser = await chromium.launch({
    channel: process.env.PLAYWRIGHT_CHANNEL || (process.env.CI ? 'chrome' : 'msedge'), headless: true,
    args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--autoplay-policy=no-user-gesture-required'],
  })

  // 1. Cold boot + reload: the client fetches one built-in source, while the
  // panel's own manifest read is still expected (one each for client and UI).
  {
    const { page, requests } = await openPage()
    await page.goto(h.url)
    await waitReady(page, null)
    assert.equal(requests.count('GET presets/index.json'), 2, 'client + panel read the manifest once each')
    assert.equal(requests.count('GET presets/aurora.glsl'), 1, 'cold boot must not refetch the same GLSL')
    console.log('ok    aurora cold boot: 1 shader fetch, 2 manifests (client + panel)')

    requests.reset()
    const navigated = page.waitForEvent('framenavigated', frame => frame.url().includes('player.html'), { timeout: 10000 })
    await page.evaluate(() => { const frame = document.getElementById('shadertoy-skin-bg'); frame.src = '/shader-skin/player.html?reload=1' })
    await navigated
    await waitReady(page, null)
    assert.equal(requests.count('GET presets/index.json'), 1, 'reload re-initializes from fresh metadata')
    assert.equal(requests.count('GET presets/aurora.glsl'), 1, 'reload re-fetches source instead of pinning a dev cache')
    console.log('ok    iframe reload re-initializes once and re-reads the source (no long-lived cache)')

    // 2. Normal preset switch uses one new fetch and still saves/reloads state.
    const panel = page.frames().find(frame => frame.url().includes('panel.html'))
    await panel.waitForSelector('#preset-dd .dd-trigger')
    requests.reset()
    await panel.locator('#preset-dd .dd-trigger').click()
    await panel.locator('#preset-dd .dd-item').filter({ hasText: '流体色带' }).click()
    await waitReady(page, '流体色带')
    assert.equal(requests.count('PUT state'), 1, 'preset switch still persists the selected id')
    assert.equal(requests.count('GET state'), 1, 'client still reloads persisted state before init')
    assert.equal(requests.count('GET presets/index.json'), 1)
    assert.equal(requests.count('GET presets/flow.glsl'), 1)
    assert.equal(requests.count('GET presets/aurora.glsl'), 0)
    console.log('ok    preset switch: one manifest + one flow shader, state save/reload preserved')

    // 3. Overlap two preset switches. Hold the first shader fetch open until the
    // second project is ready, then release it: the stale init must not win.
    let releaseSeascape
    let seascapeSeen
    const releaseGate = new Promise(resolve => { releaseSeascape = resolve })
    const firstFetch = new Promise(resolve => { seascapeSeen = resolve })
    await page.route('**/shader-skin/presets/seascape.glsl', async route => {
      seascapeSeen()
      await releaseGate
      await route.continue()
    })
    requests.reset()
    await panel.locator('#preset-dd .dd-trigger').click()
    await panel.locator('#preset-dd .dd-item').filter({ hasText: '海面' }).click()
    await timeout(firstFetch, 10000, 'the held seascape shader request')
    await panel.waitForFunction(() => document.querySelector('#preset-dd .dd-trigger').textContent.includes('海面'))
    await panel.locator('#preset-dd .dd-trigger').click()
    await panel.locator('#preset-dd .dd-item').filter({ hasText: '极光' }).click()
    await waitReady(page, '极光')
    releaseSeascape()
    await page.waitForTimeout(700)
    assert.equal((await page.evaluate(() => document.getElementById('shadertoy-skin-bg').contentWindow.__player.preset)), '极光', 'the late stale shader fetch must not override the newer cut')
    assert.equal(requests.count('GET presets/seascape.glsl'), 1)
    assert.equal(requests.count('GET presets/aurora.glsl'), 1)
    await page.unroute('**/shader-skin/presets/seascape.glsl')
    console.log('ok    overlapping preset switches: late first shader is ignored, newer cut stays ready')
    await page.close()
  }

  // 4. Heavy built-in: four copies of every include were previously fetched
  // before the first frame. One cold attempt may fetch each exactly once.
  {
    await putState('take-on-me')
    const { page, requests } = await openPage()
    await page.goto(h.url)
    await waitReady(page, 'Take On Me')
    assert.equal(requests.count('GET presets/index.json'), 2)
    for (const file of ['a.glsl', 'common.glsl', 'image.glsl', 'sound.glsl']) {
      assert.equal(requests.count(`GET presets/take-on-me/${file}`), 1, `cold take-on-me fetches ${file} once`)
    }
    console.log('ok    take-on-me cold boot: one manifest per consumer and one fetch of each shader part')
    await page.close()
  }

  // 5. A failed read is never cached: retry refetches and the player recovers.
  {
    await putState('aurora')
    const { page, requests } = await openPage()
    let failed = 0
    await page.route('**/shader-skin/presets/aurora.glsl', async route => {
      if (failed++ === 0) await route.fulfill({ status: 503, contentType: 'text/plain', body: 'transient failure' })
      else await route.continue()
    })
    await page.goto(h.url)
    await waitReady(page, null)
    assert.equal(requests.count('GET presets/aurora.glsl'), 2, 'one failed fetch followed by one successful retry')
    await page.waitForTimeout(400)
    assert.equal(requests.count('GET presets/aurora.glsl'), 2, 'successful retry does not keep refetching')
    await page.unroute('**/shader-skin/presets/aurora.glsl')
    console.log('ok    transient shader fetch failure retries once, then settles cleanly')
    await page.close()
  }

  assert.deepEqual(errors, [])
  console.log('ok    startup single-flight: success, reload, switch, race and failure retry')
} finally {
  await browser?.close()
  await h.close()
}