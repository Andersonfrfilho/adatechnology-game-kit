import { skeleton as pure } from '@adatechnology/game-characters'
import type { Survivor } from '@adatechnology/game-crowd'

import { createHeldRig } from '../mannequin'
import type { HairStyle, HeldRig, HeldTool, MannequinColors } from '../mannequin'
import type { CrowdSolve } from '../mannequin-gpu'
import type { AvatarDownSource, MannequinAvatar } from '../test-area/mannequin-avatar'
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
 *   (entered at the height the body was at: a crouched one does not stand up to fall) and held on its last posture; the body stays where and as it was drawn, the gun leaves the hands.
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
  const share = pure.fallProgressBelow(skeleton, pure.compileSequence(skeleton, animation), animation, 'knockout', height, (pose, t) => {
    pure.poseSkeleton(skeleton, pose, posed, false)
    pure.ground.placeGroundFrame(volume, animation, t, posed)
    return posed.position[pelvis + 1]!
  })
  return share * motion.duration
}

/**
 * The body of a dead survivor on the floor: the knockout fall thrown `direction` (the body's own frame), from the pose it had and the height it was at (`drawn`: the body as drawn last), then its
 * last posture for good. Null while the clip's keys are still being solved off the frame: the body goes on as it was until they are back.
 */
const deathFallOf = (skeleton: pure.Skeleton, animationOf: AnimationOf, drawn: pure.PosedSkeleton, direction: readonly [number, number], who: string): AvatarDownSource => {
  const request = { cause: 'knockout', direction, energy: 1 } as const
  const down = pure.fallClipsOf(request)!.down
  const seed = pure.fallSeedOf(request, who)
  let fall: { readonly motion: pure.FallMotion; readonly from: Float64Array; readonly entry: number; readonly laid: { readonly animation: pure.ground.GroundAnimation; t: number; readonly lids: number } } | null = null
  let seconds = 0
  return (pose, dt) => {
    if (!fall) {
      if (!pure.ground.groundKeysReady(skeleton, down)) return null
      const motion = pure.fallMotionOf(skeleton, pure.fallOf(skeleton, request, seed)!, undefined, true, seed)
      // the pose still holds what was drawn last: the fall starts from it
      const animation = animationOf(down) as pure.ground.GroundAnimation
      const entry = fallEntryOf(skeleton, animation, motion, drawn.position[skeleton.index.get('pelvis')! * 3 + 1]!)
      fall = { motion, from: Float64Array.from(pose), entry, laid: { animation, t: 0, lids: 1 } }
    }
    seconds += dt
    const { motion, from, entry } = fall
    fall.laid.t = motion.sample(entry + seconds, pose, from)
    // entered part way down, the pose it had gives way to the clip's over what is left of the way to the floor (the root's slots are the floor's: `placeGroundFrame`)
    const share = entry > 0 ? Math.min(1, seconds / (motion.duration - entry)) : 1
    if (share < 1) for (let k = 3; k < pose.length; k++) pose[k] = from[k]! + (pose[k]! - from[k]!) * share * share * (3 - 2 * share)
    return fall.laid
  }
}

export function createSurvivorBodies(options: SurvivorBodiesOptions): SurvivorBodies {
  const looks = options.looks ?? DEFAULT_LOOKS
  const groundAt = options.groundAt ?? (() => 0)
  const crouchers = options.crouchers ?? ((index: number) => index % 2 === 1)
  const solve = options.solve ?? solveHere
  let alive = true
  const entries: Array<{ readonly avatar: MannequinAvatar; readonly animationOf: AnimationOf; readonly rig: HeldRig; holding: boolean; crouch: boolean }> = options.survivors.map((survivor, index) => {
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
    for (const { down } of Object.values(pure.KNOCKOUT_CLIPS)) {
      askGroundKeys(avatar.skeleton, down, animationOf, solve, () => alive, () => {
        if (alive && pure.ground.groundKeysReady(avatar.skeleton, down)) pure.fallRateOf(avatar.skeleton, down)
      })
    }
    return { avatar, animationOf, rig, holding: true, crouch: false }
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
          avatar.setDown(deathFallOf(avatar.skeleton, entry.animationOf, avatar.drawn, [survivor.blowX * c - survivor.blowZ * s, survivor.blowX * s + survivor.blowZ * c], survivor.id))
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
