// The street's spun concrete poles taken apart in the real room (CLAUDE.md §9: by hand, never in CI), on the street of `?street=1`:
// - pole 03: 30 rifle rounds at its base, then a C4 on the near face and a second on the far face;
// - pole 04, untouched: a C4 on one face (the top stays up on the bars of the far side) and a second on the other (the top comes down).
// Checks what the world and the drawing did (gaps through the wall into the bore, the stretch joints opening, the top falling) and saves shots/pole-*.png.
// In first person, so the prints are from the eye asked for and no body stands in them.
// Run: node build.mjs && node pole-test.mjs        (POLE_TRACE=1 prints where the stretches are while they fall)
import { createRequire } from 'node:module'
import { mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const require = createRequire(import.meta.url)
// NODE_PATH points at it, as in test.mjs
const { chromium } = /** @type {typeof import('playwright')} */ (['playwright', 'playwright-core'].map((id) => { try { return require(id) } catch { return null } }).find(Boolean))
const shots = join(here, 'shots')
mkdirSync(shots, { recursive: true })

/** @typedef {[number, number, number]} V3 */
/** @type {{ id: string, at: V3 }} the pole shot and blown up, and its foot */
const SHOT = { id: 'net:pole:main_street:03', at: [-4.7, 0, 12.9] }
/** @type {{ id: string, at: V3 }} the pole only blown up */
const BLOWN = { id: 'net:pole:main_street:04', at: [14.67, 0, 12.9] }
/** The tube of 16 sides as the street draws it: outer and bore faces and the two rings of its ends (`mastTubeGeometry`). */
const TUBE_VERTICES = 136

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--use-gl=angle', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
const page = await browser.newPage({ viewport: { width: 1100, height: 800 } })
/** @type {string[]} */
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
await page.goto(`${pathToFileURL(join(here, 'dist/sala-casas.html')).href}?street=1&cam=first`, { timeout: 180000 })
await page.waitForFunction((id) => !!window.__testRoom?.world.state(id), SHOT.id, { timeout: 300000 })
await page.waitForTimeout(8000)
// only the canvas in the prints
await page.evaluate(() => {
  const canvas = document.querySelector('canvas')
  for (const el of document.body.querySelectorAll('*')) if (canvas && el !== canvas && !el.contains(canvas)) /** @type {HTMLElement} */ (el).style.visibility = 'hidden'
})

/** @type {string[]} */
const failures = []
/** @param {unknown} ok @param {string} label @param {unknown} [data] */
const check = (ok, label, data) => {
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${label}${data === undefined ? '' : ` ${JSON.stringify(data)}`}`)
  if (!ok) failures.push(label)
}
/** @param {string} name @param {number[]} eye @param {number[]} at */
const shot = async (name, eye, at) => {
  await page.evaluate(([e, a]) => window.__testRoom.look(/** @type {V3} */ (e), /** @type {V3} */ (a)), [eye, at])
  await page.waitForTimeout(1500)
  await page.screenshot({ path: join(shots, `pole-${name}.png`), timeout: 240000 })
}
/**
 * The mast's stretches of a pole as drawn: vertex count of each and where its centre is in the world. Each is told the first time it is seen on the pole (the street
 * draws it instanced until a hit makes it the pole's own meshes) and followed after, when a cut takes it into a piece of its own (`destruction-piece-*`), a stretch
 * already in such a piece while it still stands over the pole's foot.
 * @param {string} id
 */
const stretches = (id) =>
  page.evaluate(([pole, foot]) => {
    const room = window.__testRoom
    room.scene.updateMatrixWorld(true)
    /** @type {Record<string, { verts: number, at: number[] }>} */
    const out = {}
    room.scene.traverse((o) => {
      if (!/** @type {{ isMesh?: boolean }} */ (o).isMesh) return
      // the pole's own, or a stretch a cut took into a piece and that has not gone from over the pole's foot yet
      const w0 = o.getWorldPosition(o.position.clone())
      const over = Math.hypot(w0.x - foot[0], w0.z - foot[2]) < 1 && o.userData.destructionPart !== undefined
      if (o.userData.poleTest === undefined && (o.userData.destructionObject === pole || over) && /^mast(_\d+)?$/.test(o.name)) o.userData.poleTest = `${pole}|${o.name}`
      if (typeof o.userData.poleTest !== 'string' || !o.userData.poleTest.startsWith(`${pole}|`)) return
      const w = o.getWorldPosition(o.position.clone())
      out[o.userData.poleTest.slice(pole.length + 1)] = { verts: /** @type {import('three').Mesh} */ (o).geometry.attributes.position.count, at: [w.x, w.y, w.z].map((v) => +v.toFixed(2)) }
    })
    return out
  }, /** @type {[string, V3]} */ ([id, [SHOT, BLOWN].find((p) => p.id === id)?.at ?? [0, 0, 0]]))
/** How high the top stretch of a pole is (the highest number, `castInStretches`), its centre. @param {string} id */
const topOf = async (id) => {
  const all = await stretches(id)
  const top = Object.keys(all).sort((a, b) => Number(b.split('_')[1] ?? 0) - Number(a.split('_')[1] ?? 0))[0]
  return { top, y: top === undefined ? Number.NaN : all[top].at[1] }
}
/** @param {string} id */
const openJoints = (id) => page.evaluate((pole) => window.__testRoom.world.state(pole)?.joints.filter((j) => j.open && /^mast/.test(j.id)).map((j) => j.id) ?? [], id)
/** A C4 set 25 cm off a face of the mast, 1 m up: `side` -1 the house side, 1 the street side. @param {{ at: V3 }} pole @param {number} side */
const c4 = (pole, side) => page.evaluate(([p, s]) => window.__testRoom.blastAt('c4', [p[0], 1.0, p[2] + 0.25 * s]), /** @type {[V3, number]} */ ([pole.at, side]))
/** Waits `seconds`, printing where the stretches are when POLE_TRACE is set. @param {string} id @param {number} seconds */
const wait = async (id, seconds) => {
  for (let k = 0; k < seconds / 2; k++) {
    await page.waitForTimeout(2000)
    if (process.env.POLE_TRACE) console.log('trace', id, JSON.stringify(Object.fromEntries(Object.entries(await stretches(id)).map(([part, s]) => [part, s.at]))))
  }
}

// before: the street draws the pole as the instanced spun tube (16 sides, a bore)
const drawn = await page.evaluate(([p]) => {
  /** @type {number[]} */
  const verts = []
  window.__testRoom.scene.traverse((o) => {
    const mesh = /** @type {import('three').InstancedMesh} */ (o)
    if (!mesh.isInstancedMesh || !/^network:masts:concrete/.test(mesh.name)) return
    const m = mesh.matrixWorld.clone()
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, m)
      m.premultiply(mesh.matrixWorld)
      if (Math.hypot(m.elements[12] - p[0], m.elements[14] - p[2]) < 0.3) verts.push(mesh.geometry.attributes.position.count)
    }
  })
  return verts
}, [SHOT.at])
check(drawn.length === 1 && drawn[0] === TUBE_VERTICES, 'the street draws the pole as the 16-sided spun tube, its bore open', drawn)
const P = SHOT.at
await shot('0-antes', [P[0] - 2.2, 1.6, P[2] - 2.2], [P[0], 1.2, P[2]])
await shot('0-topo-oco', [P[0] - 0.5, 9.9, P[2] - 0.5], [P[0], 9.3, P[2]])

// pole 03: 30 rounds of 7.62 at 2000 J from the house side, at the base
const rounds = await page.evaluate(([p, id]) => {
  /** @type {Record<string, number>} */
  const tally = {}
  let farWall = 0
  for (let i = 0; i < 30; i++) {
    const hits = window.__testRoom.world.shoot([p[0] + 0.04 * ((i % 5) - 2), 1.0 + 0.01 * (i % 3), p[2] - 5], [0, 0, 1], 2000, 7.62, 'test')
    const onPole = hits.filter((h) => h.object === id)
    if (onPole.some((h) => (h.point?.[2] ?? -Infinity) > p[2])) farWall++
    for (const h of onPole) for (const e of h.events ?? []) tally[e.type] = (tally[e.type] ?? 0) + 1
  }
  return { tally, farWall }
}, /** @type {[V3, string]} */ ([P, SHOT.id]))
check((rounds.tally.chip ?? 0) > 0 && (rounds.tally.hole ?? 0) > 0, 'the rounds chip the wall and hole it', rounds.tally)
check(rounds.farWall > 0, 'a round goes through the near wall, crosses the bore and meets the far wall', rounds.farWall)
check((rounds.tally.expose ?? 0) > 0, 'the chips bare the bars in the wall', rounds.tally.expose)
// the dust of the rounds settles before the prints
await page.waitForTimeout(9000)
const shotAt = await stretches(SHOT.id)
check((shotAt.mast?.verts ?? 0) > TUBE_VERTICES, 'the rounds cut gaps through the wall of the stretch they hit', Object.fromEntries(Object.entries(shotAt).map(([k, v]) => [k, v.verts])))
await shot('1-tiros-perto', [P[0] - 0.45, 1.1, P[2] - 0.75], [P[0], 1.0, P[2]])
await shot('1-tiros-oco', [P[0] - 0.12, 1.02, P[2] - 0.42], [P[0], 1.0, P[2] + 0.1])

// then a C4 on each face: the wall the rounds broke gives under the first
check(await c4(SHOT, -1), 'C4 #1 on pole 03 goes off')
await wait(SHOT.id, 10)
check((await openJoints(SHOT.id)).length > 0, 'C4 #1 on pole 03 cuts the band: a stretch joint of the mast opens', await openJoints(SHOT.id))
await shot('2-c4-1-longe', [P[0] - 6, 3.5, P[2] - 7], [P[0], 3, P[2]])
check(await c4(SHOT, 1), 'C4 #2 on pole 03 goes off')
await page.waitForTimeout(6000)
await shot('3-c4-2-caindo', [P[0] - 9, 5, P[2] - 10], [P[0], 4, P[2]])
await wait(SHOT.id, 12)
const shotTop = await topOf(SHOT.id)
check(shotTop.y < 3, `pole 03 ends with its top on the ground (${shotTop.top})`, shotTop)
await shot('3-c4-2-longe', [P[0] - 7, 4, P[2] - 8], [P[0], 2, P[2]])
await shot('3-c4-2-corte', [P[0] - 0.9, 1.9, P[2] - 0.9], [P[0], 1.1, P[2]])

// pole 04, untouched: the first C4 leaves the top up, the second brings it down
const B = BLOWN.at
await shot('4-b-antes', [B[0] - 7, 4, B[2] - 8], [B[0], 4, B[2]])
check(await c4(BLOWN, -1), 'C4 #1 on pole 04 goes off')
// the blast brought the pole into the world (it was drawn instanced): its stretches are told now, before a cut takes any of them into a piece
await stretches(BLOWN.id)
await wait(BLOWN.id, 10)
const hanging = await topOf(BLOWN.id)
// up, leaning on the hinge of the bars of the far side as they yield (the top stretch's centre stands at 8.72 m): not on the ground
check(hanging.y > 6, `C4 #1 leaves the top of pole 04 up, leaning on the bars of the far side (${hanging.top})`, { y: hanging.y, open: await openJoints(BLOWN.id) })
await shot('5-b-c4-1', [B[0] - 7, 4, B[2] - 8], [B[0], 4, B[2]])
await shot('5-b-c4-1-perto', [B[0] - 1.2, 1.5, B[2] - 1.4], [B[0], 1.1, B[2]])
check(await c4(BLOWN, 1), 'C4 #2 on pole 04 goes off')
await page.waitForTimeout(2500)
await shot('6-b-c4-2-caindo', [B[0] - 9, 5, B[2] - 10], [B[0], 4, B[2]])
await wait(BLOWN.id, 8)
const fallen = await topOf(BLOWN.id)
check(fallen.y < 3, `C4 #2 brings the top of pole 04 down (${fallen.top})`, { y: fallen.y, open: await openJoints(BLOWN.id) })
await shot('6-b-c4-2-longe', [B[0] - 9, 5, B[2] - 10], [B[0], 2, B[2]])
await shot('6-b-c4-2-corte', [B[0] - 0.8, 2.0, B[2] - 0.8], [B[0], 1.1, B[2]])

check(errors.length === 0, 'no page errors', errors)
await browser.close()
console.log(failures.length ? `\n${failures.length} FAIL` : '\nall OK')
process.exit(failures.length ? 1 : 0)
