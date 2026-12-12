import { describe, expect, it } from 'vitest'

import estimates from '../src/skeleton/estimates.json'
import { JOINT_SIZE_IDS, SECTION_BREADTH_AXIS, bodyMeasuresOf, extentsOf } from '../src/skeleton/measures'
import type { BodyMeasures, LimbSection, LimbStationId } from '../src/skeleton/measures'
import { buildSkeleton } from '../src/skeleton/skeleton'
import type { Skeleton } from '../src/skeleton/skeleton'
import { AGE_GROUPS, BUILDS, MUSCULARITIES, SEXES, sweepStatures } from './helpers/body-section-guards'

/**
 * Guard `skeleton-defects` (spec 027 Fase 0, defects the anatomical mannequin exposed in the pure skeleton): over every body of the catalogue sweep (statures x sexes x the
 * four age groups x the builds x weak/medium/strong) the skull base, the spine joints, the finger roots, the joint sizes, the section frames and the resting arm are where
 * anatomy puts them. Declared numbers are in `estimates.json` with their reason.
 */
const bodies = function* (): Generator<{ readonly label: string; readonly m: BodyMeasures; readonly sk: Skeleton }> {
  for (const stature of sweepStatures()) {
    for (const sex of SEXES) {
      for (const group of AGE_GROUPS) {
        for (const build of BUILDS) {
          for (const muscularity of MUSCULARITIES) {
            const m = bodyMeasuresOf({ stature, sex, age: group.years, build, muscularity })
            yield { label: `${sex} H${stature} age${group.years} b${build} ${muscularity}`, m, sk: buildSkeleton(m) }
          }
        }
      }
    }
  }
}
const y = (sk: Skeleton, id: string): number => sk.reference[sk.index.get(id)! * 3 + 1]!
const x = (sk: Skeleton, id: string): number => sk.reference[sk.index.get(id)! * 3]!
const z = (sk: Skeleton, id: string): number => sk.reference[sk.index.get(id)! * 3 + 2]!
const collect = (check: (body: { label: string; m: BodyMeasures; sk: Skeleton }) => string[]): { count: number; failed: string[] } => {
  let count = 0
  const failed: string[] = []
  for (const body of bodies()) {
    count++
    for (const rule of check(body)) failed.push(`${body.label}: ${rule}`)
  }
  return { count, failed: failed.slice(0, 10) }
}

describe('skeleton defects (spec 027 Fase 0)', () => {
  it('puts the head joint at the base of the skull, behind the jaw, with a neck of visible length under it', () => {
    const { skullBaseAboveChin, ...rest } = estimates.fractions as typeof estimates.fractions & { skullBaseAboveChin: { value: number } }
    const marks = rest.headLandmarksAboveChin
    const range = rest.neckLengthOfStature
    const { count, failed } = collect(({ m, sk }) => {
      const out: string[] = []
      const chin = m.stature - m.headHeight
      const base = y(sk, 'head')
      if (Math.abs(base - (chin + skullBaseAboveChin.value * m.headHeight)) > 1e-9) out.push('skull base height = stature - head height + the declared fraction')
      if (!(base > chin + marks.mastoidTip * m.headHeight && base < chin + marks.earCanal * m.headHeight)) out.push('skull base between the mastoid tip and the ear canal')
      if (!(base > chin)) out.push('head joint above the chin')
      const neck = base - y(sk, 'neck')
      if (Math.abs(neck - m.neck) > 1e-9) out.push('neck length = skull base to C7')
      if (neck / m.stature < range.min || neck / m.stature > range.max) out.push(`neck length ${(neck * 100).toFixed(1)} cm outside ${range.min}-${range.max} of the stature`)
      if (Math.abs(y(sk, 'jaw') - base) > 1e-12) out.push('jaw hinge at the head joint')
      return out
    })
    expect(count).toBeGreaterThan(2000)
    expect(failed).toEqual([])
  })

  it('stacks the spine joints from the hips to C7 and keeps the lumbosacral joint inside the pelvis', () => {
    const { count, failed } = collect(({ m, sk }) => {
      const out: string[] = []
      const hip = y(sk, 'hipL')
      const crest = m.sections.torso.iliacCrest.height
      const spine = ['pelvis', 'lumbar', 'thoracic', 'neck'].map((id) => y(sk, id))
      for (let i = 1; i < spine.length; i++) if (!(spine[i]! > spine[i - 1]!)) out.push(`spine joint ${i} not above joint ${i - 1}`)
      if (!(y(sk, 'lumbar') > hip)) out.push('lumbosacral above the hip joint centres')
      if (!(y(sk, 'lumbar') < crest)) out.push('lumbosacral below the iliac crest section')
      if (y(sk, 'lumbar') - hip < 0.5 * (crest - hip)) out.push('lumbosacral in the lower half of the pelvis (cuts it)')
      if (!(y(sk, 'thoracic') > m.sections.torso.waist.height && y(sk, 'thoracic') < m.sections.torso.chest.height)) out.push('thoracolumbar between the waist and chest sections')
      if (Math.abs(y(sk, 'neck') - m.cervicaleHeight) > 1e-12) out.push('cervicothoracic at the cited C7 height')
      return out
    })
    expect(count).toBeGreaterThan(2000)
    expect(failed).toEqual([])
  })

  it('spreads the four finger roots over the metacarpal heads, the thumb beside the index, none overlapping at rest', () => {
    const { count, failed } = collect(({ m, sk }) => {
      const out: string[] = []
      const hand = m.sections.hand
      const roots = ['index', 'middle', 'ring', 'little'].map((f) => z(sk, `${f}MCPL`))
      for (let i = 1; i < roots.length; i++) if (roots[i - 1]! - roots[i]! < hand.fingerBreadth - 1e-9) out.push(`fingers ${i - 1},${i} overlap (spacing ${((roots[i - 1]! - roots[i]!) * 100).toFixed(2)} cm)`)
      if (Math.abs(roots[0]! - roots[3]! + hand.fingerBreadth - hand.breadth) > 1e-9) out.push('roots span the hand breadth less one knuckle')
      if (4 * hand.fingerBreadth > hand.breadth + 1e-9) out.push('sum of finger breadths over the hand breadth')
      if (!(hand.thumbBreadth > hand.fingerBreadth)) out.push('thumb thinner than a finger')
      if (z(sk, 'thumbCMCL') - roots[0]! < (hand.thumbBreadth + hand.fingerBreadth) / 2 - 1e-9) out.push('thumb overlaps the index')
      if (!(y(sk, 'thumbCMCL') < y(sk, 'wristL') && y(sk, 'thumbCMCL') > y(sk, 'indexMCPL'))) out.push('thumb root between the wrist and the finger roots')
      if (z(sk, 'thumbCMCL') <= z(sk, 'wristL')) out.push('thumb root on the radial (front) side')
      return out
    })
    expect(count).toBeGreaterThan(2000)
    expect(failed).toEqual([])
  })

  it('never makes a joint wider than the smaller of breadth and depth of the limb section there', () => {
    const { count, failed } = collect(({ m }) => {
      const s = m.sections
      const fit = (...parts: readonly { readonly breadth: number; readonly depth: number }[]): number => Math.min(...parts.flatMap((p) => [p.breadth, p.depth]))
      const limit = {
        shoulder: fit(s.upperArm.proximal),
        elbow: fit(s.upperArm.distal, s.forearm.proximal),
        wrist: fit(s.forearm.distal),
        hip: fit(s.thigh.proximal),
        knee: fit(s.thigh.distal, s.shank.proximal),
        ankle: s.shank.distal.breadth,
        knuckle: Math.min(s.hand.fingerSpacing, s.hand.thickness),
      }
      return JOINT_SIZE_IDS.filter((id) => s.joints[id] > limit[id] + 1e-9).map((id) => `joint ${id} ${(s.joints[id] * 100).toFixed(2)} cm over ${(limit[id] * 100).toFixed(2)} cm`)
    })
    expect(count).toBeGreaterThan(2000)
    expect(failed).toEqual([])
  })

  it('expresses the forearm and hand sections in the reference pose: the hand breadth runs front-back, palm to the thigh, and the wrist follows it', () => {
    expect(SECTION_BREADTH_AXIS.hand).toBe('z')
    expect(SECTION_BREADTH_AXIS.forearm).toBe(SECTION_BREADTH_AXIS.hand)
    for (const part of ['torso', 'neck', 'upperArm', 'thigh', 'shank'] as const) expect(SECTION_BREADTH_AXIS[part], part).toBe('x')
    const { count, failed } = collect(({ m, sk }) => {
      const out: string[] = []
      const hand = m.sections.hand
      // the finger roots spread along z and share x: the palm faces the thigh
      const xs = ['index', 'middle', 'ring', 'little'].map((f) => x(sk, `${f}MCPL`))
      if (Math.max(...xs) - Math.min(...xs) > 1e-12) out.push('finger roots share x')
      const spread = z(sk, 'indexMCPL') - z(sk, 'littleMCPL') + hand.fingerBreadth
      if (Math.abs(spread - extentsOf('hand', { breadth: hand.breadth, depth: hand.thickness }).z) > 1e-9) out.push('hand breadth along z')
      if (Math.abs(extentsOf('hand', { breadth: hand.breadth, depth: hand.thickness }).x - hand.thickness) > 1e-12) out.push('hand thickness along x')
      const wrist = m.sections.forearm.distal
      if (Math.abs(extentsOf('forearm', wrist).z - wrist.breadth) > 1e-12 || Math.abs(extentsOf('forearm', wrist).x - wrist.depth) > 1e-12) out.push('wrist breadth along z')
      return out
    })
    expect(count).toBeGreaterThan(2000)
    expect(failed).toEqual([])
  })

  it('hangs the arm clear of the trunk at every trunk level it crosses, tilted outward by a declared per-body angle where the body needs it', () => {
    const cap = estimates.sections.armRest.maxAbductionDeg
    const { count, failed } = collect(({ m, sk }) => {
      const out: string[] = []
      const s = m.sections
      if (m.armRestAbduction < 0 || m.armRestAbduction > cap) out.push(`rest abduction ${m.armRestAbduction.toFixed(2)} outside 0-${cap}`)
      const stations: { along: number; x: number }[] = []
      for (const st of ['proximal', 'mid', 'distal'] as LimbStationId[]) stations.push({ along: s.upperArm[st].at * m.upperArm, x: extentsOf('upperArm', s.upperArm[st]).x })
      for (const st of ['proximal', 'mid', 'distal'] as LimbStationId[]) stations.push({ along: m.upperArm + s.forearm[st].at * m.forearm, x: extentsOf('forearm', s.forearm[st] as LimbSection).x })
      const extent = (along: number): number => {
        if (along <= stations[0]!.along) return stations[0]!.x
        for (let i = 1; i < stations.length; i++) {
          const a = stations[i - 1]!
          const b = stations[i]!
          if (along <= b.along) return a.x + ((b.x - a.x) * (along - a.along)) / (b.along - a.along)
        }
        return stations[stations.length - 1]!.x
      }
      // the arm axis from the shoulder to the wrist, read off the skeleton
      const sh = { x: x(sk, 'shoulderL'), y: y(sk, 'shoulderL') }
      const wr = { x: x(sk, 'wristL'), y: y(sk, 'wristL') }
      const reach = Math.hypot(wr.x - sh.x, wr.y - sh.y)
      const tilt = Math.atan2(wr.x - sh.x, sh.y - wr.y)
      if (Math.abs((tilt * 180) / Math.PI - m.armRestAbduction) > 1e-9) out.push('the skeleton arm hangs at the declared angle')
      for (const id of ['chest', 'underbust', 'waist', 'iliacCrest', 'hips'] as const) {
        const level = s.torso[id]
        const drop = sh.y - level.height
        const along = drop / Math.cos(tilt)
        if (along > reach) continue
        const inner = sh.x + drop * Math.tan(tilt) - extent(along) / (2 * Math.cos(tilt))
        if (inner < level.breadth / 2 - 1e-9) out.push(`arm overlaps ${id} by ${((level.breadth / 2 - inner) * 100).toFixed(2)} cm`)
      }
      // the right arm is the mirror
      if (Math.abs(x(sk, 'wristR') + x(sk, 'wristL')) > 1e-12) out.push('right arm mirrors the left')
      return out
    })
    expect(count).toBeGreaterThan(2000)
    expect(failed).toEqual([])
  })

  it('leaves the medium adult only a few degrees off the body', () => {
    for (const [sex, stature] of [['male', 1.756], ['female', 1.628]] as const) {
      const m = bodyMeasuresOf({ stature, sex, age: 30 })
      // the sourced chest is narrow enough that the medium arm already clears it
      expect(m.armRestAbduction, sex).toBeGreaterThanOrEqual(0)
      expect(m.armRestAbduction, sex).toBeLessThan(8)
    }
  })
})
