import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { createToolClipPlayer, sampleClip } from '@adatechnology/game-contracts'
import { createArsenal } from '@adatechnology/game-weapons'
import { buildToolClips } from '../src/animation/clip-set'
import { blowbackPart, strokeOf } from '../src/animation/context'
import { MODEL_ENTRIES, buildWeaponModelById } from '../src/models'

const arsenal = createArsenal({ rules: { faults: false } })

/** Every pistol of the catalogue with a drawn model: the slide that does not cycle on one is a defect of the class. */
const pistols = [...arsenal.weapons.values()].filter((def) => def.action.kind === 'firearm' && def.action.family === 'pistol' && def.id in MODEL_ENTRIES)

const shotOf = (id: string) => {
  const model = buildWeaponModelById(THREE, id)
  const def = arsenal.weapons.get(id)
  if (!model || !def || def.action.kind !== 'firearm') throw new Error(`no model or def for ${id}`)
  const caseType = arsenal.calibers.get(def.action.caliber)?.caseType ?? 'pistol'
  const context = { parts: model.parts, family: model.parts.family, caseType, reloadFamily: def.action.family } as const
  return { model, clips: buildToolClips(context), part: blowbackPart(context) }
}

describe('the slide of every pistol cycles on each shot, the case leaving as it is back', () => {
  it('the catalogue has pistols to check', () => expect(pistols.length).toBeGreaterThan(10))

  it.each([1 / 60, 1 / 30, 0.05])('at frames of %f s every pistol draws its slide all the way back, the case flies on that frame, and it ends forward', (frame) => {
    const problems: string[] = []
    for (const def of pistols) {
      const { model, clips, part } = shotOf(def.id)
      const travel = strokeOf(model.parts)
      const drawn: Array<{ x: number; ejected: boolean }> = []
      let ejected = false
      const player = createToolClipPlayer({
        clips,
        rig: { setPartPose: (id, pose) => void (id === part && drawn.push({ x: pose.position?.[0] ?? 0, ejected })) },
        onEvent: (event) => void (event.type === 'eject_casing' && (ejected = true)),
      })
      player.apply({ type: 'play', clip: 'shot' })
      for (let i = 0; i < 20; i++) player.update(frame)
      const back = drawn.find((entry) => Math.abs(entry.x - travel) < 1e-5)
      if (!back) problems.push(`${def.id}: the slide is never drawn back (deepest ${Math.min(...drawn.map((entry) => entry.x))} of ${travel})`)
      else if (!back.ejected) problems.push(`${def.id}: the slide is back before the case leaves`)
      if (Math.abs(drawn[drawn.length - 1]?.x ?? 1) > 1e-5) problems.push(`${def.id}: the slide does not return`)
    }
    expect(problems).toEqual([])
  })

  it('the case leaves the port when the slide reaches the back of its stroke', () => {
    for (const def of pistols) {
      const { model, clips, part } = shotOf(def.id)
      const shot = clips.shot!
      const eject = shot.events?.find((event) => event.type === 'eject_casing')
      expect(eject, def.id).toBeDefined()
      expect(sampleClip(shot, part, eject!.t).position[0], def.id).toBeCloseTo(strokeOf(model.parts), 5)
    }
  })
})
