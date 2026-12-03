// Shoots the sedan's door_front_left N times with the 9 mm in the vehicles room and records draw calls, meshes on camera and geometries per shot.
// usage: node shots.mjs <url> <label> [--shots=8] [--profile] [--prints=<dir>]
import { createRequire } from 'node:module'
import { writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'

const require = createRequire('/home/miyazaki/Documents/personal/adatechnology-game-kit-shotcar/node_modules/.pnpm/playwright-core@1.58.2/node_modules/')
const { chromium } = require('playwright-core')
const [url, label] = process.argv.slice(2)
const arg = (name, fallback) => process.argv.find((a) => a.startsWith(`--${name}=`))?.split('=')[1] ?? fallback
const SHOTS = Number(arg('shots', 8))
const profile = process.argv.includes('--profile')
const prints = arg('prints', '')
const out = '/tmp/claude-1000/-home-miyazaki-Documents-personal/b9a17870-e4b6-44b4-b9ac-a85e1bbe6e59/scratchpad'

Object.assign(process.env, { __NV_PRIME_RENDER_OFFLOAD: '1', __GLX_VENDOR_LIBRARY_NAME: 'nvidia', __VK_LAYER_NV_optimus: 'NVIDIA_only' })
const browser = await chromium.launch({
  headless: process.env.HEADED !== '1',
  executablePath: '/usr/bin/google-chrome-stable',
  args: ['--use-angle=gl', '--ignore-gpu-blocklist', '--enable-gpu', '--no-sandbox'],
})
const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: prints ? 2 : 1 })
const page = await context.newPage()
const errors = []
page.on('pageerror', (e) => errors.push(String(e)))
page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push('console: ' + m.text()) })
page.on('response', (r) => { if (r.status() >= 400) missing.add(new URL(r.url()).pathname) })
const missing = new Set()
await page.goto(url, { timeout: 120000 })
await page.waitForFunction(() => window.__testRoom && window.__testRoom.spawned().length > 0, null, { timeout: 120000 })
await page.waitForTimeout(4000)

const gpu = await page.evaluate(() => {
  const gl = window.__testRoom.webgl.getContext()
  const ext = gl.getExtension('WEBGL_debug_renderer_info')
  return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'unknown'
})
console.log(`${label}: GPU ${gpu}`)

// set up: one sedan by itself, the pistol, the helpers in the page
await page.evaluate(() => {
  const room = window.__testRoom
  const spawned = room.spawned().find((x) => x.itemId === 'sedan')
  const d = spawned.root.userData.destructible
  window.__shot = { id: spawned.objectId, root: spawned.root, d }
  const gl = room.webgl
  // every render of a frame: its CPU time and the calls, summed by frame
  const render = gl.render.bind(gl)
  window.__frames = []
  let current = null
  gl.render = (scene, camera) => {
    const t0 = performance.now()
    render(scene, camera)
    const ms = performance.now() - t0
    if (!current) {
      current = { ms: 0, calls: 0, renders: 0 }
      requestAnimationFrame(() => {
        window.__frames.push(current)
        current = null
      })
    }
    current.ms += ms
    current.calls += gl.info.render.calls
    current.renders += 1
  }
  gl.info.autoReset = true
  window.__onCamera = () => {
    const camera = room.camera
    const THREE_ = room.scene.constructor
    const frustum = new (window.__FrustumCtor)()
    frustum.setFromProjectionMatrix(window.__projView(camera))
    let meshes = 0
    let holes = 0
    let holeInstances = 0
    const visit = (o) => {
      if (!o.visible) return
      if ((o.isMesh || o.isInstancedMesh) && o.layers.test(camera.layers)) {
        const inView = !o.frustumCulled || !o.geometry ? true : (o.geometry.boundingSphere || o.geometry.computeBoundingSphere(), frustum.intersectsObject(o))
        if (inView) {
          meshes++
          if (o.userData.decal) {
            holes++
            holeInstances += o.isInstancedMesh ? o.count : 1
          }
        }
      }
      for (const c of o.children) visit(c)
    }
    visit(room.scene)
    return { meshes, holes, holeInstances }
  }
})
// a Frustum from the room's three: take it off any camera's prototype chain (the room ships its three inside the bundle)
await page.evaluate(() => {
  const room = window.__testRoom
  const cam = room.camera
  // Matrix4 constructor from the camera's matrices
  const M4 = cam.projectionMatrix.constructor
  const Sphere = (() => {
    let s = null
    room.scene.traverse((o) => {
      if (!s && o.geometry?.boundingSphere) s = o.geometry.boundingSphere.constructor
      if (!s && o.geometry && !o.geometry.boundingSphere && o.geometry.computeBoundingSphere) {
        o.geometry.computeBoundingSphere()
        s = o.geometry.boundingSphere?.constructor
      }
    })
    return s
  })()
  // a minimal frustum (6 planes) so the count does not depend on finding three's Frustum
  window.__FrustumCtor = class {
    setFromProjectionMatrix(m) {
      const e = m.elements
      const p = [
        [e[3] - e[0], e[7] - e[4], e[11] - e[8], e[15] - e[12]],
        [e[3] + e[0], e[7] + e[4], e[11] + e[8], e[15] + e[12]],
        [e[3] + e[1], e[7] + e[5], e[11] + e[9], e[15] + e[13]],
        [e[3] - e[1], e[7] - e[5], e[11] - e[9], e[15] - e[13]],
        [e[3] - e[2], e[7] - e[6], e[11] - e[10], e[15] - e[14]],
        [e[3] + e[2], e[7] + e[6], e[11] + e[10], e[15] + e[14]],
      ]
      this.planes = p.map(([a, b, c, d]) => {
        const l = Math.hypot(a, b, c)
        return [a / l, b / l, c / l, d / l]
      })
      return this
    }
    intersectsObject(o) {
      const bs = o.geometry.boundingSphere
      const c = bs.center.clone().applyMatrix4(o.matrixWorld)
      const r = bs.radius * o.matrixWorld.getMaxScaleOnAxis()
      return this.planes.every(([a, b, cc, d]) => a * c.x + b * c.y + cc * c.z + d > -r)
    }
  }
  window.__projView = (camera) => new M4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
  void Sphere
})

const sample = async () => {
  // two frames, then read the last one rendered
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r)))))
  return page.evaluate(() => {
    const room = window.__testRoom
    const f = window.__frames.at(-1)
    const part = room.world.part(window.__shot.id, 'door_front_left')
    return { calls: f?.calls, renders: f?.renders, geometries: room.webgl.info.memory.geometries, textures: room.webgl.info.memory.textures, ...window.__onCamera(), doorHoles: part.holes.length, hp: Math.round(part.hp), partStatus: part.status, objectId: window.__shot.id }
  })
}

// aim: from 1.4 m off the left side (+x), at the door with a small grid of offsets
await page.evaluate(() => {
  const room = window.__testRoom
  room.setTool('pistol_9mm')
  const c = window.__shot.d.partWorldCenter('door_front_left')
  window.__aim = (k) => {
    const dz = [-0.18, 0.0, 0.18, -0.09, 0.09, -0.18, 0.0, 0.18, -0.09, 0.09][k % 10]
    const dy = [0.08, 0.08, 0.08, 0.0, 0.0, -0.08, -0.08, -0.08, 0.12, -0.12][k % 10]
    const target = [c[0], c[1] + dy, c[2] + dz]
    room.look([c[0] + 1.4, c[1] + dy + 0.05, c[2] + dz], target)
  }
  window.__aim(0)
})
await page.waitForTimeout(1500)
const pose = () => page.evaluate(() => { const r = window.__shot.root; return { p: r.position.toArray().map((x) => +x.toFixed(4)), q: r.quaternion.toArray().map((x) => +x.toFixed(4)) } })
const poseBefore = await pose()
const rows = [{ shot: 0, settled: await sample() }]

const client = profile ? await context.newCDPSession(page) : null
if (client) {
  await client.send('Profiler.enable')
  await client.send('Profiler.setSamplingInterval', { interval: 50 })
}
const profiles = []
for (let k = 0; k < SHOTS; k++) {
  await page.evaluate((k) => {
    window.__aim(k)
    window.__testRoom.waitUntilReady()
  }, k)
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => r())))
  if (client) await client.send('Profiler.start')
  let useMs = 0
  for (let tries = 0; tries < 20; tries++) {
    useMs = await page.evaluate(() => {
      const room = window.__testRoom
      room.waitUntilReady()
      const t0 = performance.now()
      const status = room.use()
      const ms = performance.now() - t0
      window.__useStatus = status
      window.__framesBefore = window.__frames.length
      return ms
    })
    if ((await page.evaluate(() => window.__useStatus)) === 'ok') break
    if (client) { await client.send('Profiler.stop'); await client.send('Profiler.start') }
    await page.waitForTimeout(400)
  }
  // the first frame drawn after the shot
  const next = await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(window.__frames.slice(window.__framesBefore).map((f) => f.ms))))))
  if (client) profiles.push((await client.send('Profiler.stop')).profile)
  const s = await sample()
  const status = await page.evaluate(() => window.__useStatus)
  await page.waitForTimeout(2500)
  const settled = await sample()
  rows.push({ shot: k + 1, status, useMs: +useMs.toFixed(2), renderMsAfter: next.map((x) => +x.toFixed(2)), now: s, settled })
}
for (const r of rows) console.log(JSON.stringify(r))
console.log('sedan pose before', JSON.stringify(poseBefore), 'after', JSON.stringify(await pose()))
writeFileSync(join(out, `rows-${label}.json`), JSON.stringify({ gpu, rows, errors }, null, 1))
if (client) writeFileSync(join(out, `profiles-${label}.json`), JSON.stringify(profiles))


// the holes on the door: world position and normal of each, and whether a ray back along the normal meets the door's own skin a few mm under it
const holesOnDoor = () => page.evaluate(() => {
  const THREE = window.__shot.root.userData.kit.THREE
  const room = window.__testRoom
  const out = []
  const decals = []
  window.__shot.root.traverse((o) => { if (o.userData?.decal && o.isMesh) decals.push(o) })
  for (const m of decals) {
    const parent = m.parent
    const skins = []
    parent.traverse((o) => { if (o.isMesh && !o.userData.decal && o !== m) skins.push(o) })
    // the old code: one mesh per hole; the new: an instanced batch
    const poses = []
    if (m.isInstancedMesh) {
      for (let i = 0; i < m.count; i++) {
        const mi = new THREE.Matrix4()
        m.getMatrixAt(i, mi)
        poses.push(new THREE.Matrix4().multiplyMatrices(m.matrixWorld, mi))
      }
    } else poses.push(m.matrixWorld.clone())
    for (const w of poses) {
      const p = new THREE.Vector3().setFromMatrixPosition(w)
      const n = new THREE.Vector3(0, 0, 1).transformDirection(w)
      const ray = new THREE.Raycaster(p.clone().addScaledVector(n, 0.05), n.clone().negate(), 0, 0.2)
      const hit = ray.intersectObjects(skins, false)[0]
      out.push({ p: p.toArray().map((x) => +x.toFixed(3)), n: n.toArray().map((x) => +x.toFixed(2)), parent: parent.name || parent.type, gap: hit ? +(hit.distance - 0.05).toFixed(4) : null })
    }
  }
  return out
})
const closeUp = async (name, aimAtOpen) => {
  await page.evaluate((aimAtOpen) => {
    const room = window.__testRoom
    try { room.setTool('hand') } catch {}
    const holes = window.__lastHoles
    const c = holes.reduce((a, h) => [a[0] + h.p[0] / holes.length, a[1] + h.p[1] / holes.length, a[2] + h.p[2] / holes.length], [0, 0, 0])
    const n = holes[0].n
    room.look([c[0] + n[0] * 1.3 + (aimAtOpen ? 0 : 0), c[1] + 0.3, c[2] + n[2] * 1.3 + 0.5], c)
  }, aimAtOpen)
  await page.waitForTimeout(1500)
  if (prints) {
    mkdirSync(prints, { recursive: true })
    await page.evaluate(() => {
      const canvas = window.__testRoom.webgl.domElement
      const keep = new Set()
      for (let e = canvas; e; e = e.parentElement) keep.add(e)
      window.__hidden = [...document.body.querySelectorAll('*')].filter((e) => !keep.has(e) && !e.contains(canvas) && e.style.visibility !== 'hidden')
      for (const e of window.__hidden) e.style.visibility = 'hidden'
    })
    await page.waitForTimeout(100)
    await page.screenshot({ path: join(prints, name) })
    await page.evaluate(() => { for (const e of window.__hidden) e.style.visibility = '' })
  }
}
const before = await holesOnDoor()
await page.evaluate((h) => { window.__lastHoles = h }, before)
await closeUp('porta-fechada-furos.png', false)
const opened = await page.evaluate(() => window.__testRoom.playAnimation('open_doors', window.__shot.id))
await page.waitForTimeout(2500)
const after = await holesOnDoor()
await page.evaluate((h) => { window.__lastHoles = h }, after)
// one more shot at the open door, next to the first hole, square to the skin
await page.evaluate(() => {
  const room = window.__testRoom
  room.setTool('pistol_9mm')
  const h = window.__lastHoles[1] ?? window.__lastHoles[0]
  const t = [h.p[0], h.p[1] - 0.06, h.p[2]]
  room.look([t[0] + h.n[0] * 1.4, t[1] + h.n[1] * 1.4, t[2] + h.n[2] * 1.4], t)
})
await page.waitForTimeout(600)
let openStatus = ''
for (let tries = 0; tries < 20 && openStatus !== 'ok'; tries++) {
  openStatus = await page.evaluate(() => { window.__testRoom.waitUntilReady(); return window.__testRoom.use() })
  if (openStatus !== 'ok') await page.waitForTimeout(400)
}
await page.waitForTimeout(2500)
const afterOpenShot = await holesOnDoor()
const openSample = await sample()
await page.evaluate((h) => { window.__lastHoles = h }, afterOpenShot)
await closeUp('porta-aberta-furos.png', true)
const report = { opened, openStatus, before, after, afterOpenShot, openSample }
writeFileSync(join(out, `door-${label}.json`), JSON.stringify(report, null, 1))
const moved = before.map((b, i) => +Math.hypot(...b.p.map((x, k) => x - after[i].p[k])).toFixed(3))
console.log('door: opened', opened, '| hole moved with door (m):', moved.join(' '), '| gaps closed:', before.map((h) => h.gap).join(' '), '| gaps open:', after.map((h) => h.gap).join(' '))
console.log('shot at open door:', openStatus, '| holes now', afterOpenShot.length, '| new hole gap', afterOpenShot.at(-1)?.gap, 'parent', afterOpenShot.at(-1)?.parent, '| sample', JSON.stringify(openSample))
console.log('errors:', errors.length, errors.slice(0, 3))
console.log('http errors:', missing.size, [...missing].slice(0, 5).join(' '))
await browser.close()
