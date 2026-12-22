import { skeleton as pure } from '@adatechnology/game-characters'
import type { BenchChange, DestructibleImpl, ModuleControl, ModuleHost, TestableModule } from '@adatechnology/game-contracts'

import { createMannequinDestructible } from '../mannequin/destructible'
import { createMannequin } from '../mannequin/mannequin'
import type { Mannequin } from '../mannequin/mannequin'
import type { THREE_NS, Three } from '../three'
import { mannequinRowOf } from './mannequin-bodies'
import { skeletonOfMannequinBody } from './mannequin-module'

export const MANNEQUIN_RANGE_ID = 'mannequin_range'
/** Where the targets stand: across and metres ahead of the area's origin (the player), and which body of the mannequin's row. */
const TARGETS = [
  { x: 0, z: -3, body: 'average_m' },
  { x: -2, z: -7, body: 'average_f' },
  { x: 2.2, z: -9.5, body: 'average_m' },
] as const
/** How close to a target's axis the player walks, metres. */
const TARGET_RADIUS = 0.25
const EYE_HEIGHT = 1.6

const TEXT = {
  'pt-BR': {
    name: 'Estande de tiro', target: 'Manequim', clear: 'Limpar furos', hands: 'Mãos', one: 'Uma pistola', two: 'Duas pistolas (uma em cada mão)', handed: 'Mão que atira', right: 'Destro', left: 'Canhoto (recarrega a página)', sheet: 'Controles',
    body: 'Clique: atirar (o primeiro clique também prende o mouse) · Botão direito (segurar): mirar; com duas pistolas, é o gatilho da esquerda · R: recarregar · ’ (tecla à esquerda do 1) ou botão “Armas”: escolher a pistola; Shift + clique na lista põe uma em cada mão · X: destravar pane · B: trava · V: 1ª/3ª pessoa · Esc: soltar o mouse · F1: todas as teclas',
  },
  en: {
    name: 'Shooting range', target: 'Mannequin', clear: 'Clear the holes', hands: 'Hands', one: 'One pistol', two: 'Two pistols (one in each hand)', handed: 'Shooting hand', right: 'Right-handed', left: 'Left-handed (reloads the page)', sheet: 'Controls',
    body: 'Click: fire (the first click also locks the mouse) · Right button (hold): aim; with two pistols it is the left trigger · R: reload · ’ (key left of 1) or the “Weapons” button: pick the pistol; Shift + click in the list puts one in each hand · X: clear a jam · B: safety · V: 1st/3rd person · Esc: free the mouse · F1: every key',
  },
} as const

export type MannequinRangeOptions = {
  readonly locale?: string
  /** Puts a target in the host's destruction world, so its rounds meet it; answers what takes it out. */
  readonly register: (body: DestructibleImpl) => () => void
  /** A pistol in the left hand too, or not (`room.setOffTool` of the test room). Absent: no control for it. */
  readonly dualWield?: (on: boolean, weaponId: string) => void
  /** The player's shooting hand and how to change it. Absent: no control for it. */
  readonly handedness?: { readonly current: 'R' | 'L'; readonly set: (hand: 'R' | 'L') => void }
}

/** Mannequins standing as targets at 3, 7 and 9.5 m: the host's own guns shoot them and leave the holes on the skin. */
export function createMannequinRangeModule(options: MannequinRangeOptions): TestableModule {
  const text = options.locale === 'en' ? TEXT.en : TEXT['pt-BR']
  let host: ModuleHost | null = null
  let targets: { body: Mannequin; unregister: () => void }[] = []

  const show = (): void => {
    if (!host || targets.length > 0) return
    const THREE = host.THREE as Three
    const scene = host.scene as THREE_NS.Object3D
    const row = mannequinRowOf()
    targets = TARGETS.map((place, index) => {
      const skeleton = skeletonOfMannequinBody(row.find((entry) => entry.id === place.body)!)
      const rest = pure.createPosedSkeleton(skeleton)
      pure.poseSkeleton(skeleton, pure.createPose(skeleton), rest)
      const body = createMannequin(skeleton, { THREE, chestProfile: 'auto' })
      body.apply(rest)
      body.root.position.set(place.x, host!.groundAt(place.x, place.z), place.z)
      scene.add(body.root)
      return { body, unregister: options.register(createMannequinDestructible(THREE, body, { id: `${MANNEQUIN_RANGE_ID}_${index + 1}`, name: `${text.target} ${-place.z} m` })) }
    })
  }
  const hide = (): void => {
    for (const { body, unregister } of targets) {
      unregister()
      body.root.removeFromParent()
      body.dispose()
    }
    targets = []
  }

  const onChange = (change: BenchChange): void => {
    if (change.kind === 'action' && change.id === 'clear_holes') for (const target of targets) target.body.holes.clear()
    if (change.kind !== 'control') return
    if (change.id === 'hands') options.dualWield?.(change.value === 'two', host!.tool().weapon)
    if (change.id === 'handed' && options.handedness && change.value !== options.handedness.current) options.handedness.set(change.value === 'L' ? 'L' : 'R')
  }

  return {
    id: MANNEQUIN_RANGE_ID,
    name: text.name,
    group: text.name,
    items: () => [],
    area: () => {
      show()
      return { placements: [], view: { eye: [0, EYE_HEIGHT, 0], target: [0, 1.25, -3] } }
    },
    controls: (): ModuleControl[] => [
      ...(options.dualWield ? [{ kind: 'choice' as const, id: 'hands', name: text.hands, options: [{ id: 'one', name: text.one }, { id: 'two', name: text.two }], default: 'one' }] : []),
      ...(options.handedness ? [{ kind: 'choice' as const, id: 'handed', name: text.handed, options: [{ id: 'R', name: text.right }, { id: 'L', name: text.left }], default: options.handedness.current }] : []),
      { kind: 'action', id: 'clear_holes', name: text.clear },
    ],
    attach(lent) {
      host = lent
      const stopChange = lent.bench?.onChange(onChange)
      lent.bench?.sheet?.({ kicker: text.name, title: text.sheet, body: text.body })
      const stopBlocker = lent.addBlocker?.((x, z, radius) => targets.some(({ body }) => Math.hypot(body.root.position.x - x, body.root.position.z - z) < radius + TARGET_RADIUS))
      const stopClear = lent.onClear?.(hide)
      return () => {
        stopChange?.()
        stopBlocker?.()
        stopClear?.()
        hide()
        host = null
      }
    },
  }
}
