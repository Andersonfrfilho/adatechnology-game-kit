import type * as THREE_NS from 'three'
import { HAND_FIST, SMOKE_COLOR_OF_CAUSE, SmokeCause, SustainedFires } from '@adatechnology/game-contracts'
import type { EffectPose, EffectSink, HandPose, HostEvent, SustainedSource, ToolHand } from '@adatechnology/game-contracts'
import { discardObject3D } from '@adatechnology/game-shapes-three'
import type { Arsenal } from '@adatechnology/game-weapons'

import { buildWeaponModel } from '../weapon-item-model'
import type { ItemModels } from '../item-models'

/**
 * The lighting of a rag by hand (a molotov's, `ExplosiveDef.ignition`): the free hand brings the lighter it names (`ignition.with`, the arsenal's lighter, the same model as
 * the lighter held as a tool) up from the side to under the rag's tip, holds its flame there while the rag catches and takes it back down. Times are shares of the
 * lighting's seconds: up by `reach`, the flame on from `spark`; down in `back` seconds once the rag caught or the bottle was let go.
 */
export const RAG_LIGHTING = {
  reach: 0.4,
  spark: 0.45,
  back: 0.35,
  /** Where the lighter's flame is put against the rag's tip (m): under it, so the flame rises into it, and out to the free hand's side, clear of the neck. */
  under: 0.022,
  out: 0.016,
  /** Where the free hand starts and ends (m from the lit pose): down by the hip and out to its side. */
  low: 0.32,
  aside: 0.12,
  /** How far the fist's fingers lean in across the body (about up) and down from the facing (rad): measured over both cameras, the wrist stays inside its range (`tests/molotov-light-arm.test.ts`: 0.95 of the range at most, 1 before). */
  inward: 1.0,
  droop: 0.6,
} as const

export type RagLighting = {
  /** A cook event of the tool in the hands: `light` starts it; any other phase ends it (the hand goes back down). */
  handle(event: HostEvent): void
  /**
   * The free hand's pose this frame (world space), or null when it does nothing: `wick` is the rag's tip of the tool in the hand, `forward` the way the body faces. Call once a
   * frame with the frame's seconds.
   */
  update(dt: number, wick: THREE_NS.Object3D | null, forward: THREE_NS.Vector3): HandPose | null
  /** Puts the lighter in the free hand as the arm really took it (`HandSeat`), when the host tells it; otherwise it stays where the hand was asked to be. */
  seat(reached: HandPose | null): void
  /** Whether the lighter's flame burns now. */
  readonly flaming: boolean
  /** Ends it at once (the tool left the hands). */
  stop(): void
  dispose(): void
}

export type RagLightingOptions = {
  readonly THREE: typeof THREE_NS
  readonly scene: THREE_NS.Object3D
  readonly arsenal: Arsenal
  readonly items?: ItemModels
  /** The hand that holds the tool: the other one lights it. */
  readonly side: ToolHand
  /** The host's effects: the lighter's flame is the SDK's lasting fire, as wide as the lighter's (`action.radius` of its flame), from the spark on. */
  readonly effects: () => EffectSink | undefined
}

const smooth = (k: number): number => {
  const t = Math.max(0, Math.min(1, k))
  return t * t * (3 - 2 * t)
}

export function createRagLighting(options: RagLightingOptions): RagLighting {
  const { THREE, scene, arsenal, side } = options
  // the free hand: the left one of a right-handed hold, whose thumb is at +z of the hand's frame; the right one's is at -z
  const free: ToolHand = side === 'L' ? 'R' : 'L'
  const thumbUp = free === 'L' ? 1 : -1
  let lighter: THREE_NS.Object3D | null = null
  let lighterTop = 0
  let seconds = 0
  let elapsed = 0
  let lighting = false
  let leaving = -1
  const lit = { position: new THREE.Vector3(), quaternion: new THREE.Quaternion() }
  const low = new THREE.Vector3()
  const basis = new THREE.Matrix4()
  const x = new THREE.Vector3()
  const y = new THREE.Vector3()
  const z = new THREE.Vector3()
  const outward = new THREE.Vector3()
  const flameAt = new THREE.Vector3()
  const at = new THREE.Vector3()
  const up = new THREE.Vector3(0, 1, 0)
  const fires = new SustainedFires(options.effects)
  const flamePose: { point: [number, number, number] } = { point: [0, 0, 0] }
  const isFlaming = (): boolean => lighter !== null && lighter.visible && lighting && elapsed >= seconds * RAG_LIGHTING.spark
  const track = (): EffectPose | null => {
    if (!lighter || !isFlaming()) return null
    lighter.localToWorld(flameAt.set(0, lighterTop, 0))
    flamePose.point[0] = flameAt.x
    flamePose.point[1] = flameAt.y
    flamePose.point[2] = flameAt.z
    return flamePose
  }
  const flame: { -readonly [K in keyof SustainedSource]: SustainedSource[K] } = { key: 'lighter', kind: 'fire', pos: flamePose.point, size: 0, intensity: 1, smokeCause: SmokeCause.FIRE, smokeColor: SMOKE_COLOR_OF_CAUSE[SmokeCause.FIRE], ownSmoke: 0, track }
  const burnFlame = (): void => {
    fires.begin()
    if (track()) fires.burn(flame)
    fires.settle()
  }

  const lighterOf = (weaponId: string): THREE_NS.Object3D | null => {
    const def = arsenal.weapons.get(weaponId)
    if (!def) return null
    flame.size = def.action.kind === 'flame' ? def.action.radius : 0
    const model = buildWeaponModel(THREE, def, options.items)
    model.name = 'rag_lighter'
    model.visible = false
    lighterTop = new THREE.Box3().setFromObject(model).max.y
    scene.add(model)
    return model
  }

  const handTurn = new THREE.Quaternion()
  const thumbSide = new THREE.Vector3(0, 0, thumbUp)
  const upright = new THREE.Quaternion().setFromUnitVectors(up, thumbSide)
  /** Puts the lighter in the free hand at `hand`: upright in the fist (its up the hand's thumb side), its middle in the hollow of the closed fingers. */
  const place = (hand: HandPose): void => {
    if (!lighter) return
    lighter.visible = true
    handTurn.set(hand.quaternion[0], hand.quaternion[1], hand.quaternion[2], hand.quaternion[3])
    lighter.quaternion.copy(handTurn).multiply(upright)
    at.set(HAND_FIST.along, -HAND_FIST.depth, 0).applyQuaternion(handTurn)
    lighter.position.set(hand.position[0] + at.x, hand.position[1] + at.y, hand.position[2] + at.z)
  }

  // the free hand's pose, written in place every frame
  const asked: HandPose = { position: [0, 0, 0], quaternion: [0, 0, 0, 1] }
  const between = new THREE.Vector3()
  const pose = (k: number): HandPose => {
    between.copy(low).lerp(lit.position, k).toArray(asked.position)
    lit.quaternion.toArray(asked.quaternion)
    return asked
  }

  return {
    handle(event) {
      if (event.type !== 'cook') return
      if (event.phase === 'light') {
        const ignition = arsenal.explosives.get(explosiveOf(arsenal, event.weapon) ?? '')?.ignition
        if (!ignition) return
        if (!lighter) lighter = lighterOf(ignition.with)
        seconds = Math.max(event.fuse, 1e-3)
        elapsed = 0
        lighting = true
        leaving = -1
      } else if (lighting) {
        lighting = false
        leaving = 0
      }
    },
    update(dt, wick, forward) {
      burnFlame()
      if (!lighting && leaving < 0) return null
      if (lighting) elapsed += dt
      else leaving += dt
      if (!lighting && leaving >= RAG_LIGHTING.back) {
        leaving = -1
        if (lighter) lighter.visible = false
        return null
      }
      if (wick) {
        // the fist closes on the lighter upright, the thumb on its wheel: the hand's thumb side up, the fingers along the facing, the back of the hand out to its side
        x.set(forward.x, 0, forward.z).normalize()
        // ...and the fingers lean in across the body and down a little, along the forearm that comes from the hand's own side: facing straight on bent the wrist to its limit (`ARM_JOINT_LIMITS`)
        x.applyAxisAngle(up, -thumbUp * RAG_LIGHTING.inward)
        x.y = -Math.tan(RAG_LIGHTING.droop)
        x.normalize()
        z.copy(up).multiplyScalar(thumbUp)
        y.crossVectors(z, x)
        lit.quaternion.setFromRotationMatrix(basis.makeBasis(x, y, z))
        outward.crossVectors(x, up).multiplyScalar(free === 'R' ? 1 : -1)
        wick.getWorldPosition(flameAt).addScaledVector(up, -RAG_LIGHTING.under).addScaledVector(outward, RAG_LIGHTING.out)
        // the lighter's top is its flame: the fist's hollow is that far under it
        lit.position.copy(flameAt).addScaledVector(up, -lighterTop).addScaledVector(x, -HAND_FIST.along).addScaledVector(y, HAND_FIST.depth)
        low.copy(lit.position).addScaledVector(up, -RAG_LIGHTING.low).addScaledVector(outward, RAG_LIGHTING.aside)
      }
      const k = lighting ? smooth(elapsed / (seconds * RAG_LIGHTING.reach)) : 1 - smooth(leaving / RAG_LIGHTING.back)
      // the lighter goes where the hand is asked to be; a host that tells where the hand really ended (`seat`) moves it there
      place(pose(k))
      return asked
    },
    seat(reached) {
      if (reached && (lighting || leaving >= 0)) place(reached)
    },
    get flaming() {
      return isFlaming()
    },
    stop() {
      lighting = false
      leaving = -1
      if (lighter) lighter.visible = false
      fires.clear()
    },
    dispose() {
      fires.clear()
      if (lighter) discardObject3D(lighter)
      lighter = null
    },
  }
}

const explosiveOf = (arsenal: Arsenal, weaponId: string): string | undefined => {
  const action = arsenal.weapons.get(weaponId)?.action
  return action?.kind === 'throwable' ? action.explosive : undefined
}
