import * as THREE from 'three'
import { wallPiece } from '@adatechnology/game-floorplan-three'
import { it } from 'vitest'
import type { Vec3 } from '@adatechnology/game-destruction'
import { makeRoom } from './helpers'
import { fakeDocument } from './support/fake-document'
const FRAME = 1 / 60
for (const strip of [false, true]) it(`ray share strip=${strip}`, () => {
  const wall = wallPiece(THREE, { w: 10, h: 3, house: { document: fakeDocument } } as never)
  const room = makeRoom({ scenery: { target_wall: { spec: wall.spec, position: [0, 0, -11], build: wall.build, follow: wall.follow }, table: null, shelf: null } })
  for (let t = 0; t < 1; t += FRAME) room.update(FRAME)
  const w = room.world as any
  const rc = w.raycast.bind(w)
  let n = 0, ms = 0, nAll = 0, msAll = 0
  w.raycast = (o: Vec3, d: Vec3, l: number, opt?: { skipLoose?: boolean }) => {
    const t0 = performance.now()
    const r = rc(o, d, l, strip ? undefined : opt)
    const dt = performance.now() - t0
    nAll++; msAll += dt
    if (l > 0.15) { n++; ms += dt }
    return r
  }
  const enc = (room as any).vfx.enclosures()
  const pm = enc.confineMove.bind(enc)
  const pc = enc.confine.bind(enc)
  let viaMove = 0, viaConfine = 0, hitsNear = 0
  enc.confineMove = (m: any, dt: number) => { viaMove++; return pm(m, dt) }
  enc.confine = (...a: any[]) => { viaConfine++; return pc(...a) }
  room.setTool('m32_mgl'); for (let t = 0; t < 0.5; t += FRAME) room.update(FRAME)
  for (let fired = false; !fired; ) { room.tool.refill(); room.look([0.3, 1.6, -6], [0.4, 1.4, -11]); fired = room.use() === 'ok'; room.update(FRAME) }
  const t0 = performance.now()
  for (let k = 0; k < 360; k++) room.update(FRAME)
  const total = performance.now() - t0
  console.log(`STRIP=${strip} long rays ${n} ${ms.toFixed(0)} ms, all rays ${nAll} ${msAll.toFixed(0)} ms, frames ${total.toFixed(0)} ms, loose objects ${[...w.serialize().objects].length} viaMove ${viaMove} viaConfine ${viaConfine}`)
}, 300000)
