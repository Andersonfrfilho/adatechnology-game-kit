import { LONG_GUNS } from '@adatechnology/game-weapons'
import * as THREE from 'three'
import { describe, expect, it, vi } from 'vitest'

import { sightLineOf } from '../src/models/sight-line'
import { buildWeaponModelById } from '../src/models'
import { deepestInGun, scene } from './support/long-gun-scene'

// a case is 18 to 30 s on a runner, and the slow ones take a third longer: past the 30 s of the package
vi.setConfig({ testTimeout: 120_000 })

// Owner, 2026-12-25: the 12 gauge in the new mannequin, the stock in the shoulder, the cheek on it, the hand on the forend, the pump, the rounds one at a time and the kick.
const GUNS = Object.keys(LONG_GUNS)

const cases = GUNS.flatMap((weapon) => (['R', 'L'] as const).flatMap((side) => (['male', 'female'] as const).map((sex) => ({ weapon, side, sex }))))

/** How many times the edges of the strap may meet the skin of the hand in the 23 frames the gun is turned over in: a graze in one of them. */
const THROUGH_HAND = 6

describe('a long gun in the hands', () => {
  it.each(cases)('$weapon $side $sex: the eye is on the line of the sights, the butt in the shoulder and both hands on the gun, level, up and down', ({ weapon, side, sex }) => {
    const { gunner, step, joint, part, aim } = scene(weapon, side, 'third', sex)
    const line = sightLineOf(THREE, buildWeaponModelById(THREE, weapon, { worn: 'separate' })!, {} as never)
    for (const pitch of [0, 0.35, -0.35]) {
      aim(pitch)
      step(60)
      const gunRoot = part('pump').parent!
      const from = gunRoot.localToWorld(new THREE.Vector3(0, line.front.y, 0))
      const way = gunRoot.localToWorld(new THREE.Vector3(1, line.front.y, 0)).sub(from)
      const eye = joint(`eye${side}`)
      const miss = from.clone().addScaledVector(way, eye.clone().sub(from).dot(way)).distanceTo(eye)
      const forward = (id: string): number => (new THREE.Vector3(0, 0, 1).applyQuaternion(gunner.avatar.root.getObjectByName(id)!.getWorldQuaternion(new THREE.Quaternion())).angleTo(way.clone().normalize()) * 180) / Math.PI
      // the head lies to the comb, a little; the eyes look where the barrel points
      expect(forward(`eye${side}`), `the eyes look along the barrel at ${pitch}`).toBeLessThan(6)
      expect(forward('head'), `the head stays near the way of the barrel at ${pitch}`).toBeLessThan(25)
      // the heel of the butt goes into the shoulder, it does not ride over it
      expect(gunRoot.localToWorld(new THREE.Vector3(0, -0.006, 0)).y - joint(`shoulder${side}`).y, `the butt over the shoulder at ${pitch}`).toBeLessThan(pitch > 0 ? 0.06 : 0.045) // aimed up, the muzzle lifts about the grip and the heel with it
      expect(miss, `eye at ${pitch}`).toBeLessThan(0.035)
      const butt = gunRoot.localToWorld(new THREE.Vector3(0, -0.07, 0))
      expect(butt.distanceTo(joint(`shoulder${side}`)), `butt at ${pitch}`).toBeLessThan(0.11)
      for (const hand of ['R', 'L'] as const) expect(gunner.reach![hand].positionError, `${hand} at ${pitch}`).toBeLessThan(0.012)
    }
    gunner.dispose()
  })

  it.each(cases)('$weapon $side $sex: the shells on the belt follow its curve', ({ weapon, side, sex }) => {
    const { gunner } = scene(weapon, side, 'third', sex)
    const root = gunner.avatar.root
    const carrier = root.getObjectByName('shell-carrier')!
    const own = new Set<THREE.Object3D>()
    carrier.traverse((node) => void own.add(node))
    const body: THREE.Mesh[] = []
    root.traverseVisible((node) => void ((node as THREE.Mesh).isMesh && !own.has(node) && body.push(node as THREE.Mesh)))
    const shells = carrier.children.filter((node) => !(node as THREE.Mesh).isMesh)
    // from each shell straight back into the body it is worn on
    const gaps = shells.map((shell) => {
      const at = shell.localToWorld(new THREE.Vector3(0.03, 0, 0))
      const back = new THREE.Vector3(0, 0, -1).applyQuaternion(shell.parent!.getWorldQuaternion(new THREE.Quaternion()).multiply(shell.userData.bend ?? new THREE.Quaternion()))
      return new THREE.Raycaster(at, back, 0, 0.2).intersectObjects(body, false)[0]?.distance ?? 0.2
    })
    const mm = gaps.map((gap) => Math.round(gap * 1000)).join(' ')
    expect(Math.max(...gaps) - Math.min(...gaps), mm).toBeLessThan(0.012)
    gunner.dispose()
  })

  it.each(cases)('$weapon $side $sex: the hand is at the loop when its shell leaves it', ({ weapon, side, sex }) => {
    const { gunner, step, support } = scene(weapon, side, 'third', sex)
    const carrier = gunner.avatar.root.getObjectByName('shell-carrier')!
    // the belt's loops and the bandoliers on the chest
    const shells = [carrier, gunner.avatar.root.getObjectByName('shell-bandolier')!].flatMap((worn) => worn.children.filter((node) => !(node as THREE.Mesh).isMesh))
    /** How far the nearest point of the drawn hand is from the middle of the shell, along its whole length, metres. */
    const clear = (shell: THREE.Object3D): number => {
      const from = shell.localToWorld(new THREE.Vector3(0.005, 0, 0)), to = shell.localToWorld(new THREE.Vector3(0.055, 0, 0))
      const line = new THREE.Line3(from, to), at = new THREE.Vector3(), near = new THREE.Vector3()
      let best = Infinity
      gunner.avatar.root.getObjectByName(`wrist${support}`)!.traverse((node) => {
        const mesh = node as THREE.Mesh
        if (!mesh.isMesh) return
        const points = mesh.geometry.getAttribute('position')
        for (let i = 0; i < points.count; i++) {
          mesh.localToWorld(at.fromBufferAttribute(points, i))
          best = Math.min(best, at.distanceTo(line.closestPointToPoint(at, true, near)))
        }
      })
      return best
    }
    const gaps: number[] = []
    // past the eight of the chest, so that the belt is reached too
    const rounds = 10
    for (let round = 0; round < rounds; round++) {
      gunner.act('reload', 1.5)
      const out = new Set<THREE.Object3D>(shells.filter((shell) => !shell.visible))
      for (let i = 0; i < 90; i++) {
        step()
        const taken = shells.find((shell) => !shell.visible && !out.has(shell))
        if (taken) { out.add(taken); gaps.push(clear(taken)) }
      }
      gunner.loaded('round')
      gunner.loaded('done')
      step(40)
    }
    expect(gaps.length, 'one shell a round').toBe(rounds)
    // a 12 gauge shell is 10 mm from its axis to its skin: a finger on it is within 6 mm of that
    expect(Math.max(...gaps), gaps.map((gap) => Math.round(gap * 1000)).join(' ')).toBeLessThan(0.016)
    gunner.dispose()
  })

  it.each(cases)('$weapon $side $sex: the shell that left the belt is seen in the hand all the way', ({ weapon, side, sex }) => {
    const { gunner, step, joint, model, support } = scene(weapon, side, 'third', sex)
    gunner.act('reload', 1.5)
    const gaps: number[] = []
    for (let i = 0; i < 90; i++) {
      step()
      const held = model().getObjectByName('held-shell')!
      if (held.visible) gaps.push(held.localToWorld(new THREE.Vector3(0.03, 0, 0)).distanceTo(joint(`middleMCP${support}`)))
    }
    expect(gaps.length, 'the shell is carried').toBeGreaterThan(15)
    expect(Math.max(...gaps), `${Math.round(Math.max(...gaps) * 1000)} mm`).toBeLessThan(0.06)
    gunner.dispose()
  })

  it.each(cases)('$weapon $side $sex: no hand inside the gun, at rest nor with the forend back', ({ weapon, side, sex }) => {
    const { gunner, step, model } = scene(weapon, side, 'third', sex)
    const deep = (): string[] => (['R', 'L'] as const).map((hand) => `${hand} ${(deepestInGun(joint0(hand), model()) * 1000).toFixed(0)}`)
    const joint0 = (hand: 'R' | 'L'): THREE.Object3D => gunner.avatar.root.getObjectByName(`wrist${hand}`)!
    const worst = (): number => Math.max(...(['R', 'L'] as const).map((hand) => deepestInGun(joint0(hand), model())))
    expect(worst(), `at rest ${deep()}`).toBeLessThan(0.006)
    // the wrist gets the turn the forend asks of it: short of it, the hand lies askew on the gun
    expect(gunner.reach![side === 'R' ? 'L' : 'R'].angleError).toBeLessThan(0.15)
    gunner.fired(1, false)
    step(16)
    expect(worst(), `forend back ${deep()}`).toBeLessThan(0.006)
    gunner.dispose()
  })

  it.each(cases)('$weapon $side $sex: the forend goes back and forward after a shot and the support hand goes with it', ({ weapon, side, sex }) => {
    const { gunner, step, joint, part, support } = scene(weapon, side, 'third', sex)
    const inPump = (): THREE.Vector3 => part('pump').worldToLocal(joint(`wrist${support}`))
    const rest = part('pump').position.x, held = inPump()
    gunner.fired(1, false)
    let back = 0, off = 0
    for (let i = 0; i < 45; i++) {
      step()
      back = Math.max(back, rest - part('pump').position.x)
      off = Math.max(off, inPump().distanceTo(held))
    }
    expect(back).toBeGreaterThan(0.065)
    expect(off).toBeLessThan(0.015)
    expect(part('pump').position.x).toBeCloseTo(rest, 4)
    gunner.dispose()
  })

  it.each(cases)('$weapon $side $sex: a round goes from the belt to the port and the hand is back on the forend when the reload ends', ({ weapon, side, sex }) => {
    const { gunner, step, joint, part, support } = scene(weapon, side, 'third', sex)
    const inPump = (): THREE.Vector3 => part('pump').worldToLocal(joint(`wrist${support}`))
    const held = inPump()
    for (const action of ['reload', 'reload_empty'] as const) {
      expect(gunner.act(action, 2)).toBe(true)
      let farthest = 0, short = 0
      for (let i = 0; i < 60; i++) {
        step()
        farthest = Math.max(farthest, inPump().distanceTo(held))
        short = Math.max(short, gunner.reach![support as 'L' | 'R'].positionError)
      }
      expect(farthest, `${action} leaves the forend`).toBeGreaterThan(0.2)
      expect(short, `${action} within reach`).toBeLessThan(0.05)
      gunner.loaded('done')
      step(40)
      expect(inPump().distanceTo(held), `${action} back`).toBeLessThan(0.015)
    }
    gunner.dispose()
  })

  it.each(GUNS.flatMap((weapon) => (['R', 'L'] as const).map((side) => ({ weapon, side }))))('$weapon $side: in the first person the barrel runs the way the eye looks', ({ weapon, side }) => {
    const { gunner, part } = scene(weapon, side, 'first')
    const gunRoot = part('pump').parent!
    const way = gunRoot.localToWorld(new THREE.Vector3(1, 0, 0)).sub(gunRoot.localToWorld(new THREE.Vector3()))
    // the body faces half a turn round: it looks down -z
    expect((Math.acos(-way.z / way.length()) * 180) / Math.PI).toBeLessThan(12)
    gunner.dispose()
  })

  it.each(cases)('$weapon $side $sex: the fired shell is drawn where its body is, though the body stands bladed', ({ weapon, side, sex }) => {
    // a physics world that holds every body where it was made: what is drawn has to be there
    const made: number[][] = []
    const world = {
      createBody: (desc: { position: number[] }) => made.push(desc.position) - 1,
      has: () => true,
      readPose: (id: number, out: Float64Array) => void out.set([...made[id]!, 0, 0, 0, 1]),
      readVelocity: (_id: number, out: Float64Array) => void out.fill(0),
      isSleeping: () => false,
      removeBody: () => undefined,
    }
    const { gunner, step, model } = scene(weapon, side, 'third', sex, world)
    const seen = new Set<THREE.Object3D>()
    model().traverseVisible((node) => void seen.add(node))
    gunner.fired(1, false)
    step(30)
    expect(made.length, 'a shell was let go').toBe(1)
    const fresh: THREE.Object3D[] = []
    model().traverseVisible((node) => void (!seen.has(node) && seen.has(node.parent!) && fresh.push(node)))
    expect(fresh.length, 'the shell is drawn').toBe(1)
    const casing = fresh[0]!
    const drawn = casing.getWorldPosition(new THREE.Vector3())
    expect(drawn.distanceTo(new THREE.Vector3(...(made[0] as [number, number, number])))).toBeLessThan(0.01)
    gunner.dispose()
  })

  // Owner, 2026-12-26: "when it has reloaded everything it does not rack the gun"
  it.each(cases)('$weapon $side $sex: run dry, it is racked after the last shell; with one chambered, it is not', ({ weapon, side, sex }) => {
    for (const kind of ['reload_empty', 'reload'] as const) {
      const { gunner, step, part } = scene(weapon, side, 'third', sex)
      const pump = part('pump'), rest = pump.position.x
      let back = 0
      const run = (frames: number): void => {
        for (let i = 0; i < frames; i++) {
          step()
          back = Math.max(back, rest - pump.position.x)
        }
      }
      expect(gunner.act(kind, 3)).toBe(true)
      for (let round = 0; round < 3; round++) {
        run(30)
        gunner.loaded('round')
      }
      expect(back, `${kind}: the forend stays put while the tube is filled`).toBeLessThan(0.005)
      if (kind === 'reload_empty') gunner.loaded('work')
      run(20)
      gunner.loaded('done')
      run(40)
      expect(back > 0.06, `${kind}: stroke ${back.toFixed(3)}`).toBe(kind === 'reload_empty')
      expect(Math.abs(pump.position.x - rest), `${kind}: the forend is forward again`).toBeLessThan(0.002)
      gunner.dispose()
    }
  })
})

// Owner, 2026-12-26: N, Z, F, B and G did nothing with the 870
describe('what else is done with a long gun', () => {
  /** Runs a gesture to its end; what the forend and the gun did on the way. */
  const through = (weapon: string, side: 'R' | 'L', sex: 'male' | 'female', start: (gunner: ReturnType<typeof scene>['gunner']) => boolean) => {
    const { gunner, step, part, joint, model } = scene(weapon, side, 'third', sex)
    const gunRoot = part('pump').parent!, rest = part('pump').position.x
    const muzzle = (): THREE.Vector3 => gunRoot.localToWorld(new THREE.Vector3(0.6, 0, 0))
    const shouldered = gunRoot.localToWorld(new THREE.Vector3())
    expect(start(gunner)).toBe(true)
    let back = 0, moved = 0, short = 0, deep = 0, nearHead = Infinity, landed = false
    for (let i = 0; i < 400 && gunner.gun!.tool.action; i++) {
      step()
      back = Math.max(back, rest - part('pump').position.x)
      moved = Math.max(moved, gunRoot.localToWorld(new THREE.Vector3()).distanceTo(shouldered))
      short = Math.max(short, gunner.reach!.R.positionError, gunner.reach!.L.positionError)
      // shouldered the cheek is on the stock: what counts is the gun off the shoulder
      if (gunRoot.localToWorld(new THREE.Vector3()).distanceTo(shouldered) > 0.08) nearHead = Math.min(nearHead, new THREE.Line3(gunRoot.localToWorld(new THREE.Vector3(-0.3, 0, 0)), muzzle()).closestPointToPoint(joint('head'), true, new THREE.Vector3()).distanceTo(joint('head')))
      if (i % 12 === 0) for (const hand of ['R', 'L'] as const) deep = Math.max(deep, deepestInGun(gunner.avatar.root.getObjectByName(`wrist${hand}`)!, model()))
      landed ||= gunner.gun!.tool.landed === true
    }
    expect(gunner.gun!.tool.action, 'it ends').toBeNull()
    step(10)
    const home = gunRoot.localToWorld(new THREE.Vector3()).distanceTo(shouldered)
    expect(home, 'back in the shoulder').toBeLessThan(0.01)
    expect(Math.abs(part('pump').position.x - rest), 'the forend is forward again').toBeLessThan(0.002)
    expect(deep, `a hand ${Math.round(deep * 1000)} mm in the gun`).toBeLessThan(0.008)
    expect(short, `a hand ${Math.round(short * 1000)} mm off its place`).toBeLessThan(0.03)
    expect(nearHead, 'the gun stays clear of the head').toBeGreaterThan(0.11)
    gunner.dispose()
    return { back, moved, landed }
  }

  it.each(cases)('$weapon $side $sex: looked over, the gun leaves the shoulder and comes back', ({ weapon, side, sex }) => {
    const { back, moved } = through(weapon, side, sex, (gunner) => gunner.act('inspect'))
    expect(moved).toBeGreaterThan(0.08)
    expect(back).toBeLessThan(0.002)
  })

  it.each(cases)('$weapon $side $sex: checked, the forend eases back by the share of the contract', ({ weapon, side, sex }) => {
    const { back } = through(weapon, side, sex, (gunner) => gunner.act('check'))
    expect(back).toBeCloseTo(0.075 * LONG_GUNS[weapon]!.check.open, 3)
  })

  it.each(cases)('$weapon $side $sex: racked by hand, the forend goes all the way', ({ weapon, side, sex }) => {
    const { back } = through(weapon, side, sex, (gunner) => gunner.act('rack'))
    expect(back).toBeCloseTo(0.075, 3)
  })

  it.each(cases)('$weapon $side $sex: the blow with the butt lands', ({ weapon, side, sex }) => {
    const { landed, moved } = through(weapon, side, sex, (gunner) => gunner.whip(null))
    expect(landed).toBe(true)
    expect(moved).toBeGreaterThan(0.2)
  })

  it.each(cases)('$weapon $side $sex: the safety is set and taken off by the finger', ({ weapon, side, sex }) => {
    const { gunner, step } = scene(weapon, side, 'third', sex)
    for (const [action, safe] of [['safety_on', true], ['safety_off', false]] as const) {
      expect(gunner.act(action)).toBe(true)
      step(60)
      expect(gunner.gun!.tool.safe).toBe(safe)
      expect(gunner.gun!.tool.action).toBeNull()
    }
    gunner.dispose()
  })

  it.each(cases)('$weapon $side $sex: a shot or a reload gives a gesture up, and what it has no action for is said', ({ weapon, side, sex }) => {
    const { gunner, step } = scene(weapon, side, 'third', sex)
    expect(gunner.act('inspect')).toBe(true)
    step(30)
    expect(gunner.act('reload', 1.5)).toBe(true)
    step(30)
    expect(gunner.gun!.tool.action).toBe('reload')
    for (const key of ['hammer', 'one_hand']) expect(gunner.gun!.tool.offers?.(key), key).toBe(false)
    for (const key of ['inspect', 'check', 'rack', 'whip']) expect(gunner.gun!.tool.offers?.(key), key).toBe(true)
    gunner.dispose()
  })

  // the strap hangs across the hand on the fore-end as the gun turns over in it: it went through the palm, 5 to 10 of its edges in every frame
  it.each(cases)('$weapon $side $sex: the loose strap goes round the support hand as the gun is turned over, not through it', ({ weapon, side, sex }) => {
    const { gunner, step, model, support } = scene(weapon, side, 'third', sex)
    expect(gunner.act('inspect')).toBe(true)
    step(95)
    const skin: THREE.Mesh[] = []
    gunner.avatar.root.getObjectByName(`wrist${support}`)!.traverse((node) => void ((node as THREE.Mesh).isMesh && node.visible && skin.push(node as THREE.Mesh)))
    const strap = model().getObjectByName('long-gun-strap') as THREE.Mesh, edges = strap.geometry.getAttribute('position')
    const ray = new THREE.Raycaster(), from = new THREE.Vector3(), way = new THREE.Vector3()
    let through = 0
    for (let frame = 0; frame < 23; frame++) {
      step()
      for (let i = 0; i + 2 < edges.count; i++) {
        strap.localToWorld(from.fromBufferAttribute(edges, i))
        strap.localToWorld(way.fromBufferAttribute(edges, i + 2)).sub(from)
        ray.far = way.length()
        ray.set(from, way.normalize())
        through += ray.intersectObjects(skin, false).length
      }
    }
    expect(through).toBeLessThan(THROUGH_HAND)
    gunner.dispose()
  })
})
