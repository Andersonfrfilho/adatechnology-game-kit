import type * as THREE_NS from 'three'

import { sharedGeometry } from './geometry-cache'
import type { ModelKit } from './kit'
import { alongBarrel, drawn } from './pistol-outline'
import { cartridgeHead, cylinderHoles } from './revolver-holes'
import type { ModelParts } from './types'

/** Radius of the brass and its length, metres, by the round (SAAMI: .38 Special 29.3 mm, .357 Magnum 32.8, .44 Magnum 32.6). */
const CASES: Readonly<Record<string, { readonly radius: number; readonly rim: number; readonly length: number }>> = {
  '.38 SPL': { radius: 0.0048, rim: 0.0056, length: 0.0293 },
  '.357 Magnum': { radius: 0.0048, rim: 0.0056, length: 0.0328 },
  '.44 Magnum': { radius: 0.0058, rim: 0.0065, length: 0.0326 },
}
export const revolverCaseOf = (caliber: string | undefined): { readonly radius: number; readonly rim: number; readonly length: number } => CASES[caliber ?? ''] ?? CASES['.38 SPL']!

interface CylinderSpec {
  readonly key: string
  readonly crane: THREE_NS.Object3D
  readonly at: readonly [number, number, number]
  readonly radius: number
  readonly length: number
  readonly chambers: number
  /** How far the chambers are from the cylinder's axis: the top one is behind the barrel. */
  readonly ring: number
  readonly caliber: string | undefined
  readonly metal: THREE_NS.Material
  /** How far ahead of the cylinder's middle its ejector rod ends. */
  readonly rod: number
}

/**
 * The cylinder on its crane, fluted between the chambers over its front two thirds, and what turns with it: the ejector (the rod ahead, the star behind and the cases on it), which slides
 * back along the axis to push them out. The first chamber is behind the barrel at rest.
 */
export const buildCylinder = (kit: ModelKit, spec: CylinderSpec, parts: ModelParts): void => {
  const { M, THREE, cylinderX } = kit
  const { key, radius, length, chambers, ring, metal } = spec
  const brass = revolverCaseOf(spec.caliber)
  const cylinder = kit.pivot(spec.crane, ...spec.at)
  parts.cylinder = cylinder
  const fluteFrom = -length * 0.16, half = length / 2
  cylinderX(cylinder, radius, fluteFrom + half, metal, (fluteFrom - half) / 2, 0, 0, 36)
  const bite = 0.0034, scoop = 0.0056
  const fluted = (shape: THREE_NS.Shape): void => {
    // flutes between the chambers; the angle runs from +y toward +z as the chambers do
    const away = radius + scoop - bite
    const meets = Math.acos((away * away + radius * radius - scoop * scoop) / (2 * away * radius))
    const point = (angle: number, r: number): [number, number] => [-Math.sin(angle) * r, Math.cos(angle) * r]
    const steps = 6
    for (let i = 0; i < chambers; i++) {
      const middle = ((i + 0.5) * 2 * Math.PI) / chambers
      const before = ((i - 0.5) * 2 * Math.PI) / chambers
      for (let k = 0; k <= steps; k++) {
        const angle = before + meets + ((middle - before - 2 * meets) * k) / steps
        const [x, y] = point(angle, radius)
        if (i === 0 && k === 0) shape.moveTo(x, y)
        else shape.lineTo(x, y)
      }
      const [cx, cy] = point(middle, away)
      for (let k = 1; k < steps; k++) {
        const [ax, ay] = point(middle - meets, radius), [bx, by] = point(middle + meets, radius)
        const from = Math.atan2(ay - cy, ax - cx)
        let sweep = Math.atan2(by - cy, bx - cx) - from
        const inward = Math.atan2(-cy, -cx)
        const turns = (value: number): number => Math.atan2(Math.sin(value), Math.cos(value))
        // round by the way that passes nearest the axis
        sweep = turns(inward - from) * 2
        const angle = from + (sweep * k) / steps
        shape.lineTo(cx + Math.cos(angle) * scoop, cy + Math.sin(angle) * scoop)
      }
    }
  }
  drawn(kit, cylinder, alongBarrel(kit, `${key}:flutes${chambers}`, fluted, fluteFrom, half), metal)
  cylinderHoles(kit, { parent: cylinder, chambers, x: -half + 0.0008, ringRadius: ring, radius: brass.radius + 0.0003 })
  cylinderHoles(kit, { parent: cylinder, chambers, x: half - 0.0006, ringRadius: ring, radius: brass.radius + 0.0001 })

  const ejector = kit.pivot(cylinder)
  parts.ejector = ejector
  parts.ejectorStroke = 0.024
  cylinderX(ejector, 0.0026, spec.rod - 0.004, M.steel, (spec.rod - 0.004) / 2, 0, 0, 14)
  cylinderX(ejector, 0.0034, 0.009, M.steel, spec.rod - 0.0045, 0, 0, 16)
  cylinderX(ejector, ring - brass.radius * 0.55, 0.0018, M.steel, -half + 0.0007, 0, 0, chambers * 2)
  parts.chambers = []
  parts.rounds = []
  parts.cases = []
  const tube = sharedGeometry(kit, `revolver-case:${brass.radius}:${brass.length}`, () => new THREE.CylinderGeometry(brass.radius, brass.radius, brass.length, 14, 1, false).rotateZ(-Math.PI / 2))
  for (let i = 0; i < chambers; i++) {
    const angle = (i * 2 * Math.PI) / chambers
    const y = Math.cos(angle) * ring, z = Math.sin(angle) * ring
    parts.chambers.push(kit.mark(cylinder, -half, y, z))
    parts.rounds.push(cartridgeHead(kit, ejector, { x: -half + 0.0004, y, z, radius: brass.rim }))
    const shell = new THREE.Mesh(tube, M.brass)
    shell.position.set(-half + 0.0008 + brass.length / 2, y, z)
    // inside the cylinder until the ejector brings it out
    shell.visible = false
    ejector.add(shell)
    parts.cases.push(shell)
  }
}
