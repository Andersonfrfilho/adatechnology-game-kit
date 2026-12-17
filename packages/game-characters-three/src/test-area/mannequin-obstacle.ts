import { discardObject3D } from '@adatechnology/game-shapes-three'
import { skeleton as pure } from '@adatechnology/game-characters'
import type * as THREE_NS from 'three'

type Three = typeof THREE_NS

/** The id of the animation the room lists for the obstacle in front of the body (the move that crosses it). */
export const OBSTACLE_MOVE_ID = 'obstacle_move'

/**
 * What draws a solid of the obstacle: a box `w` across (x), `h` tall, `d` deep (z), standing on the ground, centred on x = 0 and z = 0 (the room page gives the kit's `wallPiece`, as every wall of the kit:
 * this package does not know the house packages). The box of the obstacle is the logical solid the moves are checked against; what draws it is the page's.
 */
export type MannequinObstacles = { readonly box: (THREE: Three, size: { readonly w: number; readonly h: number; readonly d: number }) => THREE_NS.Object3D }

/** The boxes that draw an obstacle: the obstacle's own and, for a beam, the post that holds it up on the far side of the body (a lintel from one post: the near side stays open, so the body is seen passing under it), each a box at (x, y of its bottom, z of its middle). */
export type ObstacleBox = { readonly x: number; readonly y: number; readonly z: number; readonly w: number; readonly h: number; readonly d: number }
const POST = 0.15
export const obstacleBoxesOf = (obstacle: pure.Obstacle, front: number): readonly ObstacleBox[] => {
  const z = front + obstacle.depth / 2
  const base = obstacle.base ?? 0
  const solid: ObstacleBox = { x: 0, y: base, z, w: obstacle.width, h: obstacle.height, d: obstacle.depth }
  if (base <= 0) return [solid]
  return [solid, { x: -(obstacle.width / 2 + POST / 2), y: 0, z, w: POST, h: base + obstacle.height, d: obstacle.depth }]
}

/** How far ahead of a body at rest the obstacle stands when no move places it (no move, or a body the move is not for): clear of the toes of every body of the grid. */
const REST_FRONT = 0.6
/** Where the obstacle's front face is drawn for this body: where its move places it, or `REST_FRONT` when the move is refused (a refused move places nothing, and the box would stand on the body's feet). */
export const drawnFrontOf = (skeleton: pure.Skeleton, preset: pure.ObstaclePreset): number => {
  if (!preset.obstacle || !preset.move) return REST_FRONT
  const move = pure.obstacleMoveOf(skeleton, preset.move, preset.obstacle)
  return move.verdict.ok ? move.front : REST_FRONT
}

/** The obstacle of the area: which one is picked, the group that draws it, and the move it gives the body on the stage. */
export type ObstacleStage = {
  readonly presetId: string
  /** The choices of the 'Obstáculo' control. */
  readonly options: readonly { readonly id: string; readonly name: string }[]
  /** Picks an obstacle by id (the control's value); false for an id that is not one. */
  pick(id: string): boolean
  /** The move of the picked obstacle, or null when it has none (no obstacle, or too high for any move). */
  readonly move: pure.ObstacleKind | null
  /** What the room says in place of an animation when the obstacle is too high for any move; null otherwise. */
  tooHigh(): string | null
  /** The animation the stage plays for this body, or null when the obstacle has no move; `notice` says why a body cannot do the move (it then stays at rest). */
  animationFor(skeleton: pure.Skeleton, rest: pure.BodyAnimation): { readonly animation: pure.BodyAnimation; readonly notice: string | null } | null
  /** Draws the obstacle at the stage's place and yaw (the old drawing goes through `discardObject3D`). */
  build(THREE: Three, scene: THREE_NS.Object3D, skeleton: pure.Skeleton, z: number, yaw: number): void
  /** Moves the drawing with the stage. */
  place(z: number, yaw: number): void
  /** Takes the drawing out of the scene and frees it. */
  clear(scene: THREE_NS.Object3D): void
  /** The group that holds the drawing (for the checks). */
  readonly group: THREE_NS.Object3D | null
}

export const createObstacleStage = (drawer: MannequinObstacles, locale: 'en' | 'pt-BR'): ObstacleStage => {
  let preset = pure.OBSTACLE_PRESETS[0]!
  let group: THREE_NS.Group | null = null
  const options = pure.OBSTACLE_PRESETS.map((entry) => ({ id: entry.id, name: entry.name[locale] }))
  return {
    get presetId() {
      return preset.id
    },
    options,
    pick(id) {
      const found = pure.OBSTACLE_PRESETS.find((entry) => entry.id === id)
      if (!found) return false
      preset = found
      return true
    },
    get move() {
      return preset.move
    },
    tooHigh: () => (preset.obstacle && !preset.move ? pure.OBSTACLE_TOO_HIGH[locale] : null),
    animationFor(skeleton, rest) {
      if (!preset.obstacle || !preset.move) return null
      const move = pure.obstacleMoveOf(skeleton, preset.move, preset.obstacle)
      if (!move.verdict.ok) {
        const names = pure.OBSTACLE_MOVE_NAMES[preset.move]
        return { animation: rest, notice: `${names[locale]}: ${locale === 'en' ? 'not for this body' : 'não serve para este corpo'} (${move.verdict.reason[locale]})` }
      }
      const sequence = pure.obstacleSequenceOf(skeleton, move)
      return { animation: { ...sequence, id: OBSTACLE_MOVE_ID, category: 'locomotion', loop: false, events: [], source: 'obstacle-moves' }, notice: null }
    },
    build(THREE, scene, skeleton, z, yaw) {
      this.clear(scene)
      if (!preset.obstacle) return
      const front = drawnFrontOf(skeleton, preset)
      const made = new THREE.Group()
      made.name = `obstacle_${preset.id}`
      for (const box of obstacleBoxesOf(preset.obstacle, front)) {
        const part = drawer.box(THREE, { w: box.w, h: box.h, d: box.d })
        part.position.set(box.x, box.y, box.z)
        made.add(part)
      }
      group = made
      scene.add(made)
      this.place(z, yaw)
    },
    place(z, yaw) {
      group?.position.set(0, 0, z)
      if (group) group.rotation.y = yaw
    },
    clear(scene) {
      if (!group) return
      scene.remove(group)
      discardObject3D(group)
      group = null
    },
    get group() {
      return group
    },
  }
}
