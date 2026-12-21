import type { Survivor } from '@adatechnology/game-crowd'

import { createHeldRig } from '../mannequin'
import type { HairStyle, HeldRig, HeldTool, MannequinColors } from '../mannequin'
import type { CrowdSolve } from '../mannequin-gpu'
import type { MannequinAvatar } from '../test-area/mannequin-avatar'
import type { THREE_NS, Three } from '../three'
import { createPlayerMannequin } from './player-mannequin'
import type { PlayerMannequinBody } from './player-mannequin'

/**
 * The armed survivors of `game-crowd` (`createSurvivors`) drawn as mannequins with their gun in the hands: each survivor is the player's own body (`createPlayerMannequin`, the same avatar:
 * CLAUDE.md §17) with the gun of `game-weapons-three` (`createFirearmInHand`, given as `toolOf`: this package does not import it) held by `createHeldRig` (the arms reach its grips, the
 * fingers close on them, the gun placed from the shoulders the way the player's gun is). What the survivor does picks what the body plays:
 * - aiming and firing: the gun shouldered on the target, the neck and the chest following the aim's pitch, each round kicking the gun into the shoulder (`HeldTool.update`, the arms follow);
 *   every other survivor (`crouchers`) fires from a crouch behind the cover, the knees bent;
 * - reloading or clearing a stoppage: crouched behind the cover, the gun turned and lowered, the support hand at the magazine (`HeldTool.update`);
 * - moving to a spot: the walk or the run of the catalogue by its speed, the gun carried;
 * - dead: the knockout fall of the avatar (never `lie_down`), held on the floor; the gun leaves the hands.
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

export function createSurvivorBodies(options: SurvivorBodiesOptions): SurvivorBodies {
  const looks = options.looks ?? DEFAULT_LOOKS
  const groundAt = options.groundAt ?? (() => 0)
  const crouchers = options.crouchers ?? ((index: number) => index % 2 === 1)
  const entries: Array<{ readonly avatar: MannequinAvatar; readonly rig: HeldRig; holding: boolean }> = options.survivors.map((survivor, index) => {
    const look = looks[index % looks.length] as SurvivorLook
    const avatar = createPlayerMannequin({ THREE: options.THREE, body: look.body, ...(look.colors ? { colors: look.colors } : {}), ...(look.hair ? { hair: look.hair } : {}), ...(options.solve ? { solve: options.solve } : {}) })
    avatar.root.name = `survivor:${survivor.id}`
    const rig = createHeldRig(avatar.skeleton, avatar.mannequin, options.toolOf(survivor, index))
    avatar.setHeld(rig)
    options.scene.add(avatar.root)
    return { avatar, rig, holding: true }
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
        }
        avatar.root.position.set(survivor.x, groundAt(survivor.x, survivor.z), survivor.z)
        // the mannequin looks down its +z; the survivor's yaw is the crowd's (forward (sin, cos))
        avatar.root.rotation.set(0, survivor.yaw, 0)
        const busy = survivor.state === 'reload' || survivor.state === 'clear'
        if (entry.holding) entry.rig.tool.update?.(dt, { fired: survivor.fired, reloading: busy })
        const crouch = survivor.alive && survivor.state !== 'move' && (busy || crouchers(index))
        avatar.update(dt, { speed: survivor.speed, running: survivor.state === 'move' && survivor.speed > 2.5, crouch, down: !survivor.alive, pitch: survivor.alive ? survivor.pitch : 0 })
      }
    },
    dispose() {
      for (const entry of entries) {
        if (entry.holding) entry.rig.dispose()
        entry.avatar.root.removeFromParent()
        entry.avatar.dispose()
      }
    },
  }
}
