import type * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { facesOf, nearArea, outward } from './helpers/shell-gap'
import type { Face } from './helpers/shell-gap'
import { crushedHead, openChest, uniformedBody } from './helpers/worn-bodies'
import type { Sex } from './helpers/worn-bodies'

/** A shade under the 2 mm of the rule (CLAUDE.md §13): a piece laid at exactly 2 mm must not fail on rounding. */
const GAP = 0.0019

const meshesNamed = (root: THREE.Object3D, name: string): THREE.Object3D[] => {
  const found: THREE.Object3D[] = []
  root.traverse((node) => void ((node as THREE.Mesh).isMesh && node.name === name && found.push(node)))
  return found
}

describe.each(['male', 'female'] as const)('what a %s wears lies off what it is on', (sex: Sex) => {
  const body = uniformedBody(sex)
  const facesNamed = (name: string): Face[] => {
    const meshes = meshesNamed(body, name)
    expect(meshes.length, name).toBeGreaterThan(0)
    return facesOf(meshes)
  }
  // the vest's meshes in the order they are made: the two plates, the four rows of the cummerbund, the webbing front and back row by row, the letters, the straps
  const vest = body.getObjectByName('carry:vest')!.children
  const plates = outward(facesOf(vest.slice(0, 2)))
  const webbing = outward(facesOf(vest.slice(6, 14)))
  const letters = outward(facesOf(vest.slice(14, 16)))

  it('the webbing off the plates and the letters off the webbing', () => {
    expect(nearArea(webbing, plates, GAP)).toBeLessThan(20)
    expect(nearArea(letters, webbing, GAP)).toBeLessThan(20)
  })
  it('the shoulder patch off the arm', () => expect(nearArea(facesNamed('uniform:patch'), facesNamed('skin:upperArm'), GAP)).toBeLessThan(20))
  it('the boot off the foot and the shin', () => {
    expect(nearArea(facesNamed('uniform:boot'), facesNamed('skin:foot'), GAP)).toBeLessThan(20)
    expect(nearArea(facesNamed('uniform:boot-shaft'), facesNamed('skin:shank'), GAP)).toBeLessThan(20)
  })
  it('the cuff off the forearm', () => expect(nearArea(facesNamed('uniform:cuff'), facesNamed('skin:forearm'), GAP)).toBeLessThan(20))
})

describe('what is open or crushed', () => {
  it('the lips off the walls of the mouth, open', () => {
    const body = uniformedBody('male', true)
    for (const lip of ['lip-upper', 'lip-lower']) expect(nearArea(facesOf(meshesNamed(body, lip)), facesOf(meshesNamed(body, 'mouth')), 0.001), lip).toBeLessThan(10)
  })

  it.each(['male', 'female'] as const)('the flesh of a %s chest does not lie along the skin beside it', (sex) => {
    for (const side of ['L', 'R'] as const) for (const isPart of [false, true]) {
      const { flesh, skin } = openChest(sex, side, isPart)
      // what is left crosses it at the shoulder and at the ribs' ends; it lay along ten times as much
      expect(nearArea(facesOf([flesh]), facesOf([skin]), GAP, true), `${side} part=${isPart}`).toBeLessThan(2000)
    }
  })

  it('the plates of a crushed head and what they held do not lie along the mass', () => {
    const scene = crushedHead()
    const mesh = scene.children[0] as THREE.InstancedMesh
    // one geometry: its pieces are told apart by the corners their faces share
    const faces = facesOf([mesh])
    const parent = new Map<string, string>()
    const find = (key: string): string => {
      const up = parent.get(key) ?? key
      if (up === key) return key
      const root = find(up)
      parent.set(key, root)
      return root
    }
    const keysOf = ({ triangle }: Face): string[] => [triangle.a, triangle.b, triangle.c].map((v) => v.toArray().map((n) => Math.round(n * 1e6)).join())
    for (const face of faces) {
      const [a, b, c] = keysOf(face)
      parent.set(find(a!), find(b!))
      parent.set(find(b!), find(c!))
    }
    const pieces = new Map<string, Face[]>()
    for (const face of faces) {
      const piece = find(keysOf(face)[0]!)
      pieces.set(piece, [...(pieces.get(piece) ?? []), face])
    }
    expect(pieces.size).toBe(14)
    const all = [...pieces.values()]
    all.forEach((piece, n) => expect(nearArea(piece, all.filter((_, k) => k !== n).flat(), GAP), `piece ${n}`).toBeLessThan(40))
  })
})
