// PR 0c experiment (virilha-pr0c): prints of the crotch, HEAD (window.__PR0 = false), PR 0 + A (PR 0b) and PR 0c (A with the blend down the inner thigh, __PR0C_HB, and the halved contact, __PR0C_HALF), on the stage body. Not part of the kit.
import { createRequire } from 'node:module'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { openRoomPage } from '../../tools/check-area/contact-sheet.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const out = process.env.PR0_PRINTS
mkdirSync(out, { recursive: true })
const require = createRequire(import.meta.url)
const { chromium } = ['playwright', 'playwright-core', '/opt/node-tools/node_modules/playwright'].map((id) => { try { return require(id) } catch { return null } }).find(Boolean)
const opened = await openRoomPage({ chromium, pageFile: join(here, 'dist/sala-personagens.html'), query: '?area=mannequin_area' })
const tab = opened.page
tab.setDefaultTimeout(600000)
const run = (fn, arg) => tab.evaluate(fn, arg)
const FRONT = 0
const SIDE = -Math.PI / 2
const shots = [
  ['legs-6s-frente', 'legs', 6, FRONT],
  ['hip_turn-7.4s-frente', 'hip_turn', 7.4, FRONT],
  ['hip_turn-1.6s-frente', 'hip_turn', 1.6, FRONT],
  ['walk-0.4s-lado', 'walk', 0.4, SIDE],
  ['legs-1.4s-flexao-lado', 'legs', 1.4, SIDE],
]
try {
  await run((id) => {
    const room = window.__testRoom
    room.clear()
    room.openArea(id)
    const canvas = document.querySelector('canvas')
    const app = document.getElementById('app')
    if (app) for (const element of app.querySelectorAll('*')) if (element !== canvas && !element.contains(canvas)) element.style.visibility = 'hidden'
    if (room.paused) room.resume()
    room.environment.set({ nightFactor: 0, rain: 0, windX: 0, windZ: 0, windSpeed: 0, gust: 0, wetness: 0 })
  }, 'mannequin_area')
  await tab.waitForTimeout(2000)
  // warm-up: the first stage build and camera move after opening the area can miss the first frame
  await run(() => { const m = window.__mannequin; m.setBody('strong_m'); m.setRowVisible(false); m.setStageVisible(true, false) })
  await tab.waitForTimeout(5000)
  for (const body of ['strong_m', 'full_f']) {
    for (const [name, sequence, t, yaw] of shots.filter(([n]) => !process.env.PR0_ONLY || n.includes(process.env.PR0_ONLY))) {
      const tiles = []
      const hb = Number(process.env.PR0C_HB ?? 1)
      const states = [['head', false, 0, false], ['pr0-A', true, 0, false], ['pr0c', true, hb, true]]
      for (const [tag, flag, b2, half] of states) {
        await run(([b, f, w, h, hb2, hf]) => { window.__PR0 = f; window.__PR0B = f ? 'A' : ''; window.__PR0B_W = w; window.__PR0B_H = h; window.__PR0C_HB = hb2; window.__PR0C_HALF = hf; const m = window.__mannequin; m.setBody(b); m.setRowVisible(false); m.setStageVisible(true, false); m.stage.setLayers({}) }, [body, flag, 0.5, 1.0, b2, half])
        await run(([s, time, y]) => { const m = window.__mannequin; m.select(s); m.seek(time); m.turn(y) }, [sequence, t, yaw])
        await tab.waitForTimeout(500)
        const p = await run(() => { const n = window.__mannequin.stage.nodes.get('pelvis'); const v = n.getWorldPosition(n.position.clone()); return [v.x, v.y, v.z] })
        const target = [p[0], p[1] - (yaw === FRONT ? 0.2 : 0.06), p[2]]
        const fov = 8
        const span = yaw === FRONT ? 1.0 : 0.8
        const distance = span / 2 / Math.tan((fov * Math.PI) / 360)
        await run(([e, tg, f]) => window.__testRoom.setDebugCamera({ position: e, target: tg, fov: f }), [[target[0], target[1], target[2] + distance], target, fov])
        await tab.waitForTimeout(800)
        const file = `${body}-${name}-${tag}.png`
        const png = await tab.screenshot({ clip: { x: 400, y: 0, width: 800, height: 900 }, timeout: 600000 })
        writeFileSync(join(out, file), png)
        tiles.push(png.toString('base64'))
      }
      const composer = await opened.context.newPage()
      const both = await composer.evaluate(async ([data, label]) => {
        const images = await Promise.all(data.map((b64) => new Promise((resolve) => { const image = new Image(); image.onload = () => resolve(image); image.src = `data:image/png;base64,${b64}` })))
        const canvas = document.createElement('canvas')
        canvas.width = images[0].width * images.length
        canvas.height = images[0].height
        const context = canvas.getContext('2d')
        images.forEach((image, k) => context.drawImage(image, k * images[0].width, 0))
        context.font = '28px monospace'
        context.fillStyle = '#fff'
        context.fillText('HEAD #869', 20, 40)
        context.fillText('PR 0 + A', images[0].width + 20, 40)
        context.fillText(`PR 0c (${label})`, 2 * images[0].width + 20, 40)
        return canvas.toDataURL('image/png').split(',')[1]
      }, [tiles, `HB ${process.env.PR0C_HB ?? 1}, contato pela metade`])
      await composer.close()
      writeFileSync(join(out, `${body}-${name}.png`), Buffer.from(both, 'base64'))
      console.log(`${body}-${name}.png`)
    }
  }
} finally {
  await opened.browser.close()
}
