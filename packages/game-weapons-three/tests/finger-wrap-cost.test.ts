import { afterEach, describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { createTestRoom } from '@adatechnology/game-test-room'
import type { RoomAvatar, TestRoom } from '@adatechnology/game-test-room'
import { createFirstPersonArms, createPlayerAvatar, toRoomAvatar } from '@adatechnology/game-characters-three'
import { phasesOfClip } from '@adatechnology/game-characters-people'
import { FINGER_WRAP, FINGER_WRAP_WORK } from '@adatechnology/game-characters-three/testing'

import { createWeaponsTestModule } from '../src'
import { roomPhysics } from './support/room-physics'
import { arsenal, keyR, stubRenderer } from './support/reload-room'

// Closing the fingers on the gun (`createFingerWrap`) through a reload, frame by frame, in either camera. Before (2026-12-07, this harness, machine load ~3): the M240B cost
// 4.3 ms a frame on average in first person and 7.0 ms in third, with frames of 56 and 110 ms; a glock 5.9/5.1 ms, a Remington 870 2.7/3.3 ms. A search looked at the drawn
// triangles all in one call (8–13 ms a search), and a part shrunk to nothing to hide it (a shell in the tube) made a bone walk millions of empty cells.
// The wrap is timed where the room calls it (`grasp` of the arms and of the body), nothing else; its work is counted in units of `FINGER_WRAP_WORK` (a triangle or a cell looked at).
// CI judges only the units, which are exact; the milliseconds read 0.6 ms of mean on a quiet machine and failed on a loaded runner, so they are judged only when asked
// (FINGER_WRAP_MS=1: the daily GPU run, tools/gpu/nightly-gpu.mjs, or by hand) and logged otherwise (the owner's choice, 2026-12-08, as `frame-cost-kb`).
const JUDGE_MS = process.env.FINGER_WRAP_MS === '1'

const rooms: TestRoom[] = []
afterEach(() => {
  for (const room of rooms.splice(0)) room.dispose()
  document.body.replaceChildren()
})

/** What the wrap cost each frame of the reload: milliseconds (mean, 99th percentile, most) and units of work (mean, most, all of the reload). */
type Cost = {
  readonly frames: number
  readonly mean: number
  readonly p99: number
  readonly max: number
  readonly meanUnits: number
  readonly maxUnits: number
  readonly totalUnits: number
}
type Spent = { ms: number; units: number }

const timed = (by: { grasp?: (side: 'R' | 'L', held: THREE.Object3D | null) => void }, spent: Spent): void => {
  const grasp = by.grasp?.bind(by)
  if (!grasp) return
  by.grasp = (side, held) => {
    const units = FINGER_WRAP_WORK.units
    const start = performance.now()
    grasp(side, held)
    spent.ms += performance.now() - start
    spent.units += FINGER_WRAP_WORK.units - units
  }
}

/** Empties `id`, reloads it in `camera` and measures the wrap of each frame from the key to the end of the reload. */
const reloadWrapCost = (id: string, camera: 'first' | 'third'): Cost => {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const arms = createFirstPersonArms(THREE, {})
  const avatar: RoomAvatar = toRoomAvatar(createPlayerAvatar(THREE, { phasesOfClip, cascade: false }))
  const spent: Spent = { ms: 0, units: 0 }
  timed(arms, spent)
  timed(avatar, spent)
  const room = createTestRoom({ physics: roomPhysics(), THREE, container, locale: 'en', catalog: [], renderer: stubRenderer(), ui: false, arsenal, firstPersonArms: arms })
  rooms.push(room)
  expect(room.loadModule(createWeaponsTestModule({ locale: 'en', sound: false, arsenal })).problems).toEqual([])
  room.setAvatar(avatar)
  room.setCameraMode(camera)
  room.look([0, 1.7, 5], [0, 1.6, -11])
  room.setTool(id)
  for (let i = 0; i < 40; i++) room.update(1 / 60)
  for (let n = 0; room.tool.ammo > 0 && n < 200; n++) {
    room.use()
    for (let i = 0; i < 6; i++) room.update(1 / 60)
  }
  for (let i = 0; i < 90; i++) room.update(1 / 60)
  keyR()
  const ms: number[] = []
  const units: number[] = []
  let started = false
  for (let frame = 0; frame < 60 * 30; frame++) {
    spent.ms = 0
    spent.units = 0
    room.update(1 / 60)
    ms.push(spent.ms)
    units.push(spent.units)
    if (room.tool.reloading) started = true
    else if (started) break
  }
  const sorted = [...ms].sort((x, y) => x - y)
  const sum = (values: number[]): number => values.reduce((total, value) => total + value, 0)
  return {
    frames: ms.length,
    mean: sum(ms) / ms.length,
    p99: sorted[Math.floor(sorted.length * 0.99)] ?? 0,
    max: sorted.at(-1) ?? 0,
    meanUnits: sum(units) / units.length,
    maxUnits: Math.max(...units),
    totalUnits: sum(units),
  }
}

/**
 * The most work of a frame: both hands at their budget and each past it by one look at the thing (a bone against the triangles of the parts in its reach, ~4,500 units at most on
 * these guns). At the ~60 ns a unit measured on the owner's machine under load, 13,000 units are 0.8 ms.
 */
const FRAME_UNITS = 2 * FINGER_WRAP.budget + 2 * 4500
/** A frame's mean work: 0.3 ms at ~60 ns a unit. */
const MEAN_UNITS = 5000
/**
 * The work each reload did when the clock left CI (2026-12-08): all of the reload and its most in a frame, in units. The same code reads the same units on every run, so a
 * reload over its own number did more work: a regression CI catches without a clock. A change that does less lowers the number here; one that does more is a decision, not a fix.
 */
const MEASURED: Readonly<Record<string, Readonly<Record<'first' | 'third', { readonly total: number; readonly max: number }>>>> = {
  // 2026-12-29: the gun drawn from its photo (the pierced shield over the barrel, the rails of the handguard) in place of the plain boxes, 0.2 ms a frame; within FRAME_UNITS and MEAN_UNITS
  fn_m240b: { first: { total: 808146, max: 9693 }, third: { total: 1326900, max: 10522 } },
  glock_17: { first: { total: 257502, max: 3353 }, third: { total: 283828, max: 3821 } }, // the still parts of a handgun are one mesh (`joinParts`, 102 draws to 40): a finger looks at all of it, where it looked at the part in its reach; the worst frame does less and the ms are the same (0.27)
  remington_870: { first: { total: 33975, max: 2769 }, third: { total: 236137, max: 3944 } }, // +42 (2026-12-10): the support hand slides along the pump (6a0699dad)
}

describe('closing the fingers through a reload costs a share of a frame, in either camera', () => {
  it.each([['fn_m240b'], ['glock_17'], ['remington_870']])('%s', (id) => {
    for (const camera of ['first', 'third'] as const) {
      const cost = reloadWrapCost(id, camera)
      console.log(
        `[wrap-cost] ${id} ${camera}: ${cost.frames} frames, mean ${cost.mean.toFixed(3)} ms, p99 ${cost.p99.toFixed(3)} ms, max ${cost.max.toFixed(3)} ms; ` +
          `units mean ${cost.meanUnits.toFixed(0)}, max ${cost.maxUnits}, total ${cost.totalUnits}`,
      )
      expect(cost.frames, `${camera}: the reload ran`).toBeGreaterThan(30)
      expect(cost.maxUnits, `${camera}: the most work of a frame`).toBeLessThanOrEqual(FRAME_UNITS)
      expect(cost.meanUnits, `${camera}: the mean work of a frame`).toBeLessThanOrEqual(MEAN_UNITS)
      const measured = MEASURED[id]?.[camera]
      expect(measured, `${id} ${camera}: a measured count`).toBeDefined()
      expect(cost.totalUnits, `${camera}: the work of the whole reload, against the measured`).toBeLessThanOrEqual(measured?.total ?? 0)
      expect(cost.maxUnits, `${camera}: the most work of a frame, against the measured`).toBeLessThanOrEqual(measured?.max ?? 0)
      if (!JUDGE_MS) continue
      // the clock with room for a loaded machine (a collection of the heap lands in a frame now and then): before, 2.7–7.0 ms on average and 21–110 ms at most
      expect(cost.mean, `${camera}: mean ms`).toBeLessThan(0.6)
      expect(cost.p99, `${camera}: 99th percentile ms`).toBeLessThan(2)
    }
  }, 300000)
})
