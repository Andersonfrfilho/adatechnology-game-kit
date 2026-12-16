import { describe, expect, it, vi } from 'vitest'

import anthropometry from '../src/data/anthropometry.json'
import { ANTHROPOMETRY_REFERENCE } from '../src/body/anthropometry'
import estimates from '../src/skeleton/estimates.json'
import { JOINT_SIZE_IDS, SECTION_BREADTH_AXIS, bodyMeasuresOf, extentsOf } from '../src/skeleton/measures'
import type { BodyMeasures, LimbSection, LimbStationId } from '../src/skeleton/measures'
import { monotone } from '../src/skeleton/monotone'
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

vi.setConfig({ testTimeout: 60_000 })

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
      const tragion = m.stature - m.sections.head.tragionBelowVertex
      if (!(base > chin + marks.mastoidTip * m.headHeight && base < tragion)) out.push('skull base between the mastoid tip and the ear canal (the tragion)')
      if (!(base > chin)) out.push('head joint above the chin')
      const neck = base - y(sk, 'neck')
      if (Math.abs(neck - m.neck) > 1e-9) out.push('neck length = skull base to C7')
      if (neck / m.stature < range.min || neck / m.stature > range.max) out.push(`neck length ${(neck * 100).toFixed(1)} cm outside ${range.min}-${range.max} of the stature`)
      // the jaw hinges at the temporomandibular joint, at the tragion's height (it was the head joint itself, the skull base: the chin swung into the neck)
      if (Math.abs(y(sk, 'jaw') - tragion) > 1e-9) out.push('jaw hinge at the tragion height')
      return out
    })
    expect(count).toBeGreaterThan(2000)
    expect(failed).toEqual([])
  })

  it('inclines the neck base: C7 behind, the sternal notch in front, and a front neck length from the chin within the sourced range of the sex', () => {
    const row = (id: string, sex: 'M' | 'F'): number => {
      const rows = anthropometry.lengths.filter((r) => r.id === id && r.landmark === 'surface' && (id === 'headHeight' ? r.source === 'S1' : r.source === 'S4'))
      return (rows.find((r) => r.population === sex) ?? rows.find((r) => r.population === 'M'))!.fraction
    }
    const sourced = { male: 1 - row('headHeight', 'M') - row('suprasternaleHeight', 'M'), female: 1 - row('headHeight', 'F') - row('suprasternaleHeight', 'F') }
    const { count, failed } = collect(({ m, sk }) => {
      const out: string[] = []
      const base = m.sections.torso.neckBase
      if (!(base.frontHeight !== undefined && base.frontHeight < base.height)) out.push('neck base front under the back')
      if (base.frontHeight !== m.suprasternaleHeight || base.height !== m.cervicaleHeight) out.push('neck base heights are the sternal notch and C7')
      if (!(m.frontNeck > 0)) out.push(`front neck ${(m.frontNeck * 100).toFixed(2)} cm not positive`)
      if (Math.abs(m.frontNeck - (m.stature - m.headHeight - m.suprasternaleHeight)) > 1e-12) out.push('front neck = menton to suprasternale')
      if (m.age >= 18 && Math.abs(m.frontNeck / m.stature - sourced[m.sex]) > 1e-9) out.push(`adult front neck ${(m.frontNeck / m.stature).toFixed(4)} of stature, sourced ${sourced[m.sex].toFixed(4)}`)
      // the back neck (skull base to C7) is the skeleton's neck as before
      if (Math.abs(y(sk, 'head') - y(sk, 'neck') - m.neck) > 1e-9) out.push('back neck = skull base to C7')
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

  it('never makes a joint wider than the limb section beside it along the axis the bone end is measured on, and the bone ends never move with fat or muscle', () => {
    const { count, failed } = collect(({ m }) => {
      const s = m.sections
      const fit = (...parts: readonly { readonly breadth: number; readonly depth: number }[]): number => Math.min(...parts.flatMap((p) => [p.breadth, p.depth]))
      const limit = {
        shoulder: fit(s.upperArm.proximal),
        elbow: Math.min(extentsOf('upperArm', s.upperArm.distal).x, extentsOf('forearm', s.forearm.proximal).x),
        wrist: s.forearm.distal.breadth,
        hip: fit(s.thigh.proximal),
        knee: Math.min(s.thigh.distal.breadth, s.shank.proximal.breadth),
        ankle: s.shank.distal.breadth,
        knuckle: Math.min(s.hand.fingerSpacing, s.hand.thickness),
      }
      const out = JOINT_SIZE_IDS.filter((id) => s.joints[id] > limit[id] + 1e-9).map((id) => `joint ${id} ${(s.joints[id] * 100).toFixed(2)} cm over ${(limit[id] * 100).toFixed(2)} cm`)
      return out
    })
    expect(count).toBeGreaterThan(2000)
    expect(failed).toEqual([])
  })

  it('keeps the bone ends of one body the same at every build and muscle: elbow, wrist, knee and ankle are bone breadths', () => {
    for (const stature of sweepStatures()) for (const sex of SEXES) for (const group of AGE_GROUPS) {
      const slim = bodyMeasuresOf({ stature, sex, age: group.years, build: 0.68, muscularity: 'weak' })
      const full = bodyMeasuresOf({ stature, sex, age: group.years, build: 1.35, muscularity: 'strong' })
      for (const id of ['elbow', 'wrist', 'knee', 'ankle'] as const) expect(slim.sections.joints[id], `${sex} H${stature} age${group.years} ${id}`).toBeCloseTo(full.sections.joints[id], 12)
    }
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

  it('rests the whole arm (upper arm, forearm, hand) against the trunk and the thigh: touching and pressing into the soft tissue by the declared share at most, tilted outward by a declared per-body angle where the body needs it', () => {
    const { maxAbductionDeg: cap, tissue, boneShaftOfEnd, axillaOfChest, handSoftShare } = estimates.sections.armRest
    const { count, failed } = collect(({ m, sk }) => {
      const out: string[] = []
      const s = m.sections
      // the recipe never asks for a build the cap cannot rest: bodies past the people catalogue's fullest build (1.18) may sit AT the cap but never beyond it
      if (m.armRestAbduction < 0 || m.armRestAbduction > cap) out.push(`rest abduction ${m.armRestAbduction.toFixed(2)} outside 0-${cap}`)
      if (m.build <= 1.18 && m.armRestAbduction >= cap) out.push(`rest abduction at the cap ${cap} on a catalogue build`)
      const handX = extentsOf('hand', { breadth: s.hand.breadth, depth: s.hand.thickness }).x
      const wristAlong = m.upperArm + m.forearm
      // the upper arm's inner edge and medial soft tissue as measured on BodyParts3D: at a share t of it the medial skin lies medial / (lateral + medial) of the breadth from the
      // joint line, and the humeral shaft lies `shaftLateral` (of the upper arm) lateral of that line
      const arm = ANTHROPOMETRY_REFERENCE.body.armSections
      const tableAt = (values: readonly number[], t: number): number => {
        if (t <= arm.t[0]!) return values[0]!
        for (let i = 1; i < arm.t.length; i++) if (t <= arm.t[i]!) return values[i - 1]! + ((values[i]! - values[i - 1]!) * (t - arm.t[i - 1]!)) / (arm.t[i]! - arm.t[i - 1]!)
        return values[values.length - 1]!
      }
      const medialShare = (t: number): number => tableAt(arm.medial, t) / (tableAt(arm.lateral, t) + tableAt(arm.medial, t))
      const stations: { along: number; x: number; soft: number }[] = []
      for (const st of ['proximal', 'mid', 'distal'] as LimbStationId[]) {
        const w = extentsOf('upperArm', s.upperArm[st]).x
        const t = s.upperArm[st].at
        stations.push({ along: t * m.upperArm, x: w, soft: Math.max(0, w * medialShare(t) + tableAt(arm.shaftLateral, t) * m.upperArm - (boneShaftOfEnd * (s.joints.shoulder + (s.joints.elbow - s.joints.shoulder) * t)) / 2) })
      }
      for (const st of ['proximal', 'mid', 'distal'] as LimbStationId[]) {
        const w = extentsOf('forearm', s.forearm[st] as LimbSection).x
        stations.push({ along: m.upperArm + s.forearm[st].at * m.forearm, x: w, soft: Math.max(0, (w - boneShaftOfEnd * (s.joints.elbow + (s.joints.wrist - s.joints.elbow) * s.forearm[st].at)) / 2) })
      }
      const at = (along: number, key: 'x' | 'soft'): number => {
        if (along <= stations[0]!.along) return stations[0]![key]
        for (let i = 1; i < stations.length; i++) {
          const a = stations[i - 1]!
          const b = stations[i]!
          if (along <= b.along) return a[key] + ((b[key] - a[key]) * (along - a.along)) / (b.along - a.along)
        }
        return stations[stations.length - 1]![key]
      }
      // the arm axis from the shoulder to the wrist, read off the skeleton
      const sh = { x: x(sk, 'shoulderL'), y: y(sk, 'shoulderL') }
      const wr = { x: x(sk, 'wristL'), y: y(sk, 'wristL') }
      const tilt = Math.atan2(wr.x - sh.x, sh.y - wr.y)
      if (Math.abs((tilt * 180) / Math.PI - m.armRestAbduction) > 1e-9) out.push('the skeleton arm hangs at the declared angle')
      // the body beside the arm: the armpit (cited axilla height, the chest narrowed), the torso levels from the chest down, then the thigh sections along the skeleton's leg
      const hip = { x: x(sk, 'hipL'), y: y(sk, 'hipL') }
      const knee = { x: x(sk, 'kneeL'), y: y(sk, 'kneeL') }
      const legLen = Math.hypot(knee.x - hip.x, knee.y - hip.y)
      const legTilt = Math.atan2(knee.x - hip.x, hip.y - knee.y)
      const trunkSoft = (level: { breadth: number; caliperBreadth?: number }, scale = 1): number => (level.caliperBreadth === undefined ? 0 : Math.max(0, (level.breadth - level.caliperBreadth) / 2) * scale)
      const axilla = ANTHROPOMETRY_REFERENCE.lengths.find((row) => row.id === 'axillaHeight' && row.population === (m.sex === 'male' ? 'M' : 'F'))!.fraction * m.stature
      const profile = [
        { y: axilla, half: (s.torso.chest.breadth * axillaOfChest) / 2, soft: trunkSoft(s.torso.chest, axillaOfChest) },
        ...(['chest', 'underbust', 'waist', 'iliacCrest', 'hips'] as const).map((id) => ({ y: s.torso[id].height, half: s.torso[id].breadth / 2, soft: trunkSoft(s.torso[id]) })),
        ...(['proximal', 'mid', 'distal'] as LimbStationId[]).map((st) => {
          const along = s.thigh[st].at * m.thigh
          const half = s.thigh[st].breadth / (2 * Math.cos(legTilt))
          return { y: hip.y - along * Math.cos(legTilt), half: hip.x - (s.thigh[st].medial ?? 0) + along * Math.sin(legTilt) + half, soft: Math.max(0, half - (boneShaftOfEnd * s.joints.hip) / 2) }
        }),
      ].sort((a, b) => b.y - a.y)
      if (Math.abs(legLen - m.thigh) > 1e-9) out.push('the skeleton leg keeps its thigh length')
      // the half breadth through the levels as the trunk is drawn (the monotone cubic of the mannequin's outline), the soft tissue between them linearly
      const halfAt = monotone(profile.map((p) => -p.y), profile.map((p) => p.half))
      const bodyAt = (height: number, key: 'half' | 'soft'): number => {
        if (key === 'half') return halfAt(-height)
        for (let i = 1; i < profile.length; i++) {
          const a = profile[i - 1]!
          const b = profile[i]!
          if (height >= b.y) return a[key] + ((b[key] - a[key]) * (a.y - height)) / (a.y - b.y)
        }
        return profile[profile.length - 1]![key]
      }
      // how far each point of the arm sits inside the body beyond what the soft tissue of the two sides lets it (positive: through the body)
      let worst = -Infinity
      let deepest = -Infinity
      const note = (height: number, inner: number, armSoft: number): void => {
        if (height > profile[0]!.y) return
        const pressed = bodyAt(height, 'half') - inner
        worst = Math.max(worst, pressed - tissue * (armSoft + bodyAt(height, 'soft')))
        deepest = Math.max(deepest, pressed)
      }
      // a body AT the cap is past what the people recipe makes (build over 1.18, checked above): the cap is the answer, not a rest
      if (m.armRestAbduction >= cap) return out
      for (let along = 0; along <= wristAlong; along += 0.01) {
        note(sh.y - along * Math.cos(tilt), sh.x + along * Math.sin(tilt) - (at(along, 'x') * (along <= m.upperArm ? medialShare(along / m.upperArm) : 0.5)) / Math.cos(tilt), at(along, 'soft'))
      }
      // the hand hangs straight down from the wrist, palm thickness to the finger roots then a finger breadth
      for (let down = 0; down <= m.handLength; down += 0.01) {
        const half = (down <= estimates.fractions.metacarpalAtOfHand.value * m.handLength ? handX : s.hand.fingerBreadth) / 2
        note(wr.y - down, wr.x - half, half * handSoftShare)
      }
      if (Math.abs(x(sk, 'middleMCPL') - wr.x) > 1e-12 || Math.abs(x(sk, 'indexDIPL') - wr.x) > 1e-12) out.push('the hand hangs straight down from the wrist')
      if (Math.abs(Math.max(0, deepest) - m.armRestPress) > 1e-3) out.push(`armRestPress ${(m.armRestPress * 1000).toFixed(1)} mm against the measured ${(Math.max(0, deepest) * 1000).toFixed(1)} mm`)
      if (worst > 1e-4) out.push(`arm presses into the trunk or thigh ${(worst * 1000).toFixed(2)} mm past the soft tissue`)
      // it RESTS: with the arm tilted at all, some point touches the body (the angle is the smallest one, not a gap kept)
      if (m.armRestAbduction > 0.1 && deepest < -0.002) out.push(`arm keeps a gap of ${(-deepest * 1000).toFixed(1)} mm to the body at ${m.armRestAbduction.toFixed(1)} degrees`)
      // the right arm is the mirror
      if (Math.abs(x(sk, 'wristR') + x(sk, 'wristL')) > 1e-12) out.push('right arm mirrors the left')
      return out
    })
    expect(count).toBeGreaterThan(2000)
    expect(failed).toEqual([])
  })

  it('puts the shoulder joints under the acromia and inside the deltoids', () => {
    const { count, failed } = collect(({ m, sk }) => {
      const out: string[] = []
      const spacing = x(sk, 'shoulderL') - x(sk, 'shoulderR')
      if (Math.abs(spacing - m.shoulderJointSpacing) > 1e-9) out.push('skeleton shoulders at the measured spacing')
      if (spacing > m.biacromial + 1e-9) out.push('shoulder joints outside the acromia')
      if (spacing + m.sections.upperArm.proximal.breadth > m.bideltoid + 1e-9) out.push('upper arm outside the deltoid')
      return out
    })
    expect(count).toBeGreaterThan(2000)
    expect(failed).toEqual([])
  })

  it('stands the legs at the angle the stance gives (the natural one within the declared cap, either way) and the thighs and shanks never cross the midline', () => {
    const cap = estimates.sections.legRest.maxAbductionDeg
    const { count, failed } = collect(({ m, sk }) => {
      const out: string[] = []
      const s = m.sections
      if (m.stance === 'natural' && Math.abs(m.legRestAbduction) > cap) out.push(`leg rest abduction ${m.legRestAbduction.toFixed(2)} outside -${cap} to ${cap}`)
      const hip = { x: x(sk, 'hipL'), y: y(sk, 'hipL') }
      const ankle = { x: x(sk, 'ankleL'), y: y(sk, 'ankleL') }
      const tilt = Math.atan2(ankle.x - hip.x, hip.y - ankle.y)
      if (Math.abs((tilt * 180) / Math.PI - m.legRestAbduction) > 1e-9) out.push('the skeleton leg hangs at the declared angle')
      if (Math.abs(ankle.y - m.ankleHeight) > 1e-9) out.push('the abducted foot is not on the floor')
      for (const [along, section] of [...(['proximal', 'mid', 'distal'] as LimbStationId[]).map((st) => [s.thigh[st].at * m.thigh, s.thigh[st]] as const), ...(['proximal', 'mid', 'distal'] as LimbStationId[]).map((st) => [m.thigh + s.shank[st].at * m.shank, s.shank[st]] as const)]) {
        const inner = hip.x - ((section as LimbSection).medial ?? 0) + along * Math.sin(tilt) - section.breadth / (2 * Math.cos(tilt))
        if (inner < -1e-4) out.push(`leg section at ${(along * 100).toFixed(0)} cm crosses the midline by ${(-inner * 1000).toFixed(2)} mm`)
      }
      if (Math.abs(x(sk, 'ankleR') + x(sk, 'ankleL')) > 1e-12) out.push('right leg mirrors the left')
      return out
    })
    expect(count).toBeGreaterThan(2000)
    expect(failed).toEqual([])
  })

  it('leaves the medium adult under eight degrees off the body (the arm rests against the trunk)', () => {
    for (const [sex, stature] of [['male', 1.756], ['female', 1.628]] as const) {
      const m = bodyMeasuresOf({ stature, sex, age: 30 })
      // the sourced chest is narrow enough that the medium arm already clears it
      expect(m.armRestAbduction, sex).toBeGreaterThanOrEqual(0)
      expect(m.armRestAbduction, sex).toBeLessThan(8)
    }
  })
})
