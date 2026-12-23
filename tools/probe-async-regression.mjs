// Real Chromium regression for the async auto-loop probe in the render worker.
// Uses a programmatic WebGL2 spy (no production test hooks) to prove the probe
// never performs a synchronous CPU readPixels, respects GL fence statuses, and
// discards stale pending samples on reset paths. Also runs inside test:core.
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'
import { startHarness } from './browser-harness.mjs'

export async function runProbeAsyncRegression({ browser, h, errors }) {
  const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))
  const openProbe = async (opts = {}) => {
    const page = await browser.newPage({ viewport: { width: 320, height: 240 } })
    page.on('pageerror', error => errors.push(String(error)))
    const workerPromise = page.waitForEvent('worker')
    await page.goto(`${h.url}/shader-skin/player.html?preset=aurora&fps=60`)
    const worker = await workerPromise
    await worker.evaluate(opts => {
      const proto = WebGL2RenderingContext.prototype
      const spy = self.__spy = { pboReads: 0, syncReads: 0, otherReads: 0, fences: 0, waits: 0, gets: 0, flushes: 0, deletes: 0, forced: 0, statuses: [], forceTimeouts: opts.forceTimeouts || 0, failFence: !!opts.failFence, injectReadErr: !!opts.injectReadErr, injectGetErr: !!opts.injectGetErr }
      let pack = null
      const origBind = proto.bindBuffer
      proto.bindBuffer = function (target, buffer) { if (target === 0x88EB) pack = buffer; return origBind.call(this, target, buffer) }
      const origRead = proto.readPixels
      proto.readPixels = function (...args) {
        const pixels = args[6]
        if (typeof pixels === 'number' && pack) {
          spy.pboReads++
          const result = origRead.apply(this, args)
          if (spy.injectReadErr) { spy.injectReadErr = false; origBind.call(this, 0xFFFF, null) }
          return result
        }
        if (args[2] === 16 && args[3] === 16) spy.syncReads++; else spy.otherReads++
        return origRead.apply(this, args)
      }
      const origFence = proto.fenceSync
      proto.fenceSync = function (...args) { spy.fences++; if (spy.failFence) return null; return origFence.apply(this, args) }
      const origWait = proto.clientWaitSync
      proto.clientWaitSync = function (...args) {
        spy.waits++
        if (spy.forceTimeouts > 0) { spy.forceTimeouts--; spy.forced++; spy.statuses.push(37147); return 37147 }
        const result = origWait.apply(this, args)
        spy.statuses.push(result)
        return result
      }
      const origGet = proto.getBufferSubData
      proto.getBufferSubData = function (...args) {
        spy.gets++
        const result = origGet.apply(this, args)
        if (spy.injectGetErr) { spy.injectGetErr = false; origBind.call(this, 0xFFFF, null) }
        return result
      }
      const origFlush = proto.flush
      proto.flush = function (...args) { spy.flushes++; return origFlush.apply(this, args) }
      const origDelete = proto.deleteSync
      proto.deleteSync = function (...args) { spy.deletes++; return origDelete.apply(this, args) }
    }, opts)
    await page.waitForFunction(() => window.__player?.ready, null, { timeout: 30000 })
    return { page, worker }
  }
  const snap = worker => worker.evaluate(() => JSON.parse(JSON.stringify(self.__spy)))
  const control = (worker, patch) => worker.evaluate(patch => Object.assign(self.__spy, patch), patch)
  const waitFor = async (worker, predicate, label, timeout = 10000) => {
    const start = Date.now()
    while (Date.now() - start < timeout) {
      const s = await snap(worker)
      if (predicate(s)) return s
      await sleep(25)
    }
    throw new Error('timeout waiting for ' + label + ': ' + JSON.stringify(await snap(worker)))
  }
  // 1) Real async path. Synthetic TIMEOUT_EXPIRED must keep waiting; ALREADY_SIGNALED /
  // CONDITION_SATISFIED collects via PBO; no sync 16x16 CPU readPixels may occur.
  {
    const { page, worker } = await openProbe({ forceTimeouts: 2 })
    const s = await waitFor(worker, s => s.gets >= 2 && s.forced >= 2, 'two PBO collections')
    assert.equal(s.syncReads, 0, 'auto-loop probe must not call synchronous CPU readPixels')
    assert.ok(s.pboReads >= 2 && s.fences >= s.gets && s.gets >= 2, JSON.stringify(s))
    assert.equal(s.forced, 2, 'TIMEOUT_EXPIRED must be polled again, not read')
    assert.ok(s.statuses.every(v => [37146, 37147, 37148].includes(v)), JSON.stringify(s.statuses))
    let playback = await page.evaluate(() => window.__player.playback)
    assert.equal(playback.repeats, 0, 'continuous animation must not replay')
    assert.equal(playback.duration, 0)
    console.log('ok    async PBO probe waits on TIMEOUT_EXPIRED and collects without synchronous readPixels')
    const pending = async label => {
      const before = await snap(worker)
      await control(worker, { forceTimeouts: 1000 })
      const s = await waitFor(worker, s => s.forced >= before.forced + 1 && s.fences >= before.fences + 1, label + ' pending')
      assert.equal(s.gets, before.gets, label + ': pending PBO must not be collected')
      return before
    }
    // An in-flight result must be dropped (not applied to the next baseline) on resize,
    // mouse-down and preset switch. The next probe must start clean and stay async.
    let before = await pending('resize')
    await page.setViewportSize({ width: 360, height: 260 })
    await waitFor(worker, s => s.deletes >= before.deletes + 1, 'resize discards fence')
    assert.equal((await snap(worker)).gets, before.gets, 'resize must not consume discarded sample')
    await control(worker, { forceTimeouts: 0 })
    await waitFor(worker, s => s.gets >= before.gets + 1, 'new probe after resize')
    before = await pending('mouse')
    await page.evaluate(() => window.postMessage({ type: 'mouse', mouse: [40, 40, 1, 1] }, location.origin))
    await waitFor(worker, s => s.deletes >= before.deletes + 1, 'mouse down discards fence')
    assert.equal((await snap(worker)).gets, before.gets, 'mouse must not consume discarded sample')
    await page.evaluate(() => window.postMessage({ type: 'mouse', mouse: [40, 40, -1, -1] }, location.origin))
    await control(worker, { forceTimeouts: 0 })
    await waitFor(worker, s => s.gets >= before.gets + 1, 'new probe after mouse')
    before = await pending('switch')
    await page.evaluate(() => window.postMessage({ type: 'init', preset: { name: 'switched', code: { image: 'void mainImage(out vec4 c,in vec2 p){c=vec4(.5+.5*sin(iTime*3.0));}' } }, params: { loop: true, loopMode: 'auto', speed: 1, fps: 60 } }, location.origin))
    await page.waitForFunction(() => window.__player?.preset === 'switched')
    await waitFor(worker, s => s.deletes >= before.deletes + 1, 'preset switch discards fence')
    assert.equal((await snap(worker)).gets, before.gets, 'preset switch must not consume discarded sample')
    await control(worker, { forceTimeouts: 0 })
    await waitFor(worker, s => s.gets >= before.gets + 1, 'new probe after switch')
    playback = await page.evaluate(() => window.__player.playback)
    assert.equal(playback.repeats, 0)
    assert.equal(playback.duration, 0)
    assert.equal((await snap(worker)).syncReads, 0)
    console.log('ok    pending probes are discarded on resize, mouse-down and preset switch; new probes stay async')
    await page.close()
  }
  // 2) A GL error flag after getBufferSubData must disable async and take a fresh
  // synchronous sample instead of treating stale PBO bytes as stable output.
  {
    const { page, worker } = await openProbe({ injectGetErr: true })
    const s = await waitFor(worker, s => s.gets >= 1 && s.syncReads >= 1, 'getBufferSubData error fallback')
    assert.ok(s.pboReads >= 1 && s.fences >= 1, JSON.stringify(s))
    await waitFor(worker, s => s.syncReads >= 2, 'sync fallback continues')
    const playback = await page.evaluate(() => window.__player.playback)
    assert.equal(playback.repeats, 0)
    assert.equal(playback.duration, 0)
    console.log('ok    getBufferSubData GL error falls back to a fresh synchronous sample without false stability')
    await page.close()
  }
  // 3) A GL error flag during the PBO issue sequence (allocation/readPixels/flush)
  // must clean up the fence and fall back instead of waiting on an empty buffer.
  {
    const { page, worker } = await openProbe({ injectReadErr: true })
    const s = await waitFor(worker, s => s.syncReads >= 1, 'readPixels error fallback')
    assert.ok(s.pboReads >= 1 && s.fences >= 1 && s.deletes >= 1 && s.gets === 0, JSON.stringify(s))
    await waitFor(worker, s => s.syncReads >= 2, 'sync fallback continues after readPixels error')
    const playback = await page.evaluate(() => window.__player.playback)
    assert.equal(playback.repeats, 0)
    assert.equal(playback.duration, 0)
    console.log('ok    PBO issue GL error is cleaned up (no readback) and falls back to synchronous probe')
    await page.close()
  }
  // 4) fenceSync returning null (failure) falls back safely to the classic readback.
  {
    const { page, worker } = await openProbe({ failFence: true })
    const s = await waitFor(worker, s => s.syncReads >= 2, 'fence failure fallback')
    assert.equal(s.fences, 1, 'only the failed attempt fences; fallback stays synchronous')
    assert.equal(s.gets, 0, JSON.stringify(s))
    const playback = await page.evaluate(() => window.__player.playback)
    assert.equal(playback.repeats, 0)
    assert.equal(playback.duration, 0)
    console.log('ok    fenceSync failure falls back to synchronous probe without reading an unsignaled PBO')
    await page.close()
  }
  assert.deepEqual(errors, [])
}

if (process.argv[1] && resolve(process.argv[1]).toLowerCase() === fileURLToPath(import.meta.url).toLowerCase()) {
  const h = await startHarness()
  let browser
  try {
    browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL || (process.env.CI ? 'chrome' : 'msedge'), headless: true, args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--autoplay-policy=no-user-gesture-required'] })
    await runProbeAsyncRegression({ browser, h, errors: [] })
    console.log('probe async regression ok')
  } finally { await browser?.close(); await h.close() }
}