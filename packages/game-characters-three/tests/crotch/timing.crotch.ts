import { readFileSync, writeFileSync } from 'node:fs'
import { Session } from 'node:inspector'
import { join } from 'node:path'

import { skeleton as pure } from '@adatechnology/game-characters'
import * as THREE from 'three'
import { it } from 'vitest'

import { createMannequin } from '../../src/mannequin'
import { MANNEQUIN_ROW } from '../helpers/mannequin-row'

/**
 * The cost of the lower trunk of the 9 bodies (spec 027 phase 0, plano-virilha.md section 6.1; rules section 15: valid only with the machine's 1-minute load under 4, which is written beside every
 * figure). Builds each body BUILDS times, then poses it through the walk FRAMES times, under the V8 sampling profiler, and reads the inclusive time of `lowerTrunk` (the build of the surface) and
 * `skinLower` (its skinning, once per frame) from the profile. Writes timing-virilha.json into CROTCH_OUT. Not a guard. Run: pnpm test:crotch tests/crotch/timing.crotch.ts
 */
const BUILDS = 20
const FRAMES = 300
const out = process.env.CROTCH_OUT ?? join(process.env.HOME ?? '', 'Documents/personal/bugs-prints/golpe-antebraco/anatomia/boneco/base-virilha')
const load = (): number => Number(readFileSync('/proc/loadavg', 'utf8').split(' ')[0])

type ProfileNode = { id: number; callFrame: { functionName: string }; children?: number[] }
type Profile = { nodes: ProfileNode[]; samples: number[]; timeDeltas: number[] }

const profiled = (work: () => void): Profile => {
  const session = new Session()
  session.connect()
  let result: Profile | undefined
  session.post('Profiler.enable')
  session.post('Profiler.setSamplingInterval', { interval: 100 })
  session.post('Profiler.start')
  work()
  session.post('Profiler.stop', (_error, { profile }) => {
    result = profile as Profile
  })
  session.disconnect()
  return result!
}

/** Milliseconds of every sample under a node named `name` (inclusive). */
const inclusiveMs = (profile: Profile, name: string): number => {
  const byId = new Map(profile.nodes.map((n) => [n.id, n] as const))
  const parent = new Map<number, number>()
  for (const n of profile.nodes) for (const c of n.children ?? []) parent.set(c, n.id)
  let total = 0
  profile.samples.forEach((id, i) => {
    for (let at: number | undefined = id; at !== undefined; at = parent.get(at)) {
      if (byId.get(at)!.callFrame.functionName === name) {
        total += profile.timeDeltas[i]! / 1000
        break
      }
    }
  })
  return total
}

it('writes the timing of the 9 bodies', () => {
  const rows: Record<string, unknown>[] = []
  for (const body of MANNEQUIN_ROW) {
    const skeleton = pure.buildSkeleton(pure.bodyMeasuresOf({ stature: body.stature, sex: body.sex, age: body.age, build: body.build, muscularity: body.muscularity }))
    createMannequin(skeleton, { THREE }).dispose()
    const loadBuild = load()
    const built = profiled(() => {
      for (let i = 0; i < BUILDS; i++) createMannequin(skeleton, { THREE }).dispose()
    })
    const mannequin = createMannequin(skeleton, { THREE })
    const walk = pure.compileSequence(skeleton, pure.DEMO_SEQUENCES.find((s) => s.id === 'walk')!)
    const pose = pure.createPose(skeleton)
    const posed = pure.createPosedSkeleton(skeleton)
    const loadFrame = load()
    const posedProfile = profiled(() => {
      for (let f = 0; f < FRAMES; f++) {
        pure.sampleSequence(walk, (f / FRAMES) * walk.sequence.duration, pose)
        pure.poseSkeleton(skeleton, pose, posed)
        mannequin.apply(posed)
      }
    })
    mannequin.dispose()
    const round = (v: number): number => Number(v.toFixed(3))
    rows.push({
      body: body.id,
      load_1min_at_build: loadBuild,
      load_1min_at_frames: loadFrame,
      createMannequin_ms: round(inclusiveMs(built, 'createMannequin') / BUILDS),
      lowerTrunk_build_ms: round(inclusiveMs(built, 'lowerTrunk') / BUILDS),
      apply_whole_body_ms_per_frame: round(inclusiveMs(posedProfile, 'apply') / FRAMES),
      skinLower_ms_per_frame: round(inclusiveMs(posedProfile, 'skinLower') / FRAMES),
    })
  }
  writeFileSync(join(out, 'timing-virilha.json'), `${JSON.stringify({ builds: BUILDS, frames: FRAMES, valid_per_rule_15: rows.every((r) => (r.load_1min_at_build as number) < 4 && (r.load_1min_at_frames as number) < 4), rows }, null, 2)}\n`)
})
