import { describe, expect, it } from 'vitest'
import { skeleton as pure } from '../src/index'

const body = pure.buildSkeleton(pure.bodyMeasuresOf({ stature: 1.76, sex: 'male', age: 30, build: 1 }))
const framesOf = (id: string, count = 30): pure.MixablePose[] => {
  const clip = pure.ground.groundAnimationsOf(body).find((one) => one.id === id)!
  const compiled = pure.compileSequence(body, clip)
  return Array.from({ length: count }, (_, k) => {
    const [posed, pose, at] = [pure.createPosedSkeleton(body), pure.createPose(body), (clip.duration - 1e-6) * (k / (count - 1))]
    pure.samplePose(compiled, at, pose)
    pure.poseSkeleton(body, pose, posed, false)
    pure.ground.placeGroundFrame(pure.ground.groundOf(body).volume, clip, at, posed)
    return pure.mixablePoseOf(body, posed)
  })
}
const heightOf = (pose: pure.MixablePose, part: string): number => {
  const posed = pure.createPosedSkeleton(body)
  posed.position.set(pose.position)
  posed.orientation.set(pose.orientation)
  return pure.ground.lowestOfParts(pure.ground.groundOf(body).volume, posed, [(pure.ground.GROUND_PARTS as readonly string[]).indexOf(part)], new Float64Array(3))
}

describe('how the dead lie', () => {
  for (const side of ['back', 'left', 'right', 'front'] as const) {
    it(`${side}: head and feet on the floor, nothing under it`, () => {
      const last = framesOf(side === 'front' ? 'prone_idle' : `knockout_${side}`, 2).at(-1)!
      const rest = side === 'front' ? pure.limpFaceDown(body, last) : side === 'back' ? pure.limpFaceUp(body, last) : pure.limpOnSide(body, last, side === 'left' ? 'L' : 'R')
      const heights = Object.fromEntries(pure.ground.GROUND_PARTS.map((part) => [part, Math.round(heightOf(rest, part) * 100)]))
      if (process.env.SHOW) console.log('W', side, JSON.stringify(heights).replaceAll('"', ''), ['thoracic.lateralFlexion','neck.lateralFlexion','neck.flexion','neck.twist','head.lateralFlexion','head.flexion','shoulderL.flexion','shoulderR.flexion','shoulderL.abduction','shoulderR.abduction'].map((n) => n + ' ' + last.angles[pure.poseSlot(body, n.split('.')[0]!, n.split('.')[1]!)]?.toFixed(0) + '>' + rest.angles[pure.poseSlot(body, n.split('.')[0]!, n.split('.')[1]!)]?.toFixed(0)).join(' '))
      expect(Math.min(...Object.values(heights))).toBeGreaterThanOrEqual(-1)
      // on its side the head lies on the arm under it; face down its chest is on its hands
      expect(heights.head).toBeLessThanOrEqual({ back: 4, left: 11, right: 11, front: 8 }[side])
      for (const foot of ['L', 'R']) expect(Math.min(heights[`heel${foot}`]!, heights[`toes${foot}`]!, heights[`arch${foot}`]!)).toBeLessThanOrEqual(6)
    })
  }
  it('a fall comes to it without a jump', () => {
    const frames = framesOf('knockout_left', 60)
    const rest = pure.limpOnSide(body, frames.at(-1)!, 'L')
    const limp = pure.limpFallOf(body, frames, rest)
    const farthest = (list: readonly pure.MixablePose[]): number => Math.max(...list.slice(1).map((frame, k) => Math.max(...frame.position.map((v, n) => Math.abs(v - list[k]!.position[n]!)))))
    expect(farthest(limp)).toBeLessThan(farthest(frames) * 1.35)
    expect(Math.max(...limp.at(-1)!.position.map((v, n) => Math.abs(v - rest.position[n]!)))).toBeLessThan(0.01)
  })
})
