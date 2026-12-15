import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { CRATER_SIZE, craterOutline, craterPose } from '../src/crater-look'
import { Visuals } from '../src/visual'

/** A plastered wall 3 m long facing +z, as a part drawn whole. */
const wall = () => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(3, 2.5, 0.15))
  mesh.updateMatrixWorld(true)
  const visuals = new Visuals(THREE, false, 1000)
  return { visuals, mesh, mv: visuals.makeMeshVis(mesh, 'wall') }
}

/** The distances from its middle to the far points of a mark's outline, in the world (metres). */
const outlineRadii = (mark: THREE.Object3D): number[] => {
  const mesh = mark as THREE.Mesh
  mesh.updateWorldMatrix(true, false)
  const centre = new THREE.Vector3().setFromMatrixPosition(mesh.matrixWorld)
  const position = mesh.geometry.getAttribute('position')
  const out: number[] = []
  for (let i = 0; i < position.count; i++) {
    const r = new THREE.Vector3().fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld).distanceTo(centre)
    if (r > 1e-5) out.push(r)
  }
  return out
}

describe('a crater is broken out ragged, and no two rounds leave the same one (bugs-rua R34)', () => {
  it('every outline bites in and out round its middle: none is a disc', () => {
    for (let k = 0; k < 8; k++) {
      const radii = Array.from(craterOutline(k))
      expect(Math.max(...radii)).toBeLessThanOrEqual(1)
      expect(Math.min(...radii) / Math.max(...radii)).toBeLessThan(0.85)
    }
  })

  it('the pose of a shot is its own: turned, stretched and sized apart from the next shot', () => {
    const poses = Array.from({ length: 12 }, (_, i) => craterPose(1000 + i * 7919))
    expect(new Set(poses.map((p) => p.variant)).size).toBeGreaterThan(3)
    const sizes = poses.map((p) => p.size)
    expect(Math.max(...sizes) - Math.min(...sizes)).toBeGreaterThan(0.05)
    for (const p of poses) expect(p.size).toBeGreaterThanOrEqual(CRATER_SIZE[0])
    const stretch = poses.map((p) => p.along / p.across)
    expect(Math.max(...stretch) - Math.min(...stretch)).toBeGreaterThan(0.15)
    const turns = poses.map((p) => p.turn)
    expect(Math.max(...turns) - Math.min(...turns)).toBeGreaterThan(Math.PI)
    expect(craterPose(42)).toEqual(craterPose(42))
  })

  it('two rounds on a plastered wall leave two craters of different outline and size, neither round', () => {
    const { visuals, mesh, mv } = wall()
    const normal = new THREE.Vector3(0, 0, 1)
    visuals.addSpall(mv, new THREE.Vector3(-0.5, 0, 0.075), normal, 0.03, 0xb06040, 11)
    visuals.addSpall(mv, new THREE.Vector3(0.5, 0, 0.075), normal, 0.03, 0xb06040, 12)
    const [a, b] = mesh.children
    const ra = outlineRadii(a!)
    const rb = outlineRadii(b!)
    // ragged: its outline comes in well inside its far points
    expect(Math.min(...ra) / Math.max(...ra)).toBeLessThan(0.8)
    expect(Math.min(...rb) / Math.max(...rb)).toBeLessThan(0.8)
    // and not the same mark twice
    const spread = (r: number[]) => [Math.min(...r), Math.max(...r)].map((x) => x.toFixed(4)).join()
    expect(spread(ra)).not.toBe(spread(rb))
  })

  it('the pit of a round in masonry is ragged too, and draws with a shared outline: nothing is made per shot on a flat face', () => {
    const { visuals, mesh, mv } = wall()
    const normal = new THREE.Vector3(0, 0, 1)
    for (let i = 0; i < 5; i++) visuals.addHole(mv, new THREE.Vector3(-1 + i * 0.4, 0, 0.075), normal, 0.0076, undefined, 100 + i)
    const pits = mesh.children as THREE.Mesh[]
    for (const pit of pits) {
      const r = outlineRadii(pit)
      expect(Math.min(...r) / Math.max(...r)).toBeLessThan(0.8)
    }
    // the outlines are the kit's, shared, none owned by a mark
    expect(mv.decals.every((d) => d.geometry === undefined)).toBe(true)
    expect(new Set(pits.map((p) => p.geometry)).size).toBeLessThanOrEqual(5)
    for (const pit of pits) expect(pit.geometry).toBe(visuals.kit.craterGeometry(craterPose([100, 101, 102, 103, 104][pits.indexOf(pit)]!).variant))
  })

  it('a crater draws its rim, then its hollow, then the round\'s pit, whatever colours came first: the rim never covers the hollow', () => {
    const { visuals, mesh, mv } = wall()
    const normal = new THREE.Vector3(0, 0, 1)
    const at = new THREE.Vector3(0, 0, 0.075)
    // the hollow's colour is made first, so its material is the older one: the order cannot come from the material
    visuals.addGapShadow(mv, at, normal, 0.015, 0x303030, 7)
    visuals.addSpall(mv, at, normal, 0.03, 0xc0c0c0, 7)
    visuals.addHole(mv, at, normal, 0.0076, undefined, 7)
    const [hollow, rim, pit] = mesh.children
    expect(rim!.renderOrder).toBeLessThan(hollow!.renderOrder)
    expect(hollow!.renderOrder).toBeLessThan(pit!.renderOrder)
  })
})

describe('a mark laid on a coat that a drawing then cut away goes onto what shows under it (bugs-rua R34, R35)', () => {
  /** A wall drawn whole whose plaster a drawing cut at x < 0, with the bricks 15 mm behind its face there (as the house's breach draws it). */
  const cutWall = (bricks: boolean) => {
    const { visuals, mesh, mv } = wall()
    const parent = new THREE.Group()
    parent.add(mesh)
    const behind = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 0.1))
    behind.position.set(-0.6, 0, 0.075 - 0.015 - 0.05)
    parent.add(behind)
    const shell = new THREE.Mesh(new THREE.BoxGeometry(3, 2.5, 0.15))
    shell.name = 'breach-shell'
    shell.userData.cutAt = (p: THREE.Vector3) => p.x < 0
    shell.userData.behind = () => (bricks ? behind : null)
    parent.add(shell)
    parent.updateMatrixWorld(true)
    return { visuals, mesh, mv, shell }
  }

  it('a hole on the plaster that came off moves onto the brick behind it, as far off its face as it was off the plaster', () => {
    const { visuals, mesh, mv, shell } = cutWall(true)
    const normal = new THREE.Vector3(0, 0, 1)
    // laid while the plaster was still there (the drawing paints the cut a few frames later)
    shell.userData.cutAt = () => false
    visuals.addHole(mv, new THREE.Vector3(-0.5, 0, 0.075), normal, 0.0076)
    visuals.addHole(mv, new THREE.Vector3(0.5, 0, 0.075), normal, 0.0076)
    shell.userData.cutAt = (p: THREE.Vector3) => p.x < 0
    expect(typeof mesh.userData.reseatMarks).toBe('function')
    ;(mesh.userData.reseatMarks as (shells: THREE.Object3D[]) => void)([shell])
    const [cut, kept] = mv.decals.map((d) => d.obj.getWorldPosition(new THREE.Vector3()))
    // the face of the brick is 15 mm behind the plaster's: the hole lies 2.5 mm off it
    expect(cut!.z).toBeCloseTo(0.075 - 0.015 + 0.0025, 4)
    // where the plaster stays, so does the hole
    expect(kept!.z).toBeCloseTo(0.075 + 0.0025, 4)
  })

  it('a hole on the plaster where nothing shows under it any more goes: no mark is left in the air', () => {
    const { visuals, mv, shell } = cutWall(false)
    const normal = new THREE.Vector3(0, 0, 1)
    shell.userData.cutAt = () => false
    visuals.addHole(mv, new THREE.Vector3(-0.5, 0, 0.075), normal, 0.0076)
    visuals.addSpall(mv, new THREE.Vector3(-0.5, 0, 0.075), normal, 0.03, 0xb06040, 5)
    visuals.addHole(mv, new THREE.Vector3(0.5, 0, 0.075), normal, 0.0076)
    expect(visuals.decalCount).toBe(3)
    shell.userData.cutAt = (p: THREE.Vector3) => p.x < 0
    visuals.reseatMarks(mv.mesh, [shell])
    expect(mv.decals.length).toBe(1)
    expect(visuals.decalCount).toBe(1)
    expect(mv.mesh.children.length).toBe(1)
  })
})

describe('a mark goes on a drawn face or nowhere (bugs-rua R34)', () => {
  it('a round the world lands past the end of what is drawn (its box reaches past the drawn wall) leaves no mark in the air beside it', () => {
    const { visuals, mesh, mv } = wall()
    const normal = new THREE.Vector3(0, 0, 1)
    // 10 cm past the end of the wall, in the plane of its face
    visuals.addHole(mv, new THREE.Vector3(1.6, 0, 0.075), normal, 0.0076)
    visuals.addSpall(mv, new THREE.Vector3(1.6, 0, 0.075), normal, 0.03, 0xb06040, 3)
    // and inside the wall, 7 cm behind its face
    visuals.addHole(mv, new THREE.Vector3(0, 0, 0.005), normal, 0.0076)
    expect(mesh.children).toHaveLength(0)
    expect(visuals.decalCount).toBe(0)
    // on its face, it is drawn
    visuals.addHole(mv, new THREE.Vector3(1.4, 0, 0.075), normal, 0.0076)
    expect(mesh.children).toHaveLength(1)
  })

  it('a crater at the edge of a pillar is drawn in until its rim is on the pillar, never standing out past its side', () => {
    const { visuals, mesh, mv } = wall()
    const normal = new THREE.Vector3(0, 0, 1)
    // 2 cm from the wall's end (x = 1.5), a crater 5 cm across
    visuals.addSpall(mv, new THREE.Vector3(1.48, 0, 0.075), normal, 0.05, 0xb06040, 9)
    const crater = mesh.children[0] as THREE.Mesh
    crater.updateWorldMatrix(true, false)
    const position = crater.geometry.getAttribute('position')
    let far = -Infinity
    for (let i = 0; i < position.count; i++) far = Math.max(far, new THREE.Vector3().fromBufferAttribute(position, i).applyMatrix4(crater.matrixWorld).x)
    // drawn in: at most what its last share leaves past the end, never the 3.5 cm its full size would
    expect(far).toBeLessThan(1.5 + 0.015)
    // in the middle of the wall it keeps its size
    visuals.addSpall(mv, new THREE.Vector3(0, 0, 0.075), normal, 0.05, 0xb06040, 9)
    expect((mesh.children[1] as THREE.Mesh).scale.x).toBeGreaterThan(crater.scale.x)
  })
})
