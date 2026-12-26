import { chromium } from 'playwright-core'
import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'

export const profiles = {
  desktop: { viewport: { width: 1366, height: 900 } },
  phone: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }
}

export function launch() {
  return chromium.launch({
    executablePath: process.env.CHROMIUM || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined)
  })
}

async function newPage(browser, profile, options) {
  const page = await browser.newPage({ ...profiles[profile], locale: 'en-US', ...options })
  if (profile === 'phone') {
    const session = await page.context().newCDPSession(page)
    await session.send('Emulation.setCPUThrottlingRate', { rate: 4 })
  }
  const errors = []
  page.on('pageerror', error => errors.push(String(error)))
  return { page, errors }
}

export async function offlinePage(browser, profile, options) {
  const { page, errors } = await newPage(browser, profile, options)
  // Supply only the exact HTML bytes, including on reload. Managed Chromium
  // blocks file: navigation. No app/ assets or live server are available.
  const html = await readFile('offline/FaultLab-AI.html')
  await page.context().setOffline(true)
  await page.route('**/*', route => {
    const request = route.request()
    if (request.isNavigationRequest() && request.url() === 'http://localhost/') {
      return route.fulfill({ contentType: 'text/html', body: html })
    }
    errors.push('Unexpected request: ' + request.url().slice(0, 100))
    return route.abort()
  })
  await page.goto('http://localhost/')
  return { page, errors }
}

// Serve files from memory via Playwright. No browser requests leave this harness.
export async function localPage(browser, profile, root, index, options) {
  const { page, errors } = await newPage(browser, profile, options)
  const files = new Map()
  await page.route('**/*', async route => {
    const url = new URL(route.request().url())
    if (url.origin !== 'http://localhost') {
      errors.push('External request: ' + url.origin)
      return route.abort()
    }
    if (url.pathname === '/' && index) return route.fulfill({ contentType: 'text/html', body: index })
    const path = root + (url.pathname === '/' ? '/index.html' : url.pathname)
    try {
      const body = await readFile(path)
      files.set(path, body.length)
      await route.fulfill({ path })
    } catch {
      errors.push('Missing: ' + path)
      await route.fulfill({ status: 404 })
    }
  })
  await page.goto('http://localhost/')
  return { page, files, errors }
}
