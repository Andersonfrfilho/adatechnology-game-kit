import type * as THREE_NS from 'three'
import { CALIBERS } from '@adatechnology/game-weapons'

import { PUMP_TRAVEL } from '../../animation/context'
import { buildRound } from '../cartridge'
import { sharedGeometry } from '../geometry-cache'
import { joinParts } from '../join-parts'
import { solid } from '../loft'
import type { Section } from '../loft'
import type { ModelKit } from '../kit'
import type { ForendGrip } from '../types'
import type { AttachmentModelBuilder } from './types'

/**
 * A forend that replaces the factory one, after the FAB Defense kit of the reference photo: the railed PR-870 (PR-MO on a Mossberg) forend (its length is the accessory's `dims`, 56 mm tall
 * with the rails, 63 mm wide), the AG-44S vertical foregrip under it (116 mm tall, 83 mm long, 33 mm wide) and the SH-5 holder of five shells on its right rail (118 mm long).
 * The cross sections, the rails' teeth and the sleeves are drawn from the photo. Everything rides on the pump, in metres: x from the forend's rear, y from the barrel's axis.
 */
const FOREND = { top: -0.001, bottom: -0.05, halfWidth: 0.0245, clearance: 0.002, corner: 0.01, back: 0.001 } as const
/** A Picatinny rail: its base and teeth, how far each stands out of the body, and the pitch of the teeth, metres. */
const RAIL = { sunk: 0.002, base: 0.003, proud: 0.006, narrow: 0.015, wide: 0.021, tooth: 0.0055, pitch: 0.01, in: 0.01 } as const
/** `along`: where on the bottom rail the handle is clamped, a share of the forend from its rear: the farthest ahead a short arm holds it with the butt in the shoulder, at every aim, without the gun going deeper into the breast than its rest (at 0.34 it does; at 0.72, where the maker shows it, the arm ends 25 to 45 mm before it). */
const HANDLE = { clamp: { long: 0.083, high: 0.014, wide: 0.033 }, height: 0.116, width: 0.03, along: 0.32, sunk: 0.002 } as const
/** The handle's cross sections down from the clamp: [down, back, front, width]. Four finger grooves in front (19 mm each) and the flared base. */
const PROFILE: readonly Section[] = [
  [0, -0.017, 0.019, 0.03],
  ...[0, 1, 2, 3].flatMap((finger): Section[] => {
    const at = 0.012 + finger * 0.019
    return [[at, -0.017, 0.019, 0.03], [at + 0.005, -0.017, 0.0155, 0.029], [at + 0.0095, -0.017, 0.0145, 0.029], [at + 0.014, -0.017, 0.0155, 0.029]]
  }),
  [0.088, -0.018, 0.019, 0.031],
  [0.094, -0.021, 0.023, 0.033],
  [HANDLE.height - HANDLE.clamp.high, -0.022, 0.025, 0.033],
]
const HOLDER = { count: 5, length: 0.118, fromRear: 0.008, rise: 0.012, wall: 0.0007, fit: 1.1, plate: 0.006, foot: 0.012, lip: 0.008, window: (100 * Math.PI) / 180, under: 0.017 } as const
/** Divisions of each half turn of an arc: 16 round a sleeve, inside which the rim still goes. */
const SEGMENTS = 8

/** A tube's wall from `from` to `to` along y, open by `gap` radians towards +z. */
function sleeve(kit: ModelKit, parent: THREE_NS.Object3D, inner: number, outer: number, from: number, to: number, gap: number, x: number, z: number): void {
  const { THREE, M } = kit
  const geometry = sharedGeometry(kit, `sleeve:${inner}:${outer}:${to - from}:${gap}`, () => {
    // in the shape's plane +y goes to -z once it is turned upright: the gap opens about -y
    const start = -Math.PI / 2 + gap / 2, end = Math.PI * 1.5 - gap / 2
    const ring = new THREE.Shape()
    ring.absarc(0, 0, outer, start, end, false)
    if (gap > 0) ring.absarc(0, 0, inner, end, start, true)
    else ring.holes.push(new THREE.Path().absarc(0, 0, inner, 0, Math.PI * 2, true))
    return new THREE.ExtrudeGeometry(ring, { depth: to - from, bevelEnabled: false, curveSegments: SEGMENTS }).rotateX(-Math.PI / 2)
  })
  const mesh = new THREE.Mesh(geometry, M.poly)
  mesh.position.set(x, from, z)
  mesh.castShadow = true
  parent.add(mesh)
}

/** The forend: a channel round the magazine tube, open over the barrel. */
function channel(kit: ModelKit, parent: THREE_NS.Object3D, length: number, tubeY: number, tubeRadius: number): void {
  const { THREE, M } = kit
  const { top, bottom, halfWidth: half, corner } = FOREND
  const bore = tubeRadius + FOREND.clearance
  const geometry = sharedGeometry(kit, `forend-channel:${length}:${tubeY}:${bore}`, () => {
    // drawn across the gun (shape x is -z of the gun once turned along it), extruded along it
    const shape = new THREE.Shape()
    shape.moveTo(-half, top)
    shape.lineTo(-half, bottom + corner)
    shape.quadraticCurveTo(-half, bottom, -half + corner, bottom)
    shape.lineTo(half - corner, bottom)
    shape.quadraticCurveTo(half, bottom, half, bottom + corner)
    shape.lineTo(half, top)
    shape.lineTo(bore, top)
    shape.lineTo(bore, tubeY)
    shape.absarc(0, tubeY, bore, 0, Math.PI, true)
    shape.lineTo(-bore, top)
    shape.closePath()
    return new THREE.ExtrudeGeometry(shape, { depth: length, bevelEnabled: false, curveSegments: SEGMENTS }).rotateY(Math.PI / 2)
  })
  const mesh = new THREE.Mesh(geometry, M.poly)
  mesh.castShadow = true
  mesh.receiveShadow = true
  // the box of the channel is the tube's air too: the hand meets its two walls and its floor
  const side = (half - bore) / 2, floor = (tubeY - bore - bottom) / 2
  const block = (y: number, z: number, high: number, wide: number) => ({ center: [length / 2, y, z], half: [length / 2, high, wide], rotation: [0, 0, 0, 1] })
  mesh.userData.solids = [block((top + bottom) / 2, -bore - side, (top - bottom) / 2, side), block((top + bottom) / 2, bore + side, (top - bottom) / 2, side), block(bottom + floor, 0, floor, bore)]
  parent.add(mesh)
}

/** A rail along the forend on one face: `out` is the direction it stands towards, from the face at `face`. */
function rail(kit: ModelKit, parent: THREE_NS.Object3D, length: number, out: { readonly y: number; readonly z: number }, face: number, centre: number): void {
  const { THREE, M } = kit
  const flat = out.y !== 0
  // sharp blocks: fifty rounded teeth would be most of the forend's triangles
  const lay = (long: number, x: number, from: number, to: number, across: number, material: THREE_NS.Material): void => {
    const middle = face + (from + to) / 2, thick = to - from
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(long, flat ? thick : across, flat ? across : thick), material)
    mesh.position.set(x, flat ? out.y * middle : centre, flat ? centre : out.z * middle)
    mesh.castShadow = true
    parent.add(mesh)
  }
  const run = length - RAIL.in * 2
  lay(run, length / 2, -RAIL.sunk, RAIL.base, RAIL.narrow, M.poly)
  const teeth = Math.floor((run - RAIL.tooth) / RAIL.pitch) + 1
  for (let i = 0; i < teeth; i++) lay(RAIL.tooth, RAIL.in + RAIL.tooth / 2 + i * RAIL.pitch, RAIL.base - 0.001, RAIL.proud, RAIL.wide, M.poly)
}

function handle(kit: ModelKit, parent: THREE_NS.Object3D, length: number): { readonly pivot: THREE_NS.Object3D; readonly length: number; readonly tip: ForendGrip['tip']; readonly sections: ForendGrip['sections'] } {
  const { M, box } = kit
  const { clamp } = HANDLE
  const x = length * HANDLE.along
  const top = FOREND.bottom - RAIL.proud + HANDLE.sunk
  box(parent, clamp.long, clamp.high, clamp.wide, M.poly, x, top - clamp.high / 2, 0)
  // the lever of the quick release, on the left
  box(parent, 0.026, 0.008, 0.005, M.dark, x - 0.012, top - 0.007, -clamp.wide / 2 - 0.0005)
  const pivot = kit.group()
  pivot.name = 'forend-handle'
  // 2 mm up into the clamp
  pivot.position.set(x, top - clamp.high + 0.002, 0)
  parent.add(pivot)
  const body = solid(kit, pivot, PROFILE, M.poly, 0.75, 'forend-handle')
  body.rotation.z = -Math.PI / 2
  // the rubber panels of the two sides, 1 mm proud of the handle
  for (const side of [-1, 1]) for (let i = 0; i < 4; i++) box(pivot, 0.018, 0.013, 0.003, M.rubber, -0.002, -0.022 - i * 0.019, side * (HANDLE.width / 2 - 0.0008))
  return { pivot, length: HANDLE.height - clamp.high, tip: { ahead: length - x, up: clamp.high - 0.002 - HANDLE.sunk }, sections: PROFILE.map(([down, back, front, width]) => ({ down, back, front, halfWidth: width / 2 })) }
}

function holder(kit: ModelKit, parent: THREE_NS.Object3D, tubeY: number, caliber: string): THREE_NS.Object3D[] {
  const { M, box } = kit
  const dims = CALIBERS.find(({ id }) => id === caliber)?.cartridge
  if (!dims) return []
  const inner = (dims.caseDiameter / 2000) * HOLDER.fit, outer = inner + HOLDER.wall
  const pitch = HOLDER.length / HOLDER.count
  const rear = HOLDER.fromRear
  // the back plate clamps the teeth of the right rail, and the sleeves are moulded on it
  const face = FOREND.halfWidth + RAIL.proud - 0.001
  const z = face + HOLDER.plate + outer - 0.001
  const rim = HOLDER.rise, floor = rim - dims.caseLength / 1000 - 0.002, lip = rim - HOLDER.under
  box(parent, HOLDER.length, 0.036, HOLDER.plate, M.poly, rear + HOLDER.length / 2, tubeY, face + HOLDER.plate / 2)
  return Array.from({ length: HOLDER.count }, (_, i) => {
    const x = rear + pitch * (i + 0.5)
    sleeve(kit, parent, inner, outer, floor, floor + HOLDER.foot, 0, x, z)
    sleeve(kit, parent, inner, outer, floor + HOLDER.foot, lip - HOLDER.lip, HOLDER.window, x, z)
    sleeve(kit, parent, inner, outer, lip - HOLDER.lip, lip, 0, x, z)
    const shell = buildRound(kit, dims, 'shell').group
    shell.name = `forend-shell-${i}`
    shell.rotation.z = -Math.PI / 2
    shell.position.set(x, rim, z)
    parent.add(shell)
    return shell
  })
}

export const buildForendGripShells: AttachmentModelBuilder = ({ kit, model, attachment }) => {
  const { parts, inner } = model
  const factory = parts.forend
  const caliber = attachment.calibers?.ids?.[0]
  if (!factory || !parts.pump || !attachment.dims || !caliber) return null
  const length = attachment.dims.length
  // never back into the receiver, at the end of the pump's travel
  const rear = Math.max(factory.rear, factory.receiverEnd - PUMP_TRAVEL + FOREND.back)
  const tubeY = factory.tube.y - factory.barrelY
  const group = kit.group()
  group.position.set(rear, factory.barrelY, 0)
  channel(kit, group, length, tubeY, factory.tube.radius)
  rail(kit, group, length, { y: -1, z: 0 }, -FOREND.bottom, 0)
  for (const side of [-1, 1]) rail(kit, group, length, { y: 0, z: side }, FOREND.halfWidth, tubeY)
  const grip = handle(kit, group, length)
  parts.forendGrip = { ...grip, shells: holder(kit, group, tubeY, caliber) }
  // one mesh per coat for what never moves apart: the handle and each shell keep their own nodes
  joinParts(kit, group, { family: parts.family, glow: [] }, `forend-grip-shells:${length}:${factory.tube.radius}:${tubeY}:${caliber}`)

  // the front swivel and the clamp on the tube stay ahead of the forend, however long it is
  const front = rear + length / inner.scale.x
  const places = parts.places
  const before = { sling: places?.sling, clamp: places?.rail_right }
  if (places?.sling) places.sling = { ...places.sling, position: [front + factory.swivelAhead, places.sling.position[1], places.sling.position[2]] }
  if (places?.rail_right) places.rail_right = { ...places.rail_right, position: [front + factory.clampAhead, places.rail_right.position[1], places.rail_right.position[2]] }
  return {
    object: group,
    hangsFrom: 'pump',
    hides: factory.meshes,
    dispose() {
      delete parts.forendGrip
      if (places && before.sling) places.sling = before.sling
      if (places && before.clamp) places.rail_right = before.clamp
    },
  }
}
