import { describe, expect, it } from 'vitest'

import type { Vec3 } from '@adatechnology/game-contracts'
import { THIRD_PERSON_DEFAULTS, thirdPersonPose } from '../src/avatar'
import type { FreeProbe } from '../src/avatar'

interface Box {
  readonly min: Vec3
  readonly max: Vec3
}

/** Ray-AABB intersection (slab method) returning distance t >= 0 within [0, max], or null. */
function rayBox(origin: Vec3, dir: Vec3, max: number, box: Box): number | null {
  let tMin = 0
  let tMax = max
  for (let i = 0; i < 3; i++) {
    const o = origin[i]!
    const d = dir[i]!
    const bMin = box.min[i]!
    const bMax = box.max[i]!
    if (Math.abs(d) < 1e-8) {
      if (o < bMin || o > bMax) return null
      continue
    }
    let t1 = (bMin - o) / d
    let t2 = (bMax - o) / d
    if (t1 > t2) [t1, t2] = [t2, t1]
    tMin = Math.max(tMin, t1)
    tMax = Math.min(tMax, t2)
    if (tMin > tMax) return null
  }
  return tMin
}

function probeBoxes(boxes: readonly Box[]): FreeProbe {
  return (origin, direction, max) => {
    let best: number | null = null
    for (const box of boxes) {
      const hit = rayBox(origin, direction, max, box)
      if (hit !== null && (best === null || hit < best)) best = hit
    }
    return best
  }
}

function insideAnyBox(p: Vec3, boxes: readonly Box[], pad = 0): boolean {
  return boxes.some(
    (b) =>
      p[0] >= b.min[0] - pad &&
      p[0] <= b.max[0] + pad &&
      p[1] >= b.min[1] - pad &&
      p[1] <= b.max[1] + pad &&
      p[2] >= b.min[2] - pad &&
      p[2] <= b.max[2] + pad,
  )
}

function segmentHitsBox(a: Vec3, b: Vec3, boxes: readonly Box[]): number | null {
  const dx = b[0] - a[0]
  const dy = b[1] - a[1]
  const dz = b[2] - a[2]
  const len = Math.hypot(dx, dy, dz)
  if (len < 1e-6) return null
  return probeBoxes(boxes)(a, [dx / len, dy / len, dz / len], len)
}

describe('câmera de 3ª pessoa não entra nem atravessa paredes, portas ou cantos', () => {
  it('encostado numa parede à direita (x = 0.35..0.50): o pivô e a câmera ficam do lado do jogador', () => {
    const wall: Box = { min: [0.35, 0, -5], max: [0.5, 3, 5] }
    const pose = thirdPersonPose({ x: 0, z: 0, feet: 0, yaw: 0, pitch: 0, crouch: false }, THIRD_PERSON_DEFAULTS, probeBoxes([wall]))
    expect(pose.pivot[0]).toBeLessThan(wall.min[0])
    expect(pose.position[0]).toBeLessThan(wall.min[0])
    expect(insideAnyBox(pose.position, [wall], 0.05)).toBe(false)
    expect(segmentHitsBox([0, THIRD_PERSON_DEFAULTS.up, 0], pose.position, [wall])).toBeNull()
  })

  it('num canto (parede à direita x = 0.35 e atrás z = 0.35): a câmera fica dentro do cômodo', () => {
    const walls: Box[] = [
      { min: [0.35, 0, -5], max: [0.5, 3, 0.5] },
      { min: [-5, 0, 0.35], max: [0.5, 3, 0.5] },
    ]
    const pose = thirdPersonPose({ x: 0, z: 0, feet: 0, yaw: 0, pitch: 0, crouch: false }, THIRD_PERSON_DEFAULTS, probeBoxes(walls))
    expect(pose.position[0]).toBeLessThan(0.35)
    expect(pose.position[2]).toBeLessThan(0.35)
    expect(insideAnyBox(pose.position, walls, 0.05)).toBe(false)
    expect(segmentHitsBox([0, THIRD_PERSON_DEFAULTS.up, 0], pose.position, walls)).toBeNull()
  })

  it('parede logo atrás do jogador (z = 0.30, encostado pela cápsula de raio 0.30): a câmera não atravessa a parede', () => {
    const wall: Box = { min: [-5, 0, 0.3], max: [5, 3, 0.45] }
    const pose = thirdPersonPose({ x: 0, z: 0, feet: 0, yaw: 0, pitch: 0, crouch: false }, THIRD_PERSON_DEFAULTS, probeBoxes([wall]))
    expect(pose.position[2]).toBeLessThan(0.3)
    expect(insideAnyBox(pose.position, [wall], 0.01)).toBe(false)
    expect(segmentHitsBox([0, THIRD_PERSON_DEFAULTS.up, 0], pose.position, [wall])).toBeNull()
  })

  it('varredura de paredes, vãos de porta e cantos em 360° (em pé e agachado): linha da cabeça à câmera nunca cruza parede', () => {
    const roomWalls: Box[] = [
      { min: [0.4, 0, -4], max: [0.55, 3, 4] }, // parede direita
      { min: [-4, 0, 0.4], max: [0.55, 3, 0.55] }, // parede atrás
      { min: [-4, 0, -2.5], max: [-0.45, 3, -2.35] }, // batente esquerdo da porta
      { min: [-0.45, 2.1, -2.5], max: [0.4, 3, -2.35] }, // verga da porta
    ]
    const probe = probeBoxes(roomWalls)
    for (const crouch of [false, true]) {
      const headY = crouch ? THIRD_PERSON_DEFAULTS.crouchUp : THIRD_PERSON_DEFAULTS.up
      for (const [x, z] of [[0, 0], [0.05, 0.05], [0, -2.0], [-0.1, -2.2]] as const) {
        for (let deg = 0; deg < 360; deg += 30) {
          for (const pitch of [-0.4, 0, 0.4]) {
            const yaw = (deg * Math.PI) / 180
            const pose = thirdPersonPose({ x, z, feet: 0, yaw, pitch, crouch }, THIRD_PERSON_DEFAULTS, probe)
            expect(insideAnyBox(pose.position, roomWalls), `inside at (${x},${z}) yaw=${deg} pitch=${pitch} crouch=${crouch}`).toBe(false)
            expect(segmentHitsBox([x, headY, z], pose.position, roomWalls), `crossed wall at (${x},${z}) yaw=${deg} pitch=${pitch} crouch=${crouch}`).toBeNull()
          }
        }
      }
    }
  })
})
