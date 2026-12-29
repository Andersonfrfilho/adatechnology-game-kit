import { createMannequinGunner } from '@adatechnology/game-characters-three/testing'
import type { GunnerGun } from '@adatechnology/game-characters-three/testing'
import { LONG_GUNS } from '@adatechnology/game-weapons'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createBodyGuns } from '../src/fx/body-guns'
import { sightLineOf } from '../src/models/sight-line'
import { buildWeaponModelById } from '../src/models'

// Owner, 2026-12-25: the 12 gauge in the new mannequin, the stock in the shoulder, the cheek on it, the hand on the forend, the pump, the rounds one at a time and the kick.
const FRAME = 1 / 60
const GUNS = Object.keys(LONG_GUNS)

const scene = (weapon: string, side: 'R' | 'L', cameraMode: 'first' | 'third', sex: 'male' | 'female' = 'male', loose?: unknown) => {
  const guns = createBodyGuns()
  if (loose) guns.lend({ loose, audio: () => null, aim: () => 0, surface: () => undefined } as never)
  const camera = new THREE.PerspectiveCamera()
  let pitch = 0
  const goes = { speed: 0, crouch: false }
  const gunner = createMannequinGunner({
    THREE,
    guns: { create: (request) => guns.create(request as Parameters<typeof guns.create>[0]) as unknown as GunnerGun, show: () => undefined, finishesOf: guns.finishesOf, aim: () => 0 },
    player: () => ({ pitch, yaw: 0, cameraMode, running: false, speed: 0, position: gunner.avatar.root.position.toArray() }) as never,
    camera,
    side,
    settings: { sex, holster: 'waist', pouch: 'waist', vest: false, supportGrip: 'wrap', finishes: {} },
  })
  gunner.hold(weapon)
  const { root } = gunner.avatar
  root.rotation.y = Math.PI
  const step = (frames = 1): void => {
    for (let i = 0; i < frames; i++) {
      gunner.update(FRAME, false)
      // the room gives the body the aim's yaw every frame: the gun's blade is taken from it
      root.rotation.y = Math.PI
      gunner.avatar.update(FRAME, { ...goes, running: false, down: false, pitch })
      root.updateMatrixWorld(true)
      gunner.avatar.eye(camera.position)
      camera.updateMatrixWorld(true)
    }
  }
  const joint = (id: string): THREE.Vector3 => root.getObjectByName(id)!.getWorldPosition(new THREE.Vector3())
  const model = (): THREE.Object3D => gunner.gun!.tool.model
  const part = (name: 'pump'): THREE.Object3D => (gunner.gun!.tool as unknown as { parts: Record<string, THREE.Object3D> }).parts[name]!
  const support = side === 'R' ? 'L' : 'R'
  step(90)
  return { gunner, step, joint, model, part, support, aim: (to: number) => { pitch = to }, goes, side }
}

/** How far the deepest point of a drawn hand is inside a drawn part of the gun, metres: along six rays, the nearest way out. */
const deepestInGun = (hand: THREE.Object3D, gun: THREE.Object3D): number => {
  const solids: THREE.Mesh[] = []
  gun.traverseVisible((node) => void ((node as THREE.Mesh).isMesh && solids.push(node as THREE.Mesh)))
  const boxes = solids.map((mesh) => new THREE.Box3().setFromObject(mesh))
  const sides = solids.map((mesh) => { const material = mesh.material as THREE.Material, side = material.side; return () => { material.side = side } })
  for (const mesh of solids) (mesh.material as THREE.Material).side = THREE.DoubleSide
  const ways = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].map((way) => new THREE.Vector3(...(way as [number, number, number])))
  const ray = new THREE.Raycaster()
  const at = new THREE.Vector3()
  let deepest = 0
  hand.traverse((node) => {
    const mesh = node as THREE.Mesh
    if (!mesh.isMesh || !mesh.visible) return
    const points = mesh.geometry.getAttribute('position')
    for (let i = 0; i < points.count; i += 3) {
      mesh.localToWorld(at.fromBufferAttribute(points, i))
      solids.forEach((solid, n) => {
        if (!boxes[n]!.containsPoint(at)) return
        // inside a closed part a ray meets the surface an odd number of times
        let odd = 0, nearest = Infinity
        for (const way of ways) {
          ray.set(at, way)
          const hits = ray.intersectObject(solid, false).filter((hit, k, all) => k === 0 || hit.distance - all[k - 1]!.distance > 1e-6)
          if (hits.length % 2 === 1) odd++
          if (hits[0]) nearest = Math.min(nearest, hits[0].distance)
        }
        if (odd >= 4) deepest = Math.max(deepest, nearest)
      })
    }
  })
  for (const restore of sides) restore()
  return deepest
}

const cases = GUNS.flatMap((weapon) => (['R', 'L'] as const).flatMap((side) => (['male', 'female'] as const).map((sex) => ({ weapon, side, sex }))))

/** How much the support elbow is bent at the least, degrees, 0 a straight arm: a choice of this kit (the sources say "bent, under the gun", with no number), just under what the shorter body reaches. */
const ELBOW_BENT = 35
/** How far the support elbow hangs under the line from its shoulder to its wrist, metres. */
const ELBOW_UNDER = 0.05
/** How far the working eye may be from the line of the sights with the cheek on the comb, metres: it looks over the bead by `LONG_GUN_STANCE.eyeAbove`, and the breath. */
const EYE_ON_LINE = 0.012

describe('a shotgun in the shoulder: the support arm bent under it and the eye at the sights', () => {
  const parts = [{ id: 'weapon_light', mount: 'rail_bottom' }, { id: 'red_dot', mount: 'rail_top' }]
  const bodies = (['R', 'L'] as const).flatMap((side) => (['male', 'female'] as const).flatMap((sex) => (['third', 'first'] as const).flatMap((view) => [false, true].map((worn) => ({ side, sex, view, worn })))))
  it.each(bodies)('$side $sex, $view person, light and dot $worn', ({ side, sex, view, worn }) => {
    const { gunner, step, joint, part, support, aim } = scene('remington_870', side, view, sex)
    if (worn) {
      gunner.fitted(parts as never)
      step(30)
    }
    const root = part('pump').parent!
    const line = sightLineOf(THREE, { root, parts: (gunner.gun!.tool as unknown as { parts: object }).parts } as never)
    for (const pitch of [0, 0.35, -0.35]) {
      aim(pitch)
      step(60)
      const shoulder = joint(`shoulder${support}`), elbow = joint(`elbow${support}`), wrist = joint(`wrist${support}`)
      const bent = 180 - (shoulder.clone().sub(elbow).angleTo(wrist.clone().sub(elbow)) * 180) / Math.PI
      expect(bent, `the support elbow at ${pitch}`).toBeGreaterThan(ELBOW_BENT)
      expect((shoulder.y + wrist.y) / 2 - elbow.y, `the elbow under the arm at ${pitch}`).toBeGreaterThan(ELBOW_UNDER)
      // from its own eyes the head comes to the sights only as they are aimed (`long-gun-in-body.test.ts`)
      if (view === 'first') continue
      const from = root.localToWorld(new THREE.Vector3(0, line.front.y, line.front.z)), way = root.localToWorld(new THREE.Vector3(1, line.front.y, line.front.z)).sub(from).normalize()
      const eye = joint(`eye${side}`).sub(from)
      expect(eye.addScaledVector(way, -eye.dot(way)).length(), `the eye off the sights at ${pitch}`).toBeLessThan(EYE_ON_LINE)
    }
    gunner.dispose()
  })
})

/**
 * The head over the comb, degrees: tipped on its side and turned off the barrel. The sources give no number ("held level, not tipped to the side, and forward": NRA Women, "Fixing Fundamentals: Head
 * Position for Any Firearm Platform"); these are this kit's.
 */
const HEAD_TIPPED = 15
const HEAD_OFF_BARREL = 30
/** The rise of the shoulder the butt is in, degrees of the clavicle: a shoulder up at the ear is the gun held too low for the head. */
const SHOULDER_UP = 15

describe('a shotgun in the shoulder: the gun comes up to the head, the head does not lie down on it', () => {
  const bodies = (['R', 'L'] as const).flatMap((side) => (['male', 'female'] as const).map((sex) => ({ side, sex })))
  it.each(bodies)('$side $sex: standing, walking, on the knee, on the heel and walking crouched', ({ side, sex }) => {
    const { gunner, step, part, aim, goes } = scene('remington_870', side, 'third', sex)
    const turned = (id: string): THREE.Quaternion => gunner.avatar.root.getObjectByName(id)!.getWorldQuaternion(new THREE.Quaternion())
    const degrees = (sine: number): number => (Math.asin(sine) * 180) / Math.PI
    const look = (what: string): void => {
      const head = turned('head')
      const tipped = degrees(new THREE.Vector3(1, 0, 0).applyQuaternion(head).y)
      const way = new THREE.Vector3(1, 0, 0).applyQuaternion(part('pump').parent!.getWorldQuaternion(new THREE.Quaternion()))
      expect(Math.abs(tipped), `the head tipped on its side, ${what}`).toBeLessThan(HEAD_TIPPED)
      expect((new THREE.Vector3(0, 0, 1).applyQuaternion(head).angleTo(way) * 180) / Math.PI, `the face off the barrel, ${what}`).toBeLessThan(HEAD_OFF_BARREL)
      const clavicle = new THREE.Vector3(side === 'R' ? -1 : 1, 0, 0).applyQuaternion(turned('thoracic').invert().multiply(turned(`clavicle${side}`)))
      expect(degrees(clavicle.y), `the shoulder up, ${what}`).toBeLessThan(SHOULDER_UP)
    }
    const lookOn = (what: string): void => {
      for (let i = 0; i < 5; i++) {
        step(9)
        look(what)
      }
    }
    for (const pitch of [0, 0.35, -0.35]) {
      aim(pitch)
      step(60)
      look(`standing, aimed ${pitch}`)
    }
    aim(0)
    goes.speed = 1.4
    step(40)
    lookOn('walking')
    Object.assign(goes, { speed: 0, crouch: true })
    step(110)
    look('on the knee')
    gunner.low = true
    step(90)
    look('on the heel')
    gunner.low = false
    goes.speed = 0.8
    step(100)
    lookOn('walking crouched')
    gunner.dispose()
  })
})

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
})
