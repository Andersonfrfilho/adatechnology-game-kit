import { createMannequinGunner } from '@adatechnology/game-characters-three/testing'
import type { GunnerGun } from '@adatechnology/game-characters-three/testing'
import * as THREE from 'three'
import { describe, expect, it, vi } from 'vitest'

import { createBodyGuns } from '../src/fx/body-guns'
import { pointsInBody, strapPoints } from './support/strap-in-body'
import { wornInBody } from './support/worn-in-body'

// a gun put away is 16 s on a runner, and the slow ones take twice as long: past the 30 s of the package
vi.setConfig({ testTimeout: 90_000 })

// Owner, 2026-12-26: the bandoliers on the chest went under the skin of the shoulders and ended in stumps, instead of going over them and down the back.
const FRAME = 1 / 60

const scene = (side: 'R' | 'L', sex: 'male' | 'female', worn: { vest: boolean; holster: 'waist' | 'chest'; pouch: 'waist' | 'chest' } = { vest: false, holster: 'waist', pouch: 'waist' }) => {
  const guns = createBodyGuns()
  const camera = new THREE.PerspectiveCamera()
  const state = { pitch: 0, speed: 0, crouch: false }
  const gunner = createMannequinGunner({
    THREE,
    guns: { create: (request) => guns.create(request as Parameters<typeof guns.create>[0]) as unknown as GunnerGun, show: () => undefined, finishesOf: guns.finishesOf, aim: () => 0, handguns: guns.handguns },
    player: () => ({ pitch: state.pitch, yaw: 0, cameraMode: 'third', running: state.speed > 3, speed: state.speed, position: gunner.avatar.root.position.toArray() }) as never,
    camera,
    side,
    settings: { sex, ...worn, supportGrip: 'wrap', finishes: {} },
  })
  const { root } = gunner.avatar
  const step = (frames = 1): void => {
    for (let i = 0; i < frames; i++) {
      gunner.update(FRAME, false)
      root.rotation.y = Math.PI
      gunner.avatar.update(FRAME, { speed: state.speed, running: state.speed > 3, crouch: state.crouch, down: false, pitch: state.pitch })
      root.updateMatrixWorld(true)
    }
  }
  gunner.hold('remington_870')
  step(90)
  return { gunner, root, step, state }
}

const strapsOf = (root: THREE.Object3D): Record<string, THREE.Mesh[]> => {
  const out: Record<string, THREE.Mesh[]> = { bandolier: [], sling: [], belt: [] }
  root.traverseVisible((node) => {
    if (node.name === 'bandolier-strap') out.bandolier!.push(node as THREE.Mesh)
    if (node.name === 'long-gun-strap') out.sling!.push(node as THREE.Mesh)
    if (node.name === 'shell-carrier') out.belt!.push(...(node.children.filter((child) => (child as THREE.Mesh).isMesh) as THREE.Mesh[]))
  })
  return out
}

/** Under the armpit the strap goes between the arm and the flank. */
const underArmOf = (root: THREE.Object3D): ((at: THREE.Vector3) => boolean) => {
  const chest = root.getObjectByName('thoracic')!
  const armpit = chest.worldToLocal(root.getObjectByName('shoulderL')!.getWorldPosition(new THREE.Vector3())).y - 0.07
  return (at) => chest.worldToLocal(at.clone()).y < armpit
}

/** How far the nearest point of the drawn hand is from the middle of the shell, along its length, metres. */
const handTo = (hand: THREE.Object3D, shell: THREE.Object3D): number => {
  const line = new THREE.Line3(shell.localToWorld(new THREE.Vector3(0.005, 0, 0)), shell.localToWorld(new THREE.Vector3(0.055, 0, 0)))
  const at = new THREE.Vector3(), near = new THREE.Vector3()
  let best = Infinity
  hand.traverse((node) => {
    const mesh = node as THREE.Mesh
    if (!mesh.isMesh) return
    const points = mesh.geometry.getAttribute('position')
    for (let i = 0; i < points.count; i++) best = Math.min(best, mesh.localToWorld(at.fromBufferAttribute(points, i)).distanceTo(line.closestPointToPoint(at, true, near)))
  })
  return best
}

type Scene = ReturnType<typeof scene>
const POSES: Record<string, (on: Scene, look: () => Promise<void>) => Promise<void>> = {
  standing: async (_, look) => look(),
  aimingUp: async ({ state, step }, look) => { state.pitch = 0.7; step(60); await look() },
  aimingDown: async ({ state, step }, look) => { state.pitch = -0.7; step(60); await look() },
  running: async ({ state, step }, look) => { state.speed = 4; for (let i = 0; i < 3; i++) { step(17); await look() } },
  crouched: async ({ state, step }, look) => { state.crouch = true; step(120); await look() },
  stowing: async ({ gunner, step }, look) => {
    for (let way = 0; way < 2; way++) {
      gunner.toggle('main')
      for (let i = 0; i < 6; i++) { step(11); await look() }
      step(30)
      await look()
    }
  },
  lying: async ({ gunner, step }, look) => {
    gunner.lying = true
    for (let i = 0; i < 5; i++) { step(48); await look() }
  },
}

const cases = (['male', 'female'] as const).flatMap((sex) => (['R', 'L'] as const).flatMap((side) => Object.keys(POSES).map((pose) => ({ sex, side, pose }))))

describe('the straps on a body with a long gun', () => {
  it.each(cases)('$sex $side $pose: no strap under the skin', async ({ sex, side, pose }) => {
    const on = scene(side, sex)
    const worst: Record<string, { count: number; depth: number; parts: Record<string, number> }> = {}
    const below = underArmOf(on.root)
    // under the armpit the strap goes between the arm and the flank: the arm lies on it
    const underArm = (at: THREE.Vector3, part: string): boolean => part.startsWith('skin:upperArm') && below(at)
    await POSES[pose]!(on, async () => {
      for (const [name, meshes] of Object.entries(strapsOf(on.root))) {
        let points = meshes.flatMap(strapPoints)
        // the sling's ends are on the gun: on the way to the back the gun itself brushes the arm (long-gun-sling.test.ts)
        if (name === 'sling' && pose === 'stowing') {
          const ends = meshes[0]!.parent!.children.filter((node) => node !== meshes[0]).map((node) => node.getWorldPosition(new THREE.Vector3()))
          points = points.filter((at) => ends.every((end) => end.distanceTo(at) > 0.07))
        }
        const found = pointsInBody(on.root, points, underArm)
        if (!worst[name] || found.depth > worst[name]!.depth) worst[name] = found
      }
      await new Promise((resolve) => setImmediate(resolve))
    })
    const said = Object.entries(worst).map(([name, { count, depth, parts }]) => `${name} ${count} ${(depth * 1000).toFixed(0)}mm ${JSON.stringify(parts)}`).join(' | ')
    console.log('straps', sex, side, pose, said)
    for (const [name, { count, depth }] of Object.entries(worst)) {
      // what is left over (2026-12-26): a face or two of a band cutting a corner of the trunk, and the belt's lower edge in the fold of the hips looked down
      if (name === 'belt' && pose === 'aimingDown') expect(depth, said).toBeLessThan(0.015)
      // folded over its knees or lain, the belt rides on the skin of the fold: its edge only, along the way out of the trunk (it was 73 mm in)
      else if (name === 'belt' && (pose === 'crouched' || pose === 'lying')) expect(depth, said).toBeLessThan(0.018)
      else if (name === 'bandolier' && count > 0) {
        expect(count, said).toBeLessThanOrEqual(2)
        expect(depth, said).toBeLessThan(0.008)
      } else expect(count, `${name}: ${said}`).toBe(0)
    }
    on.gunner.dispose()
  })

  it.each((['male', 'female'] as const).flatMap((sex) => (['R', 'L'] as const).map((side) => ({ sex, side }))))('$sex $side: each bandolier is one band over a shoulder, down the back and round the flank', ({ sex, side }) => {
    const on = scene(side, sex)
    const chest = on.root.getObjectByName('thoracic')!
    const bands = strapsOf(on.root).bandolier!
    expect(bands).toHaveLength(2)
    const shoulders = bands.map((band) => {
      const position = band.geometry.getAttribute('position')
      // three corners a row, the middle one the line of the band
      const line = Array.from({ length: position.count / 3 }, (_, i) => chest.worldToLocal(band.localToWorld(new THREE.Vector3().fromBufferAttribute(position, i * 3 + 1))))
      expect(line[0]!.distanceTo(line[line.length - 1]!), 'no ends').toBeLessThan(0.02)
      expect(Math.max(...line.slice(1).map((at, i) => at.distanceTo(line[i]!))), 'no gap').toBeLessThan(0.07)
      const top = Math.max(...line.map((at) => at.y))
      const roof = line.filter((at) => at.y > top - 0.05)
      expect(Math.min(...roof.map((at) => at.z)), 'behind the shoulder').toBeLessThan(-0.03)
      expect(Math.max(...roof.map((at) => at.z)), 'before the shoulder').toBeGreaterThan(0.03)
      return Math.sign(roof.reduce((sum, at) => sum + at.x, 0))
    })
    expect(shoulders[0]! * shoulders[1]!, 'one over each shoulder').toBe(-1)
    on.gunner.dispose()
  })

  // Owner, 2026-12-27 (D12): over a plate carrier a corner of each band hung loose down the back, and the vest's own straps ended over the cut corners of its plates.
  it.each((['male', 'female'] as const).flatMap((sex) => (['R', 'L'] as const).map((side) => ({ sex, side }))))('$sex $side: over a vest no strap ends in the air', ({ sex, side }) => {
    const on = scene(side, sex, { vest: true, holster: 'waist', pouch: 'waist' })
    for (const band of strapsOf(on.root).bandolier!) {
      const position = band.geometry.getAttribute('position'), corner = new THREE.Vector3(), middle = new THREE.Vector3()
      let widest = 0
      const chest = on.root.getObjectByName('thoracic')!, shoulders = chest.worldToLocal(on.root.getObjectByName('shoulderR')!.getWorldPosition(new THREE.Vector3())).y
      // on the trunk: over the shoulder it drapes over the edge of the vest's own strap
      for (let i = 0; i < position.count; i++) if (chest.worldToLocal(band.localToWorld(corner.fromBufferAttribute(position, i))).y < shoulders) widest = Math.max(widest, corner.fromBufferAttribute(position, i).distanceTo(middle.fromBufferAttribute(position, i - (i % 3) + 1)))
      // half its breadth is 20 mm
      expect(widest, 'a corner of the band').toBeLessThan(0.04)
    }
    const vest = on.root.getObjectByName('carry:vest')!
    const boxOf = (mesh: THREE.Mesh): THREE.Box3 => new THREE.Box3().setFromBufferAttribute(mesh.geometry.getAttribute('position') as THREE.BufferAttribute)
    const meshes = vest.children as THREE.Mesh[]
    const plates = meshes.slice(0, 2)
    // the two that go over the shoulders: the tallest reach
    const straps = [...meshes].sort((a, b) => boxOf(b).max.y - boxOf(a).max.y).slice(0, 2)
    const sunk = wornInBody(on.root, [{ name: 'shoulder strap', meshes: straps }]).get('shoulder strap')
    // sunk in the shoulder blade it ended in a point before the plate (23 mm in a woman's); what is left over: its inner edge beside the neck with the gun shouldered, 7 mm
    expect(sunk?.depth ?? 0, 'a shoulder strap in the skin').toBeLessThan(0.008)
    for (const plate of plates) (plate.material as THREE.Material).side = THREE.DoubleSide
    const ray = new THREE.Raycaster(), ahead = new THREE.Vector3(0, 0, 1).transformDirection(vest.matrixWorld)
    for (const strap of straps) {
      const position = strap.geometry.getAttribute('position')
      // the caps of a band are its last eight corners
      for (let i = position.count - 8; i < position.count; i++) {
        const at = strap.localToWorld(new THREE.Vector3().fromBufferAttribute(position, i))
        ray.set(at, vest.worldToLocal(at.clone()).z > 0 ? ahead : ahead.clone().negate())
        ray.far = 0.05
        expect(ray.intersectObjects(plates, false).length, 'a plate covers the end of a shoulder strap').toBeGreaterThan(0)
      }
    }
    on.gunner.dispose()
  })
})

// 2026-12-29: over a vest each edge went with the skin or the strap under it on its own, and by the neck a band was half as wide as it is drawn.
describe('a band over the strap of a vest', () => {
  it.each((['male', 'female'] as const).flatMap((sex) => (['R', 'L'] as const).map((side) => ({ sex, side }))))('$sex $side: keeps its breadth all the way', ({ sex, side }) => {
    const on = scene(side, sex, { vest: true, holster: 'waist', pouch: 'waist' })
    const corner = new THREE.Vector3(), middle = new THREE.Vector3()
    for (const band of strapsOf(on.root).bandolier!) {
      const position = band.geometry.getAttribute('position')
      let least = Infinity
      for (let i = 0; i < position.count; i++) if (i % 3 !== 1) least = Math.min(least, corner.fromBufferAttribute(position, i).distanceTo(middle.fromBufferAttribute(position, i - (i % 3) + 1)))
      // half its breadth is 20 mm: four fifths of it at its narrowest
      expect(least, 'half its breadth').toBeGreaterThan(0.016)
    }
    on.gunner.dispose()
  })
})

// Owner, 2026-12-26: with the plate carrier on, a pistol and the 12 gauge at once, nothing goes through the vest, the holster, the magazines or the body.
describe('the straps over a plate carrier, with a pistol as the third gun', () => {
  it.each((['male', 'female'] as const).flatMap((sex) => (['waist', 'chest'] as const).map((place) => ({ sex, place }))))('$sex gear at the $place', async ({ sex, place }) => {
    const on = scene('R', sex, { vest: true, holster: place, pouch: place })
    const { gunner, root, step } = on
    // dressed while seen through its own eyes, as the room does on a change of vest or body: the body is hidden then
    root.visible = false
    expect(gunner.carry({ main: { weapon: 'remington_870', inHand: true }, third: { weapon: 'glock_17', inHand: false } })).toBe(true)
    root.visible = true
    step(90)
    const straps = strapsOf(root)
    const found = pointsInBody(root, [...straps.bandolier!, ...straps.sling!].flatMap(strapPoints), (at, part) => (part.startsWith('skin:upperArm') && underArmOf(root)(at)) )
    // what is left over (2026-12-26): the cheek on the stock comes a few millimetres onto the firing side's band
    expect(found.count, JSON.stringify(found)).toBeLessThanOrEqual(4)
    expect(found.depth, JSON.stringify(found)).toBeLessThan(0.008)
    await new Promise((resolve) => setImmediate(resolve))
    // no corner of a band or of the belt in a holster or a pouch
    const solids: THREE.Mesh[] = []
    root.traverseVisible((node) => {
      if (/^carry:(chest|pouch|waist|thigh|ankle|kit)/.test(node.name)) for (const piece of node.children) if (!/shell-/.test(piece.name)) piece.traverseVisible((part) => void ((part as THREE.Mesh).isMesh && solids.push(part as THREE.Mesh)))
    })
    expect(solids.length).toBeGreaterThan(0)
    for (const solid of solids) solid.geometry.computeBoundingBox()
    const boxes = solids.map((solid) => solid.geometry.boundingBox!.clone().expandByScalar(-0.002))
    let inGear = 0
    for (const at of [...straps.bandolier!, ...straps.belt!].flatMap(strapPoints)) if (solids.some((solid, i) => boxes[i]!.containsPoint(solid.worldToLocal(at.clone())))) inGear++
    // what is left over (2026-12-26): a woman's flank band brushes the magazine pouch on the side of the vest, fitted before that pouch is hung
    expect(inGear).toBeLessThanOrEqual(7)
    await new Promise((resolve) => setImmediate(resolve))
    // the support hand still comes to the loop
    const shells = ['shell-carrier', 'shell-bandolier'].flatMap((name) => root.getObjectByName(name)!.children.filter((node) => !(node as THREE.Mesh).isMesh))
    const gaps: number[] = []
    for (let round = 0; round < 3; round++) {
      gunner.act('reload', 1.5)
      const out = new Set(shells.filter((shell) => !shell.visible))
      for (let i = 0; i < 90; i++) {
        step()
        const taken = shells.find((shell) => !shell.visible && !out.has(shell))
        if (!taken) continue
        out.add(taken)
        gaps.push(handTo(root.getObjectByName('wristL')!, taken))
      }
      gunner.loaded('round')
      gunner.loaded('done')
      step(40)
      await new Promise((resolve) => setImmediate(resolve))
    }
    expect(gaps).toHaveLength(3)
    expect(Math.max(...gaps), gaps.join(' ')).toBeLessThan(0.016)
    // and the pistol still comes out, both hands on it
    expect(gunner.toggle('third')).toBe(true)
    step(220)
    expect(gunner.gun!.tool.holstered).toBe(false)
    expect(gunner.reach!.R.positionError).toBeLessThan(0.012)
    on.gunner.dispose()
  }, 60000)
})

// Owner, 2026-12-27 (D13): with the gun on the back the bands hung in points beside the neck, two shells lay on the edge of the plate and the band was a thread seen from the side.
describe('the bandoliers of a body with its long gun on the back', () => {
  const stowed = (sex: 'male' | 'female', side: 'R' | 'L', vest: boolean) => {
    const on = scene(side, sex, { vest, holster: 'waist', pouch: 'waist' })
    on.gunner.toggle('main')
    on.step(180)
    const chest = on.root.getObjectByName('thoracic')!
    const bands = strapsOf(on.root).bandolier!.map((band) => {
      const position = band.geometry.getAttribute('position'), index = band.geometry.index!
      const corners = Array.from({ length: position.count }, (_, i) => chest.worldToLocal(band.localToWorld(new THREE.Vector3().fromBufferAttribute(position, i))))
      // the rows of its outer face are those joined one to the next from the first
      const faces = Array.from(index.array)
      let rows = 1
      while (rows * 3 < corners.length && faces.some((corner, i) => corner === rows * 3 + 1 && faces.slice(i - (i % 3), i - (i % 3) + 3).some((other) => Math.floor(other / 3) === rows - 1))) rows++
      return { corners, faces, rows: Array.from({ length: rows }, (_, row) => corners.slice(row * 3, row * 3 + 3) as [THREE.Vector3, THREE.Vector3, THREE.Vector3]) }
    })
    return { ...on, chest, bands }
  }
  const bodies = (['male', 'female'] as const).flatMap((sex) => (['R', 'L'] as const).flatMap((side) => [false, true].map((vest) => ({ sex, side, vest }))))

  it.each(bodies)('$sex $side vest $vest: no edge leaves the line of its band', ({ sex, side, vest }) => {
    const on = stowed(sex, side, vest)
    for (const { rows } of on.bands) {
      expect(rows.length).toBeGreaterThan(40)
      // half its breadth is 20 mm
      expect(Math.max(...rows.flatMap(([low, middle, high]) => [low.distanceTo(middle), high.distanceTo(middle)])), 'an edge from the middle').toBeLessThan(0.023)
      const bent = rows.map(([low, middle, high]) => middle.clone().sub(low).angleTo(high.clone().sub(middle)))
      expect(Math.max(...bent), 'bent across').toBeLessThan(0.65)
    }
    on.gunner.dispose()
  })

  it.each(bodies)('$sex $side vest $vest: every shell stands against its band', ({ sex, side, vest }) => {
    const on = stowed(sex, side, vest)
    const shells = on.root.getObjectByName('shell-bandolier')!.children.filter((node) => !(node as THREE.Mesh).isMesh)
    expect(shells).toHaveLength(7)
    const middles = on.bands.flatMap(({ rows }) => rows.map(([, middle]) => middle))
    for (const shell of shells) {
      const [rim, mouth, half] = [0, 0.06, 0.03].map((x) => on.chest.worldToLocal(shell.localToWorld(new THREE.Vector3(x, 0, 0)))) as [THREE.Vector3, THREE.Vector3, THREE.Vector3]
      // upright on a plate; on a bare chest it leans with it
      expect(mouth.sub(rim).normalize().y, 'upright').toBeGreaterThan(vest ? 0.97 : 0.85)
      expect(Math.min(...middles.map((middle) => middle.distanceTo(half))), 'from its band').toBeLessThan(0.025)
    }
    on.gunner.dispose()
  })

  it.each(bodies)('$sex $side vest $vest: each band has a thickness and faces the body all the way', ({ sex, side, vest }) => {
    const on = stowed(sex, side, vest)
    for (const { corners, faces, rows } of on.bands) {
      const underside = corners.slice(rows.length * 3)
      expect(underside, 'an underside').toHaveLength(rows.length * 3)
      const along = new THREE.Vector3(), out = new THREE.Vector3(), last = new THREE.Vector3(), inward = new THREE.Vector3()
      let most = 0
      rows.forEach(([low, middle, high], row) => {
        const next = rows[row === rows.length - 1 ? 1 : row + 1]![1], before = rows[row === 0 ? rows.length - 2 : row - 1]![1]
        along.subVectors(next, before).normalize()
        out.crossVectors(high.clone().sub(low), along).normalize()
        expect(inward.subVectors(underside[row * 3 + 1]!, middle).length(), 'thick').toBeGreaterThan(0.002)
        // its broad face to the body, not its edge
        expect(Math.abs(inward.normalize().dot(out)), `row ${row} square to its thickness`).toBeGreaterThan(0.75)
        // how far it turns about its own way: what it turns over an edge is not a twist
        const across = high.clone().sub(low).addScaledVector(along, -high.clone().sub(low).dot(along)).normalize()
        if (row > 0) most = Math.max(most, across.angleTo(last.addScaledVector(along, -last.dot(along)).normalize()))
        last.copy(across)
      })
      expect(most, 'twisted from a row to the next').toBeLessThan(0.3)
      expect(faces.length / 3).toBe((rows.length - 1) * 12)
    }
    on.gunner.dispose()
  })
})
