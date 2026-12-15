import { skeleton as pure } from '@adatechnology/game-characters'
import { createHeldRig, createMannequin } from '@adatechnology/game-characters-three'
import { mannequinMeasuresOf, mannequinRowOf } from '@adatechnology/game-characters-three/testing'
import { createArsenal } from '@adatechnology/game-weapons'
import { coincidentFacesOf } from '@adatechnology/game-shapes-three'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createMannequinTools } from '../src/mannequin-tools'

/**
 * The mannequin with a weapon in its closed hand, posed at the moment of the blow, passes through `coincidentFacesOf` (`CLAUDE.md` §13): the weapon adds no pair of faces on one plane to the
 * body's own (the body's are the ledger of game-characters-three; a new piece has zero). Both hands, the right and the left, for every weapon and the shovel.
 * (The case lives here, not in game-characters-three's catalog: that package does not know the weapons.)
 */
const arsenal = createArsenal()
const tools = createMannequinTools({ arsenal })
const skeleton = pure.buildSkeleton(mannequinMeasuresOf(mannequinRowOf().find((entry) => entry.id === 'average_m')!))
const catalogue = pure.bodyAnimationsOf(skeleton)
const CLIPS = ['knife_slash', 'knife_stab', 'bat_swing', 'shovel_swing', 'shovel_dig'] as const

const hitsAt = (clip: string, weapon: string | null, blow: string, side: 'R' | 'L'): number => {
  const mannequin = createMannequin(skeleton, { THREE })
  const animation = catalogue.find((entry) => entry.id === clip)!
  const pose = pure.createPose(skeleton)
  const posed = pure.createPosedSkeleton(skeleton)
  pure.samplePose(pure.compileSequence(skeleton, animation), animation.events.find((event) => event.type === 'impact')?.t ?? animation.duration / 2, pose)
  pure.poseSkeleton(skeleton, pose, posed)
  const tool = weapon ? tools.create(THREE, weapon, side, 1) : null
  const rig = tool ? createHeldRig(skeleton, mannequin, tool) : null
  if (rig && tool) rig.apply(pose, posed, tool.motionOf(blow) ?? null, (animation.events.find((event) => event.type === 'impact')?.t ?? animation.duration / 2) / animation.duration)
  mannequin.apply(posed)
  mannequin.root.updateMatrixWorld(true)
  const hits = coincidentFacesOf(mannequin.root as never, { maxHits: Number.POSITIVE_INFINITY }).length
  rig?.dispose()
  mannequin.dispose()
  return hits
}

describe('the weapon in the closed hand of the mannequin has no coincident faces', () => {
  const cases = CLIPS.flatMap((clip) => tools.toolsFor(clip).flatMap((choice) => choice.blows.flatMap((blow) => (['R', 'L'] as const).map((side) => [`mannequin+arma/${choice.id}/${clip}/${blow.id}/${side}`, clip, choice.id, blow.id, side] as const))))
  it.each(cases)('%s', { timeout: 120000 }, (_name, clip, weapon, blow, side) => {
    expect(hitsAt(clip, weapon, blow, side), 'coincident faces added by the weapon').toBeLessThanOrEqual(hitsAt(clip, null, blow, side))
  })
})
