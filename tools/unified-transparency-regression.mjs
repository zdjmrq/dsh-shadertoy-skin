// Source-shaped DSH consumers catch missing tokens, local-variable shadowing,
// and duplicate fills which cannot be tested by reading body tokens alone.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'
import { startHarness } from './browser-harness.mjs'

const h = await startHarness()
const output = new URL('../.tmp-validation/verify/unified-transparency/', import.meta.url)
await mkdir(output, { recursive: true })
let browser
try {
  browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL || (process.env.CI ? 'chrome' : 'msedge'), headless: true, args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } })
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  await page.goto(h.url)
  await page.waitForSelector('iframe[title="ShaderToy 背景设置"]')
  const panel = page.frames().find(f => f.url().includes('panel.html'))
  await panel.waitForSelector('#preset-dd .dd-trigger')
  await panel.click('#preset-dd .dd-trigger')
  await panel.locator('#preset-dd .dd-item').filter({ hasText: '马里奥' }).click()
  await panel.waitForFunction(() => document.querySelector('#preset-dd .dd-trigger').textContent.includes('马里奥'))
  await panel.check('#muted')
  await page.evaluate(() => {
    const style = document.createElement('style')
    style.textContent = `
      body {--dsw-alias-bg-layer-1:#fff;--dsw-alias-bg-layer-2:#f8f8f8;--dsw-specific-menu:#fff;--dsw-specific-input-major:#fff;--dsw-alias-button-elevated-fill:#fff;--dsw-alias-markdown-code-block:#f7f7f8;--dsw-alias-markdown-code-block-banner:#fff;--dsw-alias-markdown-inline-code:#eee;--dsw-alias-card-fill:#fafafa;--dsw-alias-card-fill-hover:#f5f5f5;--dsw-alias-card-tile-fill:rgba(255,255,255,.5);--dsw-alias-bg-skeleton:rgba(0,0,0,.04);--dsw-alias-bg-document-preview:#ebeef2;--dsw-alias-settings-card-fill:var(--dsw-alias-bg-layer-2);--dsw-specific-sidebar-glass-fill:#fff;--dsw-specific-sidebar-glass-hover:#f1f1f1;--dsw-specific-sidebar-glass-collapsed-fill:#fff;--dsw-specific-sidebar-glass-collapsed-hover:#f1f1f1;--dsw-specific-sidebar-wash-top:rgba(122,155,240,.1);--dsw-specific-sidebar-wash-bottom:rgba(143,137,184,.09);--dsw-specific-sidebar-tint:rgba(122,155,240,.2)}
      body[data-ds-dark-theme] {--dsw-alias-bg-layer-1:#232324;--dsw-alias-bg-layer-2:#303032;--dsw-specific-menu:#2c2c2e;--dsw-specific-input-major:#1b1b1c;--dsw-alias-button-elevated-fill:#303032;--dsw-alias-markdown-code-block:#1b1b1c;--dsw-alias-markdown-code-block-banner:#232324;--dsw-alias-markdown-inline-code:#303032;--dsw-alias-card-fill:#181818;--dsw-alias-card-fill-hover:#202020;--dsw-alias-card-tile-fill:rgba(255,255,255,.05);--dsw-alias-bg-skeleton:rgba(255,255,255,.08);--dsw-alias-bg-document-preview:#181818;--dsw-specific-sidebar-glass-fill:#222;--dsw-specific-sidebar-glass-hover:#333;--dsw-specific-sidebar-glass-collapsed-fill:#222;--dsw-specific-sidebar-glass-collapsed-hover:#333;--dsw-specific-sidebar-wash-top:rgba(122,155,240,.1);--dsw-specific-sidebar-wash-bottom:rgba(143,137,184,.09);--dsw-specific-sidebar-tint:rgba(122,155,240,.2)}
      .surface-proof {position:fixed;inset:50px 50px 30px 230px;z-index:900;color:#111;font:16px/1.8 system-ui}
      body[data-ds-dark-theme] .surface-proof {color:#fafafa}
      .surface-proof h1 {font-size:24px;margin:0 0 24px}
      .surface-proof section {margin:16px 0;padding:20px;border:1px solid #8886;border-radius:12px}
      .native_newSession {border:1px solid #8886;border-radius:10px;padding:12px 70px;color:inherit;font:inherit;background:var(--dsw-alias-button-elevated-fill)}
      .native_newSession:hover {background:var(--dsw-alias-button-floating-hover)}
      .md-code-block {--dsl-code-block-background:var(--dsw-alias-markdown-code-block);--dsl-code-block-banner-background-color:var(--dsw-alias-markdown-code-block-banner);background:var(--dsl-code-block-background)}
      [data-code-block-banner] {padding:8px 14px;background:var(--dsl-code-block-banner-background-color)}
      [data-code-block-content] pre {margin:0;padding:14px;background:var(--dsl-code-block-background)!important}
      .native_card {--changes-fill:#fff;--changes-hover:#eee;background:var(--dsw-alias-bg-layer-1)}
      body[data-ds-dark-theme] .native_card {--changes-fill:#232324;--changes-hover:#303032}
      .native_card header {padding:12px;background:var(--changes-fill)}
      .native_root {--deliverable-fill:#fff;--deliverable-hover:#eee}
      .native_root .file {background:var(--deliverable-fill);padding:12px}
      .plan_card {--plan-card-fill:#fff;--plan-card-hover:#eee;background:var(--plan-card-fill)}
      .surface-proof input {width:95%;padding:16px;font:inherit;color:inherit;border:1px solid #8886;border-radius:10px;background:var(--dsw-specific-input-major)}
      .surface-proof code {background:var(--dsw-alias-markdown-inline-code);border-radius:6px;padding:3px 8px}
      .surface-proof [role=menu] {background:var(--dsw-specific-menu)}
      .surface-card {background:var(--dsw-alias-card-fill);padding:12px}
      .surface-card-hover {background:var(--dsw-alias-card-fill-hover);padding:12px}
      .surface-card-tile {width:40px;height:40px;background:var(--dsw-alias-card-tile-fill)}
      .surface-skeleton {height:12px;background:var(--dsw-alias-bg-skeleton)}
      .surface-doc-preview {background:var(--dsw-alias-bg-document-preview);padding:12px}
      .surface-settings-card {background:var(--dsw-alias-settings-card-fill);padding:12px}
      .surface-mac-new-session {background:var(--dsw-specific-sidebar-glass-fill);padding:12px}
      .surface-mac-new-session-hover {background:var(--dsw-specific-sidebar-glass-hover);padding:12px}
      .surface-mac-new-session-collapsed {background:var(--dsw-specific-sidebar-glass-collapsed-fill);padding:12px}
      .surface-mac-new-session-collapsed-hover {background:var(--dsw-specific-sidebar-glass-collapsed-hover);padding:12px}
    `
    document.head.append(style)
    const fixture = document.createElement('div')
    fixture.className = 'surface-proof'
    fixture.innerHTML = '<h1>统一透明表面 · DSH 结构回归</h1><button class="native_newSession">⊕ 新会话</button><section class="md-code-block"><div data-code-block-banner>代码块 · JavaScript　　复制</div><div data-code-block-content><pre>const opacity = mode === "clear" ? 0 : glass / 100;\nrender(shader);</pre></div></section><p>行内代码：<code>npm run test:surfaces</code></p><section class="native_card"><header>文件变更卡片</header><div>查看修改 · 样式跟随设置</div></section><div class="native_root"><section class="file">交付物卡片</section></div><section class="plan_card">计划卡片</section><section class="surface-card">DSH 0.4 文件 / 计划 / 任务卡片</section><section class="surface-card-hover">DSH 0.4 卡片悬停</section><div class="surface-card-tile"></div><div class="surface-skeleton"></div><section class="surface-doc-preview">DSH 0.4 文档预览</section><section class="surface-settings-card">DSH 0.4 设置卡片（layer-2 别名）</section><section class="surface-mac-new-session">DSH 0.4 macOS 新会话玻璃</section><section class="surface-mac-new-session-hover">DSH 0.4 macOS 新会话悬停</section><section class="surface-mac-new-session-collapsed">DSH 0.4 macOS 收起栏玻璃</section><section class="surface-mac-new-session-collapsed-hover">DSH 0.4 macOS 收起栏悬停</section><input value="聊天输入框"><section role="menu">菜单与弹层 · 同一不透明度</section>'
    document.body.append(fixture)
  })
  const alpha = selector => page.locator(selector).first().evaluate(node => {
    const color = getComputedStyle(node).backgroundColor
    return color.startsWith('rgba(') ? Number(color.slice(5, -1).split(',')[3]) : 1
  })
  const select = async mode => {
    await page.locator('.surface-proof').evaluate(node => { node.style.display = 'none' })
    await page.locator('#main').evaluate(node => { node.style.visibility = '' })
    await panel.click('#panels-dd .dd-trigger')
    await panel.locator('#panels-dd .dd-item').nth(['opaque','half','clear'].indexOf(mode)).click()
  }
  const surfaces = ['.native_newSession','.md-code-block','.native_card','.native_root .file','.plan_card','.surface-proof input','.surface-proof code','.surface-proof [role=menu]','.surface-card','.surface-card-hover','.surface-doc-preview','.surface-settings-card','.surface-mac-new-session','.surface-mac-new-session-hover','.surface-mac-new-session-collapsed','.surface-mac-new-session-collapsed-hover']
  const dsh04Surfaces = ['--dsw-alias-card-fill','--dsw-alias-card-fill-hover','--dsw-alias-card-tile-fill','--dsw-alias-bg-document-preview','--dsw-specific-sidebar-glass-fill','--dsw-specific-sidebar-glass-hover','--dsw-specific-sidebar-glass-collapsed-fill','--dsw-specific-sidebar-glass-collapsed-hover']
  const washTokens = ['--dsw-specific-sidebar-wash-top','--dsw-specific-sidebar-wash-bottom','--dsw-specific-sidebar-tint']
  for (const dark of [false, true]) {
    await page.evaluate(dark => document.body.toggleAttribute('data-ds-dark-theme', dark), dark)
    for (const mode of ['opaque','half','clear']) {
      await select(mode)
      for (const value of [20,60,95]) {
        await panel.fill('#glass', String(value))
        const expected = mode === 'opaque' ? 1 : mode === 'clear' ? 0 : value / 100
        await page.waitForFunction(({mode, expected}) => {
          const css = document.body.style.getPropertyValue('--dsw-alias-bg-layer-1')
          return mode === 'opaque' ? !css : Number(css.match(/, ([0-9.]+)\)/)?.[1]) === expected
        }, {mode,expected})
        for (const selector of surfaces) assert.equal(await alpha(selector), expected, `${dark?'dark':'light'} ${mode} ${value}: ${selector}`)
        if (mode !== 'opaque') {
          assert.equal(await alpha('[data-code-block-banner]'), 0)
          assert.equal(await alpha('[data-code-block-content] pre'), 0)
          assert.equal(await alpha('.native_card header'), 0, 'changed-file headers must not stack a second fill')
        }
        for (const token of washTokens) {
          assert.equal(await page.evaluate(token => getComputedStyle(document.body).getPropertyValue(token).trim(), token), 'transparent', '0.4 sidebar wash/tint must stay clear')
        }
        assert.equal(await alpha('.surface-card-tile'), mode === 'opaque' ? (dark ? .05 : .5) : expected, '0.4 card tile follows panel opacity in glass modes and stays native when opaque')
        assert.ok(Math.abs(await alpha('.surface-skeleton') - (dark ? .08 : .04)) < .001, '0.4 skeleton shimmer stays native and deliberately light')
        const glassTokens = await page.evaluate(() => Object.keys(window.__glassTokens))
        assert.ok(!glassTokens.includes('--dsw-alias-bg-skeleton'), 'loading skeleton must not become a glass surface')
        assert.ok(!glassTokens.some(k => k.startsWith('--dsw-static-')))
        assert.ok(!glassTokens.includes('--dsw-alias-bg-layer-4'), 'removed 0.4 layer token must not be overridden')
        assert.ok(!glassTokens.includes('--dsw-alias-button-elevated-hover'), 'removed 0.4 hover token must not be overridden')
        if (mode !== 'opaque') for (const token of dsh04Surfaces) assert.ok(glassTokens.includes(token), '0.4 surface token missing: ' + token)
      }
      await panel.fill('#glass', '20')
      await page.locator('#main').evaluate(node => { node.style.visibility = 'hidden' })
      await page.locator('.surface-proof').evaluate(node => { node.style.display = '' })
      await page.screenshot({path:fileURLToPath(new URL(`${dark?'dark':'light'}-${mode}.png`,output))})
    }
  }
  await select('half')
  await panel.uncheck('#enabled')
  await page.waitForFunction(() => !document.documentElement.hasAttribute('data-shader-skin-panels') && !document.querySelector('#shadertoy-skin-glass-style'))
  assert.equal(await page.getAttribute('html','data-shader-skin-panels'), null)
  assert.equal(await page.locator('#shadertoy-skin-glass-style').count(), 0)
  for (const selector of surfaces) assert.equal(await alpha(selector), 1, `disabled restores ${selector}`)
  for (const token of washTokens) assert.notEqual(await page.evaluate(token => getComputedStyle(document.body).getPropertyValue(token).trim(), token), 'transparent', 'disabling restores native sidebar wash ' + token)
  assert.equal(await page.evaluate(() => document.body.style.getPropertyValue('--dsw-alias-card-tile-fill')), '', 'disabling restores native card tile fill')
  assert.deepEqual(errors, [])
  console.log('ok    18 theme/mode/slider combinations: new session, code body/header, input, inline code, cards/menus and DSH 0.4 surfaces')
  console.log('ok    DSH 0.4 cards, 40px card tile, document preview, settings-card alias and macOS sidebar glass follow transparency')
  console.log('ok    cleared sidebar wash and removed tokens stay out; low-alpha loading skeleton remains native')
  console.log('ok    zero means zero, half follows slider, no duplicate header fill or static palette overrides; disabling restores native fills')
} finally {
  await browser?.close()
  await h.close()
}
