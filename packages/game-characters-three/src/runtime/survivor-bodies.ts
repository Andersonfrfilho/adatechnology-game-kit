import { skeleton as pure } from '@adatechnology/game-characters'
import type { Survivor } from '@adatechnology/game-crowd'

import { createHeldRig } from '../mannequin'
import type { HairStyle, HeldRig, HeldTool, MannequinColors } from '../mannequin'
import type { CrowdSolve } from '../mannequin-gpu'
import type { AvatarDownSource, MannequinAvatar } from '../avatar/mannequin-avatar'
import type { THREE_NS, Three } from '../three'
import { animationsFor, askGroundKeys, createPlayerMannequin, solveHere } from './player-mannequin'
import type { PlayerMannequinBody } from './player-mannequin'

/**
 * The armed survivors of `game-crowd` (`createSurvivors`) drawn as mannequins with their gun in the hands: each survivor is the player's own body (`createPlayerMannequin`, the same avatar:
 * CLAUDE.md §17) with the gun of `game-weapons-three` (`createFirearmInHand`, given as `toolOf`: this package does not import it) held by `createHeldRig` (the arms reach its grips, the
 * fingers close on them, the gun placed from the shoulders the way the player's gun is). What the survivor does picks what the body plays:
 * - aiming and firing: the gun shouldered on the target, the neck and the chest following the aim's pitch, each round kicking the gun into the shoulder (`HeldTool.update`, the arms follow);
 *   every other survivor (`crouchers`) fires from a crouch behind the cover, the knees bent;
 * - reloading or clearing a stoppage: crouched behind the cover, the gun turned and lowered, the support hand at the magazine (`HeldTool.update`);
 * - moving to a spot: the walk or the run of the catalogue by its speed, the gun carried;
 * - dead: the knockout fall of the SDK (`fallOf`, its motion by `fallMotionOf`: never `lie_down`), to the side the attack throws it (`Survivor.blowX`/`blowZ`), blended from the pose it died in
 *   (entered at the height the body was at; crouched and thrown to a side it is a fall of its own, `KNOCKOUT_CROUCHED_CLIPS`: neither stands up to fall) and held on its last posture; the body stays where and as it was drawn, the gun leaves the hands.
 */

export type SurvivorLook = { readonly body: PlayerMannequinBody; readonly colors?: Partial<MannequinColors>; readonly hair?: HairStyle }

export type SurvivorBodiesOptions = {
  readonly THREE: Three
  readonly scene: THREE_NS.Object3D
  /** The survivors as `createSurvivors` keeps them (read every frame). */
  readonly survivors: readonly Survivor[]
  /** The gun a survivor holds, made with the host's three (`createFirearmInHand` of `game-weapons-three` fits). */
  readonly toolOf: (survivor: Survivor, index: number) => HeldTool
  /** The body of each survivor (default a man and a woman in turn, the adult medians). */
  readonly looks?: readonly SurvivorLook[]
  readonly groundAt?: (x: number, z: number) => number
  readonly solve?: CrowdSolve
  /** Whether the survivor at `index` fires from a crouch (default every second one). */
  readonly crouchers?: (index: number) => boolean
}

export type SurvivorBodies = {
  /** The bodies in the order of the survivors. */
  readonly bodies: readonly MannequinAvatar[]
  /** One frame of the drawing. */
  update(dt: number): void
  dispose(): void
}

const DEFAULT_LOOKS: readonly SurvivorLook[] = [{ body: { sex: 'male' } }, { body: { sex: 'female' } }]

type AnimationOf = ReturnType<typeof animationsFor>

/**
 * Seconds into the fall at which its pelvis is as low as `height`: a body that dies crouched is that far down already, and started from the top of the clip it would stand up to fall.
 * 0 for a body as high as the clip begins.
 */
const fallEntryOf = (skeleton: pure.Skeleton, animation: pure.ground.GroundAnimation, motion: pure.FallMotion, height: number): number => {
  const posed = pure.createPosedSkeleton(skeleton)
  const volume = pure.ground.groundOf(skeleton).volume
  const pelvis = skeleton.index.get('pelvis')! * 3
  const pose = pure.createPose(skeleton)
  const heightAt = (seconds: number): number => {
    const t = motion.sample(seconds, pose)
    pure.poseSkeleton(skeleton, pose, posed, false)
    pure.ground.placeGroundFrame(volume, animation, t, posed)
    return posed.position[pelvis + 1]!
  }
  if (heightAt(0) <= height) return 0
  let above = 0
  let below = motion.duration
  for (let step = 0; step < 12; step++) {
    const middle = (above + below) / 2
    if (heightAt(middle) > height) above = middle
    else below = middle
  }
  return below
}

/** The share of a crouched fall its own pose takes to give way to the clip's (chosen: in half of it the hands went at 6.6 m/s). */
const CROUCHED_BLEND = 0.7
/** How much slower than the clip a survivor falls to a side: its own variety (`fallSeedOf`) takes the head up to 1.1 % faster than the plain fall (14 ids, a man and a woman), and none may be faster. */
const SIDE_PACE = 0.985

/**
 * The body of a dead survivor on the floor: the knockout fall thrown `direction` (the body's own frame), from the pose it had and the height it was at (`drawn`: the body as drawn last), then its
 * last posture for good. A body already down to some of the clip's height plays what is left of it over the time of a whole fall, its pose giving way to the clip's on the way. `slide` is where
 * the body's root goes from its place, so that the first frame draws it where it was and it ends where it stood. Null while the clip's keys are still being solved off the frame: the body goes
 * on as it was until they are back.
 */
const deathFallOf = (skeleton: pure.Skeleton, animationOf: AnimationOf, drawn: pure.PosedSkeleton, direction: readonly [number, number], who: string): { readonly source: AvatarDownSource; readonly slide: { x: number; z: number } } => {
  const request = { cause: 'knockout', direction, energy: 1 } as const
  const side = pure.knockoutSideOf(direction)
  const pelvis = skeleton.index.get('pelvis')! * 3
  // crouched already, thrown to a side: that fall is its own (the end of the standing one would lift it and carry it 70 cm over the floor)
  const crouched = side !== 'back' && drawn.position[pelvis + 1]! < pure.FALL_MEASURED_KNOCKOUT.pelvisBelow * skeleton.measures.stature
  const down: string = crouched ? pure.KNOCKOUT_CROUCHED_CLIPS[side] : pure.KNOCKOUT_CLIPS[side].down
  const pace = side === 'back' ? 1 : SIDE_PACE
  const seed = pure.fallSeedOf(request, who)
  const slide = { x: 0, z: 0 }
  const off = { x: 0, z: 0 }
  let fall: { readonly motion: pure.FallMotion; readonly from: Float64Array; readonly entry: number; readonly laid: { readonly animation: pure.ground.GroundAnimation; t: number; readonly lids: number } } | null = null
  let seconds = 0
  const source: AvatarDownSource = (pose, dt) => {
    if (!fall) {
      if (!pure.ground.groundKeysReady(skeleton, down)) return null
      const motion = pure.fallMotionOf(skeleton, { ...pure.fallOf(skeleton, request, seed)!, down, rate: pure.fallRateOf(skeleton, down) }, undefined, true, seed)
      const animation = animationOf(down) as pure.ground.GroundAnimation
      // the pose still holds what was drawn last: the fall starts from it
      const from = Float64Array.from(pose)
      const entry = crouched ? 0 : fallEntryOf(skeleton, animation, motion, drawn.position[pelvis + 1]!)
      // where the first frame would draw it (the pose it has, the clip's root and floor), against where it was drawn
      const first = pure.createPose(skeleton)
      const at = motion.sample(entry, first)
      first.set(from.subarray(3), 3)
      const posed = pure.createPosedSkeleton(skeleton)
      pure.poseSkeleton(skeleton, first, posed, false)
      pure.ground.placeGroundFrame(pure.ground.groundOf(skeleton).volume, animation, at, posed)
      off.x = drawn.position[pelvis]! - posed.position[pelvis]!
      off.z = drawn.position[pelvis + 2]! - posed.position[pelvis + 2]!
      fall = { motion, from, entry, laid: { animation, t: 0, lids: 1 } }
    }
    seconds += dt * pace
    const { motion, from, entry } = fall
    const share = Math.min(1, seconds / motion.duration)
    // out of a crouch the clip starts from one too: only the arms and the trunk are far from it, and they give way before it is down
    const given = crouched ? Math.min(1, share / CROUCHED_BLEND) : share
    const left = 1 - given * given * (3 - 2 * given)
    fall.laid.t = motion.sample(seconds + entry * (1 - share), pose, from)
    // the pose it had gives way to the clip's over the fall (a body entered part way down: the root's slots are the floor's, `placeGroundFrame`)
    if (crouched || entry > 0) for (let k = 3; k < pose.length; k++) pose[k] = pose[k]! + (from[k]! - pose[k]!) * left
    slide.x = off.x * left
    slide.z = off.z * left
    return fall.laid
  }
  return { source, slide }
}

export function createSurvivorBodies(options: SurvivorBodiesOptions): SurvivorBodies {
  const looks = options.looks ?? DEFAULT_LOOKS
  const groundAt = options.groundAt ?? (() => 0)
  const crouchers = options.crouchers ?? ((index: number) => index % 2 === 1)
  const solve = options.solve ?? solveHere
  let alive = true
  const entries: Array<{ readonly avatar: MannequinAvatar; readonly animationOf: AnimationOf; readonly rig: HeldRig; holding: boolean; crouch: boolean; slide: { readonly x: number; readonly z: number } | null }> = options.survivors.map((survivor, index) => {
    const look = looks[index % looks.length] as SurvivorLook
    const avatar = createPlayerMannequin({ THREE: options.THREE, body: look.body, ...(look.colors ? { colors: look.colors } : {}), ...(look.hair ? { hair: look.hair } : {}), ...(options.solve ? { solve: options.solve } : {}) })
    avatar.root.name = `survivor:${survivor.id}`
    const rig = createHeldRig(avatar.skeleton, avatar.mannequin, options.toolOf(survivor, index))
    avatar.setHeld(rig)
    options.scene.add(avatar.root)
    avatar.root.position.set(survivor.x, groundAt(survivor.x, survivor.z), survivor.z)
    avatar.root.rotation.set(0, survivor.yaw, 0)
    // the falls' keys are asked for now, their pace measured as they come back: nothing is solved in the frame it dies
    const animationOf = animationsFor(avatar.skeleton)
    for (const down of [...Object.values(pure.KNOCKOUT_CLIPS).map((clips) => clips.down), ...Object.values(pure.KNOCKOUT_CROUCHED_CLIPS)]) {
      askGroundKeys(avatar.skeleton, down, animationOf, solve, () => alive, () => {
        if (alive && pure.ground.groundKeysReady(avatar.skeleton, down)) pure.fallRateOf(avatar.skeleton, down)
      })
    }
    return { avatar, animationOf, rig, holding: true, crouch: false, slide: null }
  })
  return {
    bodies: entries.map((entry) => entry.avatar),
    update(dt) {
      for (let index = 0; index < entries.length; index++) {
        const entry = entries[index]!
        const survivor = options.survivors[index]!
        const { avatar } = entry
        if (!survivor.alive && entry.holding) {
          // the gun leaves the hands with the fall, for good: the rig lets it go and frees it (CLAUDE.md §8)
          entry.holding = false
          avatar.setHeld(null)
          entry.rig.dispose()
          // the body keeps the place and the turn it was drawn with (the blade of the gun too): the attack's way is read in that frame
          const c = Math.cos(avatar.root.rotation.y)
          const s = Math.sin(avatar.root.rotation.y)
          const fall = deathFallOf(avatar.skeleton, entry.animationOf, avatar.drawn, [survivor.blowX * c - survivor.blowZ * s, survivor.blowX * s + survivor.blowZ * c], survivor.id)
          entry.slide = fall.slide
          avatar.setDown(fall.source)
        }
        if (survivor.alive) {
          avatar.root.position.set(survivor.x, groundAt(survivor.x, survivor.z), survivor.z)
          // the mannequin looks down its +z; the survivor's yaw is the crowd's (forward (sin, cos))
          avatar.root.rotation.set(0, survivor.yaw, 0)
        }
        const busy = survivor.state === 'reload' || survivor.state === 'clear'
        if (entry.holding) entry.rig.tool.update?.(dt, { fired: survivor.fired, reloading: busy })
        if (survivor.alive) entry.crouch = survivor.state !== 'move' && (busy || crouchers(index))
        avatar.update(dt, { speed: survivor.speed, running: survivor.state === 'move' && survivor.speed > 2.5, crouch: entry.crouch, down: false, pitch: survivor.alive ? survivor.pitch : 0 })
        if (entry.slide) {
          // the fall's slide is in the body's frame
          const c = Math.cos(avatar.root.rotation.y)
          const s = Math.sin(avatar.root.rotation.y)
          avatar.root.position.x = survivor.x + entry.slide.x * c + entry.slide.z * s
          avatar.root.position.z = survivor.z - entry.slide.x * s + entry.slide.z * c
        }
      }
    },
    dispose() {
      alive = false
      for (const entry of entries) {
        if (entry.holding) entry.rig.dispose()
        entry.avatar.root.removeFromParent()
        entry.avatar.dispose()
      }
    },
  }
}
