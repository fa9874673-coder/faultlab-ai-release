import assert from 'node:assert/strict'
import { stat } from 'node:fs/promises'
import { launch, offlinePage, profiles } from './browser.js'

const browser = await launch()
try {
  const bytes = (await stat('offline/FaultLab-AI.html')).size
  const loadMs = {}
  for (const profile of Object.keys(profiles)) {
    loadMs[profile] = []
    for (let i = 0; i < 3; i++) {
      const { page, errors } = await offlinePage(browser, profile)
      const elapsed = await page.evaluate(() => performance.getEntriesByType('navigation')[0].loadEventEnd)
      assert.ok(elapsed > 0)
      assert.equal(await page.locator('[data-point]:enabled').count(), 5)
      assert.deepEqual(errors, [])
      loadMs[profile].push(Number(elapsed.toFixed(1)))
      await page.context().close()
    }
  }
  console.log(JSON.stringify({ chromium: browser.version(), bytes, loadMs }, null, 2))
} finally {
  await browser.close()
}
