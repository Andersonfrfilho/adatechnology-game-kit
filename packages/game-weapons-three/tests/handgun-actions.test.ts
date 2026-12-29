import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { sampleClip } from '@adatechnology/game-contracts'
import { createArsenal } from '@adatechnology/game-weapons'
import { buildToolClips } from '../src/animation/clip-set'
import { PISTOL_RELOAD } from '../src/animation/reload-clips'
import { lockedSlideOf, strokeOf } from '../src/animation/context'
import { CYLINDER_RATE, drawRevolver, revolverView } from '../src/fx/revolver-cylinder'
import { cylinderAngleOf } from '../src/models/cylinder-turn'
import { feedSourceOf } from '../src/fx/reload-feed'
import { placeInView } from '../src/fx/view-hold'
import { MODEL_ENTRIES, buildWeaponModelById } from '../src/models'
import { sightLineOf } from '../src/models/sight-line'
import { partRegistry } from '../src/models/part-registry'

const arsenal = createArsenal({ rules: { faults: false } })

/** Every pistol and revolver of the catalogue that has a drawn model: a defect of one is a defect of the class. */
const handguns = [...arsenal.weapons.values()].filter((def) => def.action.kind === 'firearm' && (def.action.family === 'pistol' || def.action.family === 'revolver') && def.id in MODEL_ENTRIES)
const pistols = handguns.filter((def) => def.action.kind === 'firearm' && def.action.family === 'pistol')
const revolvers = handguns.filter((def) => def.action.kind === 'firearm' && def.action.family === 'revolver')

const clipsOf = (id: string) => {
  const model = buildWeaponModelById(THREE, id)
  const def = arsenal.weapons.get(id)
  if (!model || !def || def.action.kind !== 'firearm') throw new Error(`no model or def for ${id}`)
  const caliber = arsenal.calibers.get(def.action.caliber)
  const context = { parts: model.parts, family: model.parts.family, caseType: caliber?.caseType ?? 'pistol', reloadFamily: def.action.family } as const
  return { model, clips: buildToolClips(context), context }
}

describe('the catalogue has handguns to check', () => {
  it('has pistols and revolvers', () => {
    expect(pistols.length).toBeGreaterThan(10)
    expect(revolvers.length).toBeGreaterThanOrEqual(4)
  })
})

describe('pistol reload', () => {
  it('every pistol with a slide racks it on a reload from empty: on the slide stop through the swap, pulled off it to the back of the stroke, then let go forward, with the sound of it', () => {
    const problems: string[] = []
    for (const def of pistols) {
      const { model, clips } = clipsOf(def.id)
      const clip = clips.reload_empty
      if (!model.parts.slide || !clip) continue
      const travel = strokeOf(model.parts)
      const locked = lockedSlideOf(model.parts)
      const at = (time: number) => sampleClip(clip, 'slide', time).position?.[0] ?? 0
      const { rackAt, pull, release } = PISTOL_RELOAD
      if (!(locked > travel + 1e-4 && locked < -1e-4)) problems.push(`${def.id}: the slide stop does not hold the slide short of the rear of its stroke (${locked} of ${travel})`)
      if (Math.abs(at(0.3) - locked) > 1e-6) problems.push(`${def.id}: the slide is not on the slide stop while the magazine is changed (${at(0.3)})`)
      if (Math.abs(at(rackAt + pull) - travel) > 1e-6) problems.push(`${def.id}: the rack does not pull the slide to the back of its stroke (${at(rackAt + pull)} of ${travel})`)
      if (!(at(rackAt + pull / 2) < locked - 1e-5)) problems.push(`${def.id}: the slide does not go back while the hand pulls it (${at(rackAt + pull / 2)})`)
      if (Math.abs(at(clip.duration) - 0) > 1e-6) problems.push(`${def.id}: the slide ends the reload at ${at(clip.duration)}, not forward`)
      const middle = at(rackAt + pull + release / 2)
      if (!(middle > travel + 1e-6 && middle < -1e-6)) problems.push(`${def.id}: the slide is not running home after the rack (${middle})`)
      if (!clip.events?.some((event) => event.type === 'sound' && event.data?.id === 'slide_release')) problems.push(`${def.id}: no slide sound`)
    }
    expect(problems).toEqual([])
  })

  it('the last round leaves the slide on the slide stop, where a pistol picked up empty has it', () => {
    for (const def of pistols) {
      const { model, clips } = clipsOf(def.id)
      const last = clips.shot_last
      if (!model.parts.slide || !last) continue
      expect(sampleClip(last, 'slide', last.duration).position?.[0], def.id).toBeCloseTo(lockedSlideOf(model.parts), 6)
    }
  })

  it('a tactical reload does not touch the slide', () => {
    for (const def of pistols) {
      const { clips } = clipsOf(def.id)
      expect(clips.reload?.keys.some((key) => key.parts?.slide), def.id).toBe(false)
    }
  })

  it('every pistol reload has an arc: the gun cants and rises while the magazine falls, is level again at the end, and is pushed home', () => {
    const problems: string[] = []
    for (const def of pistols) {
      const { clips } = clipsOf(def.id)
      for (const id of ['reload', 'reload_empty']) {
        const clip = clips[id]
        if (!clip) continue
        const tilted = sampleClip(clip, undefined, 0.24).rotation ?? [0, 0, 0]
        const end = sampleClip(clip, undefined, clip.duration).rotation ?? [0, 0, 0]
        if (Math.abs(tilted[0]) < 0.3) problems.push(`${def.id}/${id}: no cant at the magazine drop (${tilted[0]})`)
        if (Math.abs(tilted[2]) < 0.15) problems.push(`${def.id}/${id}: no rise at the magazine drop (${tilted[2]})`)
        if (Math.abs(end[0]) + Math.abs(end[2]) > 1e-6) problems.push(`${def.id}/${id}: not level at the end`)
        const push = sampleClip(clip, undefined, PISTOL_RELOAD.pushAt + PISTOL_RELOAD.pushIn).position?.[1] ?? 0
        if (push > -PISTOL_RELOAD.push / 2) problems.push(`${def.id}/${id}: no push at the seat (${push})`)
      }
    }
    expect(problems).toEqual([])
  })
})

describe('revolver cylinder and hammer', () => {
  it('the support hand brings the rounds and works the cylinder while the shooting hand keeps the grip, for every revolver', () => {
    for (const def of revolvers) {
      const { model } = clipsOf(def.id)
      expect(feedSourceOf(model, def.id)?.hand, def.id).toBe('L')
    }
  })

  it('no revolver clip turns the cylinder: the viewmodel keeps its angle between shots', () => {
    for (const def of revolvers) {
      const { clips } = clipsOf(def.id)
      for (const [id, clip] of Object.entries(clips)) expect(clip.keys.some((key) => key.parts?.cylinder), `${def.id}/${id}`).toBe(false)
    }
  })

  it('every revolver has the cock and uncock clips and a shot from the cocked hammer that only drops it', () => {
    for (const def of revolvers) {
      const { model, clips } = clipsOf(def.id)
      expect(model.parts.hammer, def.id).toBeDefined()
      const cocked = sampleClip(clips.cock!, 'hammer', clips.cock!.duration).rotation?.[2] ?? 0
      expect(cocked, def.id).toBeGreaterThan(0.3)
      expect(sampleClip(clips.uncock!, 'hammer', 0).rotation?.[2] ?? 0, def.id).toBeCloseTo(cocked, 5)
      expect(sampleClip(clips.uncock!, 'hammer', clips.uncock!.duration).rotation?.[2] ?? 1, def.id).toBeCloseTo(0, 5)
      // the double action shot goes back before it falls; the cocked one starts back, where the thumb left it
      expect(sampleClip(clips.shot!, 'hammer', 0.05).rotation?.[2] ?? 0, def.id).toBeGreaterThan(0.3)
      expect(sampleClip(clips.shot_cocked!, 'hammer', 0).rotation?.[2] ?? 0, def.id).toBeCloseTo(cocked, 5)
    }
  })

  it('every revolver draws a head and a hole for every chamber, and the parts the clips name exist', () => {
    for (const def of revolvers) {
      const { model } = clipsOf(def.id)
      expect(model.parts.rounds?.length, def.id).toBe(model.parts.chambers?.length)
      expect(model.parts.chambers?.length, def.id).toBeGreaterThanOrEqual(5)
      expect([...partRegistry(model.parts).keys()], def.id).toContain('hammer')
    }
  })

  it('the heads show exactly the rounds the rule says are in the cylinder, for every revolver and every ammo count', () => {
    const problems: string[] = []
    for (const def of revolvers) {
      const { model } = clipsOf(def.id)
      const chambers = model.parts.chambers?.length ?? 0
      for (let ammo = 0; ammo <= chambers; ammo++) {
        drawRevolver(model.parts, revolverView({ chambers, ammo, cocked: false }), null, 0)
        const shown = model.parts.rounds?.filter((head) => head.visible).length
        if (shown !== ammo) problems.push(`${def.id}: ${shown} heads for ${ammo} rounds`)
      }
    }
    expect(problems).toEqual([])
  })

  it('each shot turns the cylinder one chamber for every revolver, whatever its number of chambers, and a cocked hammer has already turned it', () => {
    const problems: string[] = []
    for (const def of revolvers) {
      const { model } = clipsOf(def.id)
      const chambers = model.parts.chambers?.length ?? 0
      const way = model.parts.cylinderWay!
      const turn = (2 * Math.PI) / chambers
      const angleAt = (ammo: number, cocked: boolean): number => {
        drawRevolver(model.parts, revolverView({ chambers, ammo, cocked }), null, 0)
        return model.parts.cylinder?.rotation.x ?? 0
      }
      for (let ammo = chambers; ammo > 0; ammo--) {
        const step = way * (angleAt(ammo - 1, false) - angleAt(ammo, false))
        if (Math.abs(step - turn) > 1e-9) problems.push(`${def.id}: a shot turns ${step}, not ${turn}`)
      }
      if (Math.abs(angleAt(chambers, true) - angleAt(chambers - 1, false)) > 1e-9) problems.push(`${def.id}: a cocked hammer does not bring the next chamber`)
      if (Math.abs(angleAt(chambers, false) - cylinderAngleOf(chambers, 0, way)) > 1e-9) problems.push(`${def.id}: the first chamber is not at the barrel at rest`)
    }
    expect(problems).toEqual([])
  })

  it('the cylinder eases to its chamber and stops there', () => {
    const { model } = clipsOf(revolvers[0]!.id)
    const chambers = model.parts.chambers?.length ?? 0
    let eased: number | null = drawRevolver(model.parts, revolverView({ chambers, ammo: chambers, cocked: false }), null, 0)
    const view = revolverView({ chambers, ammo: chambers - 1, cocked: false })
    eased = drawRevolver(model.parts, view, eased, 1 / 60)
    expect(eased).toBeGreaterThan(0)
    expect(eased).toBeLessThan(1)
    for (let frame = 0; frame < (CYLINDER_RATE / 2) * 10; frame++) eased = drawRevolver(model.parts, view, eased, 1 / 60)
    expect(eased).toBe(1)
    expect(model.parts.cylinder?.rotation.x).toBeCloseTo(cylinderAngleOf(chambers, 1, model.parts.cylinderWay!), 9)
  })
})

describe('aimed down the sights in first person', () => {
  it('every handgun has its sights on the line of the eye and in the middle of the screen', () => {
    const problems: string[] = []
    for (const def of handguns) {
      const model = buildWeaponModelById(THREE, def.id)
      if (!model) continue
      const hand = new THREE.Group()
      const holder = new THREE.Group()
      holder.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2)
      hand.add(holder)
      holder.add(model.root)
      const camera = new THREE.PerspectiveCamera()
      const box = new THREE.Box3().setFromObject(model.root)
      const sights = model.parts.sights ?? []
      const sightLine = sightLineOf(THREE, model)
      placeInView({ THREE, hand, holder, camera, right: null, box, kind: 'handgun', aim: 1, offset: new THREE.Vector3(), sightLine })
      hand.updateMatrixWorld(true)
      const front = sights.map((sight) => new THREE.Box3().setFromObject(sight))
      if (front.length === 0) {
        problems.push(`${def.id}: no sights drawn`)
        continue
      }
      // the line over the sights is the line of the eye: the front sight's top on it, nothing of the sights above it
      const tip = model.root.localToWorld(sightLine.front.clone())
      if (Math.abs(tip.y) > 1e-4 || Math.abs(tip.x) > 1e-4) problems.push(`${def.id}: the front sight is (${tip.x}, ${tip.y}) m off the line of the eye`)
      const top = Math.max(...front.map((sight) => sight.max.y))
      // the front blade tilts with the line it is aimed along: its flat top rises a fraction of a millimetre over its length
      if (top > 5e-4) problems.push(`${def.id}: a sight stands ${top} m above the line of the eye`)
      for (const sight of front) if (Math.abs((sight.min.x + sight.max.x) / 2) > 0.003) problems.push(`${def.id}: a sight is off the middle of the screen (${(sight.min.x + sight.max.x) / 2})`)
    }
    expect(problems).toEqual([])
  })
})
