import type { BufferGeometry, Mesh, Object3D } from 'three'
import { markShared } from '@adatechnology/game-shapes-three'

import { BORE_NAME, boreLiner, joinPainted, painted } from './bore'
import type { ModelKit } from './kit'

const geometriesByKit = new WeakMap<ModelKit, Map<string, BufferGeometry>>()

/** One geometry per shape for every revolver a kit builds: the chambers are the same cylinders in each one. */
function sharedGeometry(kit: ModelKit, key: string, create: () => BufferGeometry): BufferGeometry {
  let geometries = geometriesByKit.get(kit)
  if (!geometries) geometriesByKit.set(kit, (geometries = new Map()))
  let geometry = geometries.get(key)
  if (!geometry) {
    geometry = create()
    markShared(geometry)
    geometries.set(key, geometry)
  }
  return geometry
}

type ChamberLinersParams = {
  readonly parent: Object3D
  /** The middle of each chamber, (y, z). */
  readonly centres: readonly (readonly [number, number])[]
  readonly radius: number
  /** The cylinder's two faces, metres along x. */
  readonly rear: number
  readonly front: number
}

/** How far in each mouth of a chamber is seen, metres, and the sides of its round: those of the hole cut in the metal. */
export const CHAMBER = { rear: 0.008, front: 0.012, sides: 14 } as const

/** The walls and bottoms of every chamber, from both faces, as one mesh that casts no shadow: a mesh per chamber would cost two draws each on the shapes bench. */
export function chamberLiners(kit: ModelKit, params: ChamberLinersParams): void {
  const { THREE, M } = kit
  const { parent, centres, radius, rear, front } = params
  const geometry = sharedGeometry(kit, `chambers ${radius} ${rear} ${front} ${centres.join(';')}`, () => {
    const pieces = centres.flatMap(([y, z]) => [
      boreLiner(THREE, { radius, depth: CHAMBER.front, segments: CHAMBER.sides }).translate(front, y, z),
      boreLiner(THREE, { radius, depth: CHAMBER.rear, segments: CHAMBER.sides }).rotateY(Math.PI).translate(rear, y, z),
    ])
    return joinPainted(THREE, pieces)
  })
  const mesh = new THREE.Mesh(geometry, M.bore)
  mesh.name = BORE_NAME
  // inside the cylinder: one box round every chamber would stick out of it, and the fingers would go round air
  mesh.userData.solids = []
  parent.add(mesh)
}

type HeadPosition = { readonly x: number; readonly y: number; readonly z: number; /** Of its rim. */ readonly radius?: number }
/** A live cartridge in its chamber: its rim, and its bullet from `base` to `tip` ahead of the head's middle. */
type Seated = { readonly radius: number; readonly bullet: number; readonly base: number; readonly tip: number }

const HEAD = { radius: 0.0056, thick: 0.0015, sides: 14 } as const
/** Radius of the cap (primer) in the middle of a head, and of the firing pin's mark in a fired one, metres. */
const PRIMER = 0.0023
const STRIKE = 0.0012
/** Brass and nickel of a live head, the same blackened by the shot, the mark, and the jacket of a bullet. */
const COLOR = { brass: 0xc39a45, primer: 0xd2d0c8, spent: 0x6e5a32, spentPrimer: 0x34302a, strike: 0x050505, jacket: 0xb8703f } as const
/** How long the nose of a bullet is, and the radius left at its tip as a share of the bullet's. */
const NOSE = { length: 0.005, tip: 0.45 } as const

const tinted = (kit: ModelKit, geometry: BufferGeometry, hex: number): BufferGeometry => {
  const color = new kit.THREE.Color(hex)
  return painted(kit.THREE, geometry, () => color)
}

/** A case head lying along the barrel, its -y behind it: the rim in `brass`, the cap in `primer`, neither sharing a face with the other. */
function head(kit: ModelKit, radius: number, brass: number, primer: number, mark?: number): BufferGeometry[] {
  const { THREE } = kit
  const half = HEAD.thick / 2
  const behind = (geometry: BufferGeometry): BufferGeometry => geometry.rotateX(Math.PI / 2).translate(0, -half, 0)
  return [
    tinted(kit, new THREE.CylinderGeometry(radius, radius, HEAD.thick, HEAD.sides, 1, true), brass),
    tinted(kit, new THREE.CircleGeometry(radius, HEAD.sides).rotateX(-Math.PI / 2).translate(0, half, 0), brass),
    tinted(kit, behind(new THREE.RingGeometry(PRIMER, radius, HEAD.sides)), brass),
    ...(mark === undefined
      ? [tinted(kit, behind(new THREE.CircleGeometry(PRIMER, HEAD.sides)), primer)]
      : [tinted(kit, behind(new THREE.RingGeometry(STRIKE, PRIMER, HEAD.sides)), primer), tinted(kit, behind(new THREE.CircleGeometry(STRIKE, HEAD.sides)), mark)]),
  ]
}

// closed solids, as what measures the hand against the gun counts crossings of them
/** One live cartridge in a chamber, its head seen from behind and its bullet from the front, as one mesh that casts no shadow: every one of a kit shares one geometry. */
export function cartridgeHead(kit: ModelKit, parent: Object3D, position: HeadPosition, seated: Seated): Mesh {
  const { THREE } = kit
  const { radius, bullet, base, tip } = seated
  const mesh = headMesh(kit, parent, position, sharedGeometry(kit, `head ${radius} ${bullet} ${base} ${tip}`, () => {
    const shank = tip - NOSE.length - base
    return joinPainted(THREE, [
      ...head(kit, radius, COLOR.brass, COLOR.primer),
      tinted(kit, new THREE.CylinderGeometry(bullet, bullet, shank, HEAD.sides).translate(0, base + shank / 2, 0), COLOR.jacket),
      tinted(kit, new THREE.CylinderGeometry(bullet * NOSE.tip, bullet, NOSE.length, HEAD.sides).translate(0, tip - NOSE.length / 2, 0), COLOR.jacket),
    ])
  }))
  // the fingers go round its head: the bullet is in the cylinder, or in the case that brings it out
  mesh.userData.solids = [{ center: [0, 0, 0], half: [radius, HEAD.thick / 2, radius], rotation: [0, 0, 0, 1] }]
  return mesh
}

function headMesh(kit: ModelKit, parent: Object3D, position: HeadPosition, geometry: BufferGeometry): Mesh {
  const mesh = new kit.THREE.Mesh(geometry, kit.M.cartridge)
  mesh.rotation.z = -Math.PI / 2
  mesh.position.set(position.x, position.y, position.z)
  parent.add(mesh)
  return mesh
}

/** The head of a fired case: blackened by its shot, with the firing pin's mark set in its cap. Hidden until a chamber has one. */
export function struckHead(kit: ModelKit, parent: Object3D, position: HeadPosition): Mesh {
  const { radius = HEAD.radius } = position
  const mesh = headMesh(kit, parent, position, sharedGeometry(kit, `struck head ${radius}`, () => joinPainted(kit.THREE, head(kit, radius, COLOR.spent, COLOR.spentPrimer, COLOR.strike))))
  mesh.visible = false
  return mesh
}
