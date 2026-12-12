/**
 * A sheet read in both hands (checklist §10.4 and §9.2.9, owner's review of 2026-12-06). Before the fix, with the left hand, both arms bent to the same side and neither hand held
 * the letter; in first person the hands lay over the printed face and the letter sat small in the bottom third of the view. A sheet is read held by its two side edges: one hand on
 * each edge, the thumbs in front at the edges and the fingers behind it, the printed face turned to the eyes and not covered, and in first person held up large enough
 * to read. Measured on the real body in the real room, both dominant hands, both views, while the use reads.
 */
import { afterEach, describe, expect, it } from 'vitest'
import * as THREE from 'three'

import type { Side } from './support/hand-measure'
import { fingersOf, firstPersonHandOf, frames, goods, handGroupOf, itemOf, settle, setup } from './support/hand-measure'

/**
 * The read: each hand's middle within `edge` of its own side edge of the sheet (of half the width), the two on opposite edges; each thumb tip on the printed side and the index tip
 * behind it (the fingers of both hands closed on the sheet, in both views); the printed face turned to the eye (`facing`, cosine); at most `covered` of the printed face hidden from the eye by the arms; in first person the sheet's middle above
 * the bottom third of the view, its height on screen at least `tall` of the view's and its middle within `distance` of the eye (m: a 10 cm letter read at 30 cm fills
 * 23% of a 70° view; before the fix it was 36 cm away and 18%).
 */
const READ = { edge: 0.45, facing: 0.7, covered: 0.15, bottomThird: -1 / 3, tall: 0.2, distance: 0.32 } as const

const LETTER = itemOf('letter', { use: { clip: 'read', consumes: false, effect: { id: 'read' } } })

type Read = { edges: [number, number]; thumbsFront: boolean; facing: number; covered: number; middleY: number; tall: number; distance: number }

const meshesOf = (root: THREE.Object3D): THREE.Mesh[] => {
  const out: THREE.Mesh[] = []
  root.updateWorldMatrix(true, true)
  root.traverse((node) => {
    if ((node as THREE.Mesh).isMesh && node.visible) out.push(node as THREE.Mesh)
  })
  return out
}

const reading = (dominant: Side, mode: 'first' | 'third'): Read[] => {
  const { room, avatar, arms } = setup([LETTER], dominant, true)
  room.setCameraMode('first')
  frames(room, 20)
  room.look([0, 1.55, 0.5], [0, 1.55, -5])
  room.spawn('letter', [0, 0, -0.5], 0)
  frames(room, 30)
  room.look([0, 1.55, 0.5], [0, 0.01, -0.5])
  expect(room.grab()).toBe(true)
  frames(room, 120)
  room.setCameraMode(mode)
  room.look([0, 1.55, 0.5], [0, 1.55, -5])
  frames(room, 10)
  expect(room.useItem('read')).toBe(true)
  const [width, , depth] = goods('letter').size
  const letter = room.spawned()[0]!.root
  const reads: Read[] = []
  for (let i = 0; i < 60 * 4.2; i++) {
    frames(room, 1)
    const use = room.avatarState().itemUse
    if (use?.id !== 'read') continue
    // the sheet held still before the eyes: the keys from 1.2 s to 3.4 s
    if (i / 60 < 1.2 || i / 60 > 3.4) continue
    letter.updateWorldMatrix(true, true)
    const toLetter = letter.matrixWorld.clone().invert()
    const camera = room.camera
    camera.updateMatrixWorld(true)
    const eye = mode === 'first' ? camera.getWorldPosition(new THREE.Vector3()) : avatar.mouth().clone().add(new THREE.Vector3(0, 0.07, 0))
    const hands = (['R', 'L'] as const).map((side) => (mode === 'first' ? firstPersonHandOf(arms!, side) : handGroupOf(avatar, side)))
    const edges = hands.map((hand) => hand.getWorldPosition(new THREE.Vector3()).applyMatrix4(toLetter).x / (width! / 2)) as [number, number]
    const thumbsFront = hands.every((hand) => {
      const fingers = fingersOf(hand)
      const thumb = fingers.thumb.at(-1)!.b.clone().applyMatrix4(toLetter)
      const index = fingers.index.at(-1)!.b.clone().applyMatrix4(toLetter)
      return thumb.y > 0 && index.y < thumb.y
    })
    const middle = new THREE.Vector3().setFromMatrixPosition(letter.matrixWorld)
    const face = new THREE.Vector3(0, 1, 0).transformDirection(letter.matrixWorld)
    const facing = face.dot(eye.clone().sub(middle).normalize())
    // the printed face sampled on a grid: a point is covered when the ray from the eye meets an arm before it
    const blockers = (mode === 'first' ? [arms!.root] : (['R', 'L'] as const).map((side) => (side === 'R' ? avatar.rig.armR : avatar.rig.armL).el as unknown as THREE.Object3D)).flatMap(meshesOf)
    const ray = new THREE.Raycaster()
    // the first-person arms draw on their own layer: the ray must see every layer
    ray.layers.enableAll()
    let covered = 0
    let all = 0
    for (let a = -0.45; a <= 0.45; a += 0.1) {
      for (let b = -0.45; b <= 0.45; b += 0.1) {
        const point = new THREE.Vector3(a * width!, 0.006, b * depth!).applyMatrix4(letter.matrixWorld)
        const way = point.clone().sub(eye)
        ray.set(eye, way.clone().normalize())
        ray.far = way.length()
        all++
        if (ray.intersectObjects(blockers, false).length > 0) covered++
      }
    }
    const corners = [-1, 1].flatMap((a) => [-1, 1].map((b) => new THREE.Vector3((a * width!) / 2, 0, (b * depth!) / 2).applyMatrix4(letter.matrixWorld).project(camera)))
    const ys = corners.map((corner) => corner.y)
    reads.push({ edges, thumbsFront, facing, covered: covered / all, middleY: middle.clone().project(camera).y, tall: (Math.max(...ys) - Math.min(...ys)) / 2, distance: eye.distanceTo(middle) })
  }
  room.dispose()
  return reads
}

describe('a folha lida nas duas mãos: uma mão em cada borda, polegares na frente, a face impressa para os olhos e à vista', () => {
  afterEach(settle)
  for (const mode of ['first', 'third'] as const) {
    for (const dominant of ['R', 'L'] as const) {
      it(`${mode}, destra ${dominant}`, () => {
        const reads = reading(dominant, mode)
        expect(reads.length).toBeGreaterThan(30)
        const worst = reads.reduce(
          (a, b) => ({
            edges: [Math.min(a.edges[0], b.edges[0]), Math.max(a.edges[1], b.edges[1])] as [number, number],
            thumbsFront: a.thumbsFront && b.thumbsFront,
            facing: Math.min(a.facing, b.facing),
            covered: Math.max(a.covered, b.covered),
            middleY: Math.min(a.middleY, b.middleY),
            tall: Math.min(a.tall, b.tall),
            distance: Math.max(a.distance, b.distance),
          }),
          { edges: [Infinity, -Infinity], thumbsFront: true, facing: Infinity, covered: 0, middleY: Infinity, tall: Infinity, distance: 0 },
        )
        console.log(
          `LER ${mode} ${dominant}: mão D na borda ${worst.edges[0].toFixed(2)}, mão E ${worst.edges[1].toFixed(2)} (de meia largura), polegares na frente ${worst.thumbsFront}, face para o olho ${worst.facing.toFixed(2)}, coberta ${(worst.covered * 100).toFixed(0)}%, meio na tela ${worst.middleY.toFixed(2)}, altura na tela ${(worst.tall * 100).toFixed(0)}%, a ${worst.distance.toFixed(2)} m do olho`,
        )
        // the right hand on the sheet's right edge (+x as it is read), the left hand on its left edge
        expect(worst.edges[0]).toBeGreaterThan(1 - READ.edge)
        expect(worst.edges[1]).toBeLessThan(-(1 - READ.edge))
        expect(worst.thumbsFront).toBe(true)
        expect(worst.facing).toBeGreaterThan(READ.facing)
        expect(worst.covered).toBeLessThan(READ.covered)
        if (mode === 'first') {
          expect(worst.middleY).toBeGreaterThan(READ.bottomThird)
          expect(worst.tall).toBeGreaterThan(READ.tall)
          expect(worst.distance).toBeLessThan(READ.distance)
        }
      })
    }
  }
})
