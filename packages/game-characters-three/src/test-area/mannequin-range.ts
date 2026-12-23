import { skeleton as pure } from '@adatechnology/game-characters'
import type { BenchChange, DestructibleImpl, HostEvent, ModuleControl, ModuleHost, TestableModule } from '@adatechnology/game-contracts'

import { createMannequinDestructible } from '../mannequin/destructible'
import { createMannequin } from '../mannequin/mannequin'
import type { Mannequin } from '../mannequin/mannequin'
import type { THREE_NS, Three } from '../three'
import type { MannequinAvatar } from './mannequin-avatar'
import { mannequinRowOf } from './mannequin-bodies'
import { createMannequinGunner } from './mannequin-gunner'
import type { GunnerGuns, GunnerSettings, MannequinGunner } from './mannequin-gunner'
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
    name: 'Estande de tiro', target: 'Manequim', clear: 'Limpar furos', handed: 'Mão que atira', right: 'Destro', left: 'Canhoto (recarrega a página)', sheet: 'Pistolas no boneco',
    sex: 'Corpo', male: 'Homem', female: 'Mulher', holster: 'Coldre', pouch: 'Carregadores', waist: 'Cintura', thigh: 'Coxa', chest: 'Peito (no colete)', side: 'Lado do colete', vest: 'Colete à prova de balas', supportGrip: 'Mão de apoio', wrap: 'Pela lateral', under: 'Por baixo do cabo', finish: 'Acabamento', blued: 'Preta', stainless: 'Prata',
    holsterGun: 'Guardar / sacar (J)', rack: 'Puxar o ferrolho (F)', check: 'Conferir a câmara (Z)', inspect: 'Olhar a arma (N)', raised: 'Arma para cima (O)',
    body: 'Clique: atirar (o primeiro clique também prende o mouse) · Botão direito (segurar): mirar pelas miras · V: 1ª / 3ª pessoa · R: recarregar · J: guardar no coldre / sacar · F: puxar o ferrolho · Z: conferir a câmara · N: olhar a arma · X: destravar pane · O: arma para cima · ’ (tecla à esquerda do 1) ou botão “Armas”: escolher a pistola',
  },
  en: {
    name: 'Shooting range', target: 'Mannequin', clear: 'Clear the holes', handed: 'Shooting hand', right: 'Right-handed', left: 'Left-handed (reloads the page)', sheet: 'Pistols on the mannequin',
    sex: 'Body', male: 'Man', female: 'Woman', holster: 'Holster', pouch: 'Magazines', waist: 'Waist', thigh: 'Thigh', chest: 'Chest (on the vest)', side: 'Side of the vest', vest: 'Ballistic vest', supportGrip: 'Support hand', wrap: 'Round the side', under: 'Under the grip', finish: 'Finish', blued: 'Black', stainless: 'Silver',
    holsterGun: 'Holster / draw (J)', rack: 'Rack the slide (F)', check: 'Check the chamber (Z)', inspect: 'Look at the gun (N)', raised: 'Muzzle up (O)',
    body: 'Click: fire (the first click also locks the mouse) · Right button (hold): aim down the sights · V: 1st / 3rd person · R: reload · J: holster / draw · F: rack the slide · Z: check the chamber · N: look at the gun · X: clear a jam · O: muzzle up · ’ (key left of 1) or the “Weapons” button: pick the pistol',
  },
} as const
/** The bench's ids are one space: `holster` is the choice of where the gun is carried. */
const HOLSTER_ACTION = 'holster_draw'
/** What each key does with the gun; `holster` holsters or draws. */
const KEYS: Readonly<Record<string, 'holster' | 'rack' | 'check' | 'inspect' | 'raised'>> = { KeyJ: 'holster', KeyF: 'rack', KeyZ: 'check', KeyN: 'inspect', KeyO: 'raised' }
const BARE_HANDS: ReadonlySet<string> = new Set(['hand', 'fists'])
const TEXT_FIELDS: ReadonlySet<string> = new Set(['INPUT', 'TEXTAREA', 'SELECT'])

export type MannequinRangeOptions = {
  readonly locale?: string
  /** Puts a target in the host's destruction world, so its rounds meet it; answers what takes it out. */
  readonly register: (body: DestructibleImpl) => () => void
  /** The player as a mannequin with the guns of the weapons package in its hands. Absent: the room's own body and hands. */
  readonly player?: {
    readonly guns: GunnerGuns
    /** Puts the body in the room (null: the one it had), and a tool in the player's hands by id. */
    readonly wear: (avatar: MannequinAvatar | null) => void
    readonly take: (toolId: string) => void
  }
  /** The player's shooting hand and how to change it. Absent: no control for it. */
  readonly handedness?: { readonly current: 'R' | 'L'; readonly set: (hand: 'R' | 'L') => void }
}

/** Mannequins standing as targets at 3, 7 and 9.5 m: the host's own guns shoot them and leave the holes on the skin. */
export function createMannequinRangeModule(options: MannequinRangeOptions): TestableModule {
  const text = options.locale === 'en' ? TEXT.en : TEXT['pt-BR']
  let host: ModuleHost | null = null
  let gunner: MannequinGunner | null = null
  const settings: GunnerSettings = { sex: 'male', holster: 'waist', pouch: 'waist', vest: false, supportGrip: 'wrap', finish: 'blued' }
  /** The gun is out of the holster only once the hands have drawn it: the room gets its tool then. */
  let drawing = false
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

  const showFinishes = (): void => {
    const finishes = gunner ? options.player!.guns.finishesOf(gunner.weapon) : []
    const known = finishes.length > 0 ? finishes : ['blued']
    host?.bench?.patch('finish', { options: known.map((id) => ({ id, name: id === 'stainless' ? text.stainless : text.blued })), value: known.includes(settings.finish) ? settings.finish : known[0]! })
  }
  const holdNow = (weapon: string): void => {
    drawing = false
    gunner?.hold(weapon)
    showFinishes()
  }
  /** The body made again with the settings, holding what it held. */
  const dress = (): void => {
    if (!host || !options.player) return
    const before = gunner
    const weapon = before?.weapon || host.tool().weapon
    gunner = createMannequinGunner({ THREE: host.THREE as Three, guns: options.player.guns, player: host.player, camera: host.camera as THREE_NS.Object3D, side: options.handedness?.current ?? 'R', settings })
    options.player.wear(gunner.avatar)
    before?.dispose()
    if (!BARE_HANDS.has(weapon)) holdNow(weapon)
  }
  const work = (what: (typeof KEYS)[string]): boolean => {
    const gun = gunner?.gun
    if (!gunner || !gun?.works || !options.player) return false
    if (what === 'raised') {
      gunner.raised = !gunner.raised
      return true
    }
    if (what !== 'holster') return gunner.act(what) || gun.tool.action !== null
    if (gun.tool.holstered) drawing = gunner.act('draw')
    // the hands are the body's as soon as the gun is on its way: no shot from the holster
    else if (gunner.act('holster')) options.player.take('fists')
    return true
  }
  const onKeyDown = (event: KeyboardEvent): void => {
    const what = KEYS[event.code]
    if (!what || event.repeat || event.ctrlKey || event.metaKey || event.altKey || host?.playerHeld?.() || TEXT_FIELDS.has((event.target as HTMLElement | null)?.tagName ?? '')) return
    if (!work(what)) return
    event.preventDefault()
    event.stopImmediatePropagation()
  }
  const onEvent = (event: HostEvent): void => {
    if (!gunner || !('weapon' in event) || event.type === 'holster' || ('hand' in event && event.hand === 'L')) return
    if (event.type === 'tool') {
      if (event.weapon !== gunner.weapon && !BARE_HANDS.has(event.weapon)) holdNow(event.weapon)
    } else if (event.weapon !== gunner.weapon) return
    else if (event.type === 'shot') gunner.fired(event.rounds ?? 1, host!.tool().ammo === 0)
    else if (event.type === 'reload' && event.phase === 'start') gunner.act(event.kind === 'empty' ? 'reload_empty' : 'reload', event.duration)
    else if (event.type === 'clear' && event.phase === 'start') gunner.act('clear')
  }
  const onFrame = (dt: number): void => {
    if (!gunner) return
    gunner.update(dt, host!.tool().reloading)
    if (drawing && gunner.gun && !gunner.gun.tool.action) {
      drawing = false
      options.player!.take(gunner.weapon)
    }
  }

  const onChange = (change: BenchChange): void => {
    if (change.kind === 'action') {
      if (change.id === 'clear_holes') for (const target of targets) target.body.holes.clear()
      else if (change.id === HOLSTER_ACTION) work('holster')
      else if (Object.values(KEYS).some((what) => what === change.id)) work(change.id as (typeof KEYS)[string])
    }
    if (change.kind !== 'control') return
    if (change.id === 'handed' && options.handedness && change.value !== options.handedness.current) options.handedness.set(change.value === 'L' ? 'L' : 'R')
    if (change.id === 'finish' || change.id === 'support_grip') {
      const setting = change.id === 'finish' ? 'finish' : 'supportGrip'
      if (change.value === settings[setting]) return
      Object.assign(settings, { [setting]: change.value })
      if (gunner?.weapon) holdNow(gunner.weapon)
    } else if (change.id === 'sex' || change.id === 'holster' || change.id === 'pouch' || change.id === 'vest') {
      Object.assign(settings, { [change.id]: change.value })
      dress()
    }
  }
  const choice = <TId extends string>(id: string, name: string, ids: readonly TId[], chosen: TId): ModuleControl => ({ kind: 'choice', id, name, options: ids.map((entry) => ({ id: entry, name: text[entry as 'waist'] })), default: chosen })

  return {
    id: MANNEQUIN_RANGE_ID,
    name: text.name,
    group: text.name,
    items: () => [],
    area: () => {
      show()
      return { placements: [], view: { eye: [0, gunner?.avatar.eye().y ?? EYE_HEIGHT, 0], target: [0, 1.25, -3] } }
    },
    controls: (): ModuleControl[] => [
      ...(options.player
        ? [
            choice('holster', text.holster, ['waist', 'thigh', 'chest'], settings.holster),
            choice('pouch', text.pouch, ['waist', 'thigh', 'chest', 'side'], settings.pouch),
            { kind: 'boolean' as const, id: 'vest', name: text.vest, default: settings.vest },
            choice('sex', text.sex, ['male', 'female'], settings.sex),
            choice('support_grip', text.supportGrip, ['wrap', 'under'], settings.supportGrip),
            choice('finish', text.finish, ['blued', 'stainless'], 'blued'),
            ...(['holster', 'rack', 'check', 'inspect', 'raised'] as const).map((id) => ({ kind: 'action' as const, id: id === 'holster' ? HOLSTER_ACTION : id, name: id === 'holster' ? text.holsterGun : text[id] })),
          ]
        : []),
      ...(options.handedness ? [{ kind: 'choice' as const, id: 'handed', name: text.handed, options: [{ id: 'R', name: text.right }, { id: 'L', name: text.left }], default: options.handedness.current }] : []),
      { kind: 'action', id: 'clear_holes', name: text.clear },
    ],
    attach(lent) {
      host = lent
      const stopChange = lent.bench?.onChange(onChange)
      lent.bench?.sheet?.({ kicker: text.name, title: text.sheet, body: text.body })
      dress()
      const stopEvents = lent.on(onEvent)
      const stopFrame = lent.onFrame(onFrame)
      if (options.player) window.addEventListener('keydown', onKeyDown, true)
      const stopBlocker = lent.addBlocker?.((x, z, radius) => targets.some(({ body }) => Math.hypot(body.root.position.x - x, body.root.position.z - z) < radius + TARGET_RADIUS))
      const stopClear = lent.onClear?.(hide)
      return () => {
        stopChange?.()
        stopBlocker?.()
        stopClear?.()
        stopEvents()
        stopFrame()
        window.removeEventListener('keydown', onKeyDown, true)
        if (gunner) options.player?.wear(null)
        gunner?.dispose()
        gunner = null
        hide()
        host = null
      }
    },
  }
}
