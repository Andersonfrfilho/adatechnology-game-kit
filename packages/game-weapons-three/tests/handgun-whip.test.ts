import { MANNEQUIN_WHIP, createMannequinGunner } from '@adatechnology/game-characters-three/testing'
import type { GunnerGun } from '@adatechnology/game-characters-three/testing'
import { HANDGUNS, WEAPONS, WHIP_REGIONS, whipOf } from '@adatechnology/game-weapons'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createBodyGuns } from '../src/fx/body-guns'

// Owner, 2026-12-25: "add a coronhada nas pistolas", on the region of the body the aim is on.
const FRAME = 1 / 60
const MENU = Object.keys(HANDGUNS).filter((id) => !WEAPONS.find((def) => def.id === id)?.offMenu)
/** Where a man standing 0.6 m ahead is hit, metres of the world ahead of the feet: [to the body's left, up, ahead]. */
const PLACES = { head: [0, 1.62, 0.52], chest: [0, 1.32, 0.48], ribs: [-0.12, 1.2, 0.5], stomach: [0, 1.08, 0.48] } as const

const scene = (weapon: string, side: 'R' | 'L', cameraMode: 'first' | 'third', more: { readonly pitch?: number; readonly pair?: boolean; readonly sex?: 'male' | 'female' } = {}) => {
  const guns = createBodyGuns()
  const camera = new THREE.PerspectiveCamera()
  const landed: { readonly energy: number }[] = []
  const pitch = more.pitch ?? 0
  const gunner = createMannequinGunner({
    THREE,
    guns: { create: (request) => guns.create(request as Parameters<typeof guns.create>[0]) as unknown as GunnerGun, show: () => undefined, finishesOf: guns.finishesOf, aim: () => 0 },
    player: () => ({ pitch, yaw: Math.PI, cameraMode, running: false, speed: 0, position: [0, 0, 0] }) as never,
    camera,
    side,
    onWhip: (blow) => landed.push({ energy: blow.energy }),
    settings: { sex: more.sex ?? 'male', holster: 'waist', pouch: 'waist', vest: false, supportGrip: 'wrap', finishes: {} },
  })
  gunner.hold(weapon)
  if (more.pair) gunner.pair(weapon)
  const { root } = gunner.avatar
  const step = (speed = 0): void => {
    gunner.update(FRAME, false)
    gunner.avatar.update(FRAME, { speed, running: false, crouch: false, down: false, pitch })
    root.updateMatrixWorld(true)
    gunner.avatar.eye(camera.position)
    camera.updateMatrixWorld(true)
  }
  const box = new THREE.Box3(), spot = new THREE.Vector3()
  /** The nearest the drawn gun is to a point, metres. */
  const nearest = (at: THREE.Vector3): number => {
    let least = Infinity
    gunner.gun!.tool.model.traverseVisible((object) => {
      const mesh = object as THREE.Mesh
      if (!mesh.isMesh || box.setFromObject(mesh).distanceToPoint(at) >= least) return
      const spots = mesh.geometry.getAttribute('position')
      for (let i = 0; i < spots.count; i++) least = Math.min(least, spot.fromBufferAttribute(spots as THREE.BufferAttribute, i).applyMatrix4(mesh.matrixWorld).distanceTo(at))
    })
    return least
  }
  for (let i = 0; i < 40; i++) step()
  return { gunner, step, nearest, landed, joint: (id: string) => gunner.avatar.mannequin.nodes.get(id)!.getWorldPosition(new THREE.Vector3()) }
}

/** The butt at its landing is this near the point it goes to, metres. */
const ON_POINT = 0.02
/** The most the working hand is off the grip on the way, metres, and turned from it, radians. */
const HAND_OFF = 0.012
const TURNED = 0.25

describe('the blow with the butt of a handgun', () => {
  it.each(MENU.flatMap((weapon) => (['R', 'L'] as const).map((side) => ({ weapon, side }))))('$weapon, $side: the butt lands on the region, in both cameras, and the hands take the gun again', ({ weapon, side }) => {
    for (const mode of ['first', 'third'] as const) {
      const { gunner, step, nearest, landed } = scene(weapon, side, mode)
      for (const [name, [x, y, z]] of Object.entries(PLACES)) {
        const label = `${mode} ${name}`, at = new THREE.Vector3(x, y, z)
        landed.length = 0
        expect(gunner.whip((point) => point.copy(at)), label).toBe(true)
        expect(gunner.whip(null), 'one at a time').toBe(false)
        let off = 0, turned = 0, onPoint = Infinity, frames = 0, when = ''
        while (gunner.gun!.tool.action === 'whip' && frames < 120) {
          step()
          frames++
          const hand = gunner.reach![side]
          off = Math.max(off, hand.positionError)
          if (hand.angleError > turned) [turned, when] = [hand.angleError, `frame ${frames}`]
          if (landed.length > 0 && onPoint === Infinity) onPoint = nearest(at)
        }
        expect(landed, label).toHaveLength(1)
        expect(landed[0]!.energy).toBeCloseTo(whipOf(WEAPONS.find(({ id }) => id === weapon)!)!.energy)
        expect(onPoint, label).toBeLessThan(ON_POINT)
        expect(off, label).toBeLessThan(HAND_OFF)
        expect(turned, `${label} ${when}`).toBeLessThan(TURNED)
        for (let i = 0; i < 20; i++) step()
        for (const hand of ['R', 'L'] as const) expect(gunner.reach![hand].positionError, `${label}: ${hand} back on it`).toBeLessThan(HAND_OFF)
      }
      gunner.dispose()
    }
  })

  // the review of 2026-12-25: to the head the hand went ahead and hardly came down, at half its speed, and with nobody there it stopped dead in the air
  it.each(['R', 'L'] as const)('%s: the butt comes at the speed of the contract wherever it lands, and with nobody there it slows down on its way', (side) => {
    const { gunner, step } = scene('glock_17', side, 'third')
    const spot = new THREE.Vector3()
    for (const [name, at] of [...Object.entries(PLACES), ['nobody', null] as const]) {
      const speeds: number[] = [], heights: number[] = []
      let butt: { mesh: THREE.Mesh; index: number } | null = null
      const place = (): THREE.Vector3 => spot.fromBufferAttribute(butt!.mesh.geometry.getAttribute('position') as THREE.BufferAttribute, butt!.index).applyMatrix4(butt!.mesh.matrixWorld)
      // the first blow finds the point of the gun that lands, the second follows it
      for (const pass of [0, 1]) {
        gunner.whip(at && ((point) => point.set(at[0], at[1], at[2])))
        let landed = -1, last: THREE.Vector3 | null = null
        for (let i = 0; i < 70; i++) {
          step()
          if (gunner.gun!.tool.landed) landed = i
          if (pass === 0 && landed === i) {
            let least = Infinity
            const goal = at ? new THREE.Vector3(at[0], at[1], at[2]) : gunner.gun!.tool.model.localToWorld(new THREE.Vector3(0, -1, 0))
            gunner.gun!.tool.model.traverseVisible((object) => {
              const mesh = object as THREE.Mesh
              if (!mesh.isMesh) return
              const spots = mesh.geometry.getAttribute('position') as THREE.BufferAttribute
              for (let k = 0; k < spots.count; k++) {
                const far = spot.fromBufferAttribute(spots, k).applyMatrix4(mesh.matrixWorld).distanceTo(goal)
                if (far < least) [least, butt] = [far, { mesh, index: k }]
              }
            })
          }
          if (pass === 1) {
            const now = place().clone()
            speeds.push(last ? now.distanceTo(last) / FRAME : 0)
            heights.push(now.y)
            last = now
          }
        }
      }
      const { speed, lands } = whipOf(WEAPONS.find(({ id }) => id === 'glock_17')!)!, hit = Math.round(lands / FRAME)
      if (process.env.WHIP) console.log('S', side, name, speeds.slice(hit - 9, hit + 8).map((v) => v.toFixed(1)).join(' '), '| y', heights.slice(hit - 9, hit + 1).map((v) => v.toFixed(2)).join(' '))
      expect(Math.max(...speeds.slice(hit - 5, hit + 1)), name).toBeGreaterThan(speed * 0.75)
      if (name === 'head') expect(Math.max(...heights.slice(hit - 9, hit)) - heights[hit]!, 'it comes down').toBeGreaterThan(0.08)
      if (!at) for (let i = hit - 1; i < hit + 12; i++) expect(Math.abs(speeds[i]! - speeds[i + 1]!), `frame ${i - hit}`).toBeLessThan(speed * 0.45)
    }
    gunner.dispose()
  })

  it('the body aims it at the regions of the contract', () => expect(MANNEQUIN_WHIP.regions).toEqual(WHIP_REGIONS))

  it('one of a pair strikes and the other hand keeps its own gun', () => {
    const { gunner, step, landed } = scene('glock_17', 'R', 'third', { pair: true })
    expect(gunner.whip(null, true)).toBe(true)
    let off = 0
    while (gunner.offGun!.tool.action === 'whip') {
      step()
      for (const hand of ['R', 'L'] as const) off = Math.max(off, gunner.reach![hand].positionError)
    }
    expect(landed).toHaveLength(1)
    expect(gunner.gun!.tool.action).toBeNull()
    expect(off).toBeLessThan(HAND_OFF)
    gunner.dispose()
  })

  it('the trunk goes into it, the working shoulder ahead, and the feet stay where they are', () => {
    for (const side of ['R', 'L'] as const) {
      const { gunner, step, joint } = scene('glock_17', side, 'third')
      const ahead = (): number => joint(`shoulder${side}`).z - joint(`shoulder${side === 'R' ? 'L' : 'R'}`).z
      const before = ahead(), foot = joint(`ankle${side}`), head = joint('head').z
      gunner.whip(null)
      const { lands } = gunner.gun!.tool.whip!
      let least = Infinity
      for (let t = 0; t < lands + FRAME; t += FRAME) {
        step()
        least = Math.min(least, ahead())
        if (process.env.WHIP) console.log('T', side, t.toFixed(2), (ahead() - before).toFixed(3), JSON.stringify(gunner.gun!.tool.trunk), (joint('head').z - head).toFixed(3))
      }
      expect(least, `${side}: wound back first`).toBeLessThan(before - 0.02)
      expect(ahead(), `${side}: and round with the blow`).toBeGreaterThan(before + 0.04)
      expect(joint('head').z, `${side}: the weight goes into it`).toBeGreaterThan(head + 0.05)
      expect(joint(`ankle${side}`).distanceTo(foot)).toBeLessThan(0.01)
      gunner.dispose()
    }
  })

  // seen in the prints of 2026-12-25: back at the aim both arms went through whoever had just been struck; then, for one build, the arm swung out behind the back
  it.each(['R', 'L'] as const)('%s: one blow after another, the arms and the gun stay before the body and out of who is struck', (side) => {
    for (const mode of ['first', 'third'] as const) {
      const { gunner, step, joint } = scene('beretta_92fs', side, mode)
      const other = side === 'R' ? 'L' : 'R'
      const box = new THREE.Box3()
      for (const [name, [x, y, z]] of [...Object.entries(PLACES), ...Object.entries(PLACES)]) {
        const label = `${mode} ${name}`
        gunner.whip((point) => point.set(x, y, z))
        let hasLanded = false
        for (let i = 0; i < 90; i++) {
          step()
          hasLanded ||= gunner.gun!.tool.landed === true
          expect(joint(`wrist${side}`).z, `${label} ${i}: the hand is not behind the shoulders`).toBeGreaterThan(Math.min(joint('shoulderR').z, joint('shoulderL').z) - 0.02)
          if (!hasLanded || i < 30) continue
          expect(box.setFromObject(gunner.gun!.tool.model, true).max.z, `${label} ${i}: the gun in the body struck`).toBeLessThan(z + 0.03)
          expect(joint(`wrist${other}`).z, `${label} ${i}: the other hand in it`).toBeLessThan(z)
        }
        expect(hasLanded, label).toBe(true)
      }
      gunner.dispose()
    }
  })

  it('lying on the elbows there is none', () => {
    const { gunner, step } = scene('glock_17', 'R', 'third')
    gunner.lying = true
    for (let i = 0; i < 60; i++) step()
    expect(gunner.whip(null)).toBe(false)
    gunner.dispose()
  })
})
