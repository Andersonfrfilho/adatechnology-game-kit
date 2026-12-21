import { createActiveFall, getUpStartsOf, skeleton as pure } from '@adatechnology/game-characters'
import type { ActiveFall, FallMetrics, FallState } from '@adatechnology/game-characters'
import type { ModuleArea, ModuleControl, ModuleHost, ModuleMetric, TestableModule } from '@adatechnology/game-contracts'
import { isPhysicsServices } from '@adatechnology/game-physics'

import { createMannequin } from '../mannequin'
import { createQuedaFisicaHud } from './queda-fisica-hud'
import type { Mannequin } from '../mannequin'
import type { THREE_NS, Three } from '../three'

/**
 * The physical-fall prototype (`poc/queda-fisica`, page `?queda=fisica`): one adult mannequin standing on the room's floor, drawn from an active ragdoll in the room's physics
 * (`createActiveFall` of game-characters, over the room's Jolt world and its fixed step). The checks drive it through `quedaFisica`: a shove at the chest or a blast, then it lies,
 * finds the nearest get-up clip and stands. Measurement, not product: the room's other areas do not see it.
 */
export const QUEDA_FISICA_AREA_ID = 'queda_fisica_area'

export type QuedaFisicaApi = {
  /** The room's physics is there and the bodies stand. */
  readonly ready: boolean
  /** The first body's fall (the checks read this one). */
  readonly state: FallState | 'none'
  readonly metrics: FallMetrics | null
  /** Seconds since the last hit (the room's fixed steps). */
  readonly time: number
  /** How many bodies stand in the area (1, 4, 8 or 16). */
  readonly bodies: number
  /** The numbers on the bench for the last 2 s of the room's frame clock. */
  readonly stats: QuedaFisicaStats
  /** Puts the bodies back standing where they were made. */
  reset(): void
  /** Changes how many bodies stand (1, 4, 8 or 16): the ones that leave go out of the physics world and the scene. */
  setBodies(count: number): void
  /** A shove of `impulse` N s toward `direction` (x, z) at the chest of every body; `conscious` false: limp. */
  push(direction: readonly [number, number], impulse?: number, conscious?: boolean): void
  /** A blast `distance` metres away along `from` (x, z) of `tnt` kg, at each body. */
  blast(from: readonly [number, number], distance?: number, tnt?: number): boolean
}

/** What the bench shows, over the last 2 s: the physics step of the frame (ms, mean and 95th percentile), the frame (ms), the frames per second and the bodies in the ragdoll. */
export type QuedaFisicaStats = { readonly physicsMean: number; readonly physicsP95: number; readonly frameMs: number; readonly fps: number; readonly active: number; readonly bodies: number }

export type QuedaFisicaModule = TestableModule & { readonly quedaFisica: QuedaFisicaApi }

const SHOVE_IMPULSE = 160
const BLAST_DISTANCE = 2.5
const BLAST_TNT = 2
const BLAST_HEIGHT = 0.3
const BLAST_RADIUS = 12
export const BODY_COUNTS: readonly number[] = [1, 4, 8, 16]
/** The window of the numbers on the bench (seconds of the frame clock). */
const WINDOW = 2
const WINDOW_SLOTS = 1024
/** How often the numbers on the screen are written (seconds of the frame clock). */
const HUD_EVERY = 0.25
const GRID_COLUMNS = 4
const SPACING_X = 1.8
const SPACING_Z = 3.2
/** The shove directions (x, z) seen from the body, which faces +z: from the front it falls toward -z. */
const FROM_FRONT: readonly [number, number] = [0, -1]
const FROM_BEHIND: readonly [number, number] = [0, 1]
const FROM_LEFT: readonly [number, number] = [-1, 0]
const FROM_RIGHT: readonly [number, number] = [1, 0]

const KEYS = {
  ArrowUp: 'front',
  ArrowDown: 'behind',
  ArrowLeft: 'left',
  ArrowRight: 'right',
  Enter: 'blast',
  Digit0: 'limp',
  Digit1: 'bodies1',
  Digit2: 'bodies4',
  Digit3: 'bodies8',
  Digit4: 'bodies16',
} as const

/** The room's F1 help for this page, one line (`room.addKeyHelp`). */
export const quedaFisicaHelp = (locale: string): string =>
  locale === 'en'
    ? 'Physical fall: Up / Down arrow: shove from the front / from behind · Left / Right arrow: shove from the side · Enter: blast 2.5 m from the bodies · 0: conscious / limp · 1 2 3 4: 1, 4, 8, 16 bodies falling together · the same as the buttons of the bench (Physical fall) · numbers (bench, last 2 s): ragdoll physics ms (mean, p95), frame ms, fps, active bodies'
    : 'Queda física: seta para cima / para baixo: empurrão pela frente / por trás · seta para a esquerda / direita: empurrão de lado · Enter: explosão a 2,5 m dos corpos · 0: consciente / mole · 1 2 3 4: 1, 4, 8, 16 corpos caindo juntos · o mesmo está nos botões da bancada (Queda física) · números (bancada, últimos 2 s): ms da física dos ragdolls (média, p95), ms do quadro, fps, corpos ativos'

/** One body of the area: where it stands, its fall in the physics world (null until made) and the mannequin that draws it. */
type Body = { at: readonly [number, number]; fall: ActiveFall | null; readonly mannequin: Mannequin }

/** The place of body `index` of `count`: a grid of four columns toward -x and rows along z, the first at the origin. */
const placeOf = (index: number, count: number): readonly [number, number] => {
  const rows = Math.ceil(count / GRID_COLUMNS)
  return [-(index % GRID_COLUMNS) * SPACING_X, (Math.floor(index / GRID_COLUMNS) - (rows - 1) / 2) * SPACING_Z]
}

/** The camera that sees the whole grid of `count` bodies. */
const viewOf = (count: number): { readonly eye: [number, number, number]; readonly target: [number, number, number] } => {
  if (count === 1) return { eye: [4.5, 1.6, 0.5], target: [0, 0.7, 0] }
  const columns = Math.min(count, GRID_COLUMNS)
  const rows = Math.ceil(count / GRID_COLUMNS)
  const span = Math.max((columns - 1) * SPACING_X, (rows - 1) * SPACING_Z) + 4
  const centre = -((columns - 1) * SPACING_X) / 2
  return { eye: [centre + 3 + span * 0.8, 1.8 + span * 0.45, 0.5], target: [centre, 0.5, 0] }
}

/** A ring of (time, value) samples: the mean and the 95th percentile of what is in the last `WINDOW` seconds. */
const createWindow = () => {
  const times = new Float64Array(WINDOW_SLOTS)
  const values = new Float64Array(WINDOW_SLOTS)
  let next = 0
  let count = 0
  return {
    add(time: number, value: number): void {
      times[next] = time
      values[next] = value
      next = (next + 1) % WINDOW_SLOTS
      count = Math.min(count + 1, WINDOW_SLOTS)
    },
    clear(): void {
      next = 0
      count = 0
    },
    /** Mean, p95 and how many samples in the window ending at `now`. */
    read(now: number): { readonly mean: number; readonly p95: number; readonly samples: number } {
      const inside: number[] = []
      for (let i = 0; i < count; i++) if (now - times[i]! <= WINDOW) inside.push(values[i]!)
      if (inside.length === 0) return { mean: 0, p95: 0, samples: 0 }
      inside.sort((a, b) => a - b)
      return { mean: inside.reduce((sum, v) => sum + v, 0) / inside.length, p95: inside[Math.min(inside.length - 1, Math.ceil(inside.length * 0.95) - 1)]!, samples: inside.length }
    },
  }
}

export const createQuedaFisicaModule = (options: { readonly locale?: string } = {}): QuedaFisicaModule => {
  const en = options.locale === 'en'
  const skeleton = pure.buildSkeleton(pure.bodyMeasuresOf({ stature: 1.75, sex: 'male', age: 30 }))
  const posed = pure.createPosedSkeleton(skeleton)
  let host: ModuleHost | null = null
  let starts: ReturnType<typeof getUpStartsOf> | null = null
  let stopPhase: (() => void) | null = null
  let bodies: Body[] = []
  let wanted = 1
  let conscious = true
  let time = 0
  /** The frame clock: the sum of the frames' seconds the host gives `onFrame`. */
  let clock = 0
  const hud = createQuedaFisicaHud()
  let hudAt = 0
  const physicsWindow = createWindow()
  const frameWindow = createWindow()

  const makeBodies = (): void => {
    const lent = host
    if (!lent) return
    const THREE = lent.THREE as Three
    const scene = lent.scene as THREE_NS.Object3D
    for (let i = bodies.length; i < wanted; i++) {
      const mannequin = createMannequin(skeleton, { THREE, chestProfile: 'auto' })
      scene.add(mannequin.root)
      bodies.push({ at: placeOf(i, wanted), fall: null, mannequin })
    }
  }

  /** The falls over the room's world, made once its physics is there. */
  const ensure = (): boolean => {
    const services = host?.physics
    if (!isPhysicsServices(services)) return false
    starts ??= getUpStartsOf(skeleton)
    for (const body of bodies) body.fall ??= createActiveFall({ world: services.world, skeleton, at: body.at, starts })
    if (!stopPhase) {
      const stopSteps = services.loop.add(
        {
          beforeStep: (h) => {
            time += h
            for (const body of bodies) body.fall?.beforeStep(h)
          },
        },
        'actors',
      )
      // the world's steps of this frame (the ragdolls are all that moves in the area), by the loop's own timer; a frame with no step has no cost to read
      const stopSample = services.loop.add(
        {
          afterSteps: (_dt, frame) => {
            if (frame.steps > 0) physicsWindow.add(clock, frame.stepMs)
          },
        },
        'rules',
      )
      stopPhase = () => {
        stopSteps()
        stopSample()
      }
    }
    return true
  }

  /** Takes the falls out of the physics world (the ragdolls leave it) and makes them again at their places. */
  const reset = (): void => {
    for (const body of bodies) {
      body.fall?.dispose()
      body.fall = null
    }
    time = 0
    ensure()
  }

  const setBodies = (count: number): void => {
    wanted = BODY_COUNTS.includes(count) ? count : 1
    // the places depend on the count (the rows are centred): every fall is made again at its place; the mannequins that stay are kept, the ones that leave are released
    for (const body of bodies) {
      body.fall?.dispose()
      body.fall = null
    }
    for (const body of bodies.splice(wanted)) {
      // the mannequin's dispose takes it out of the scene and releases it (`discardObject3D`)
      body.mannequin.dispose()
    }
    bodies.forEach((body, i) => {
      body.at = placeOf(i, wanted)
    })
    makeBodies()
    physicsWindow.clear()
    time = 0
    ensure()
    host?.bench?.patch('bodies', { value: String(wanted) })
    const view = viewOf(wanted)
    host?.bench?.look(view.eye, view.target)
  }

  const stats = (): QuedaFisicaStats => {
    const physics = physicsWindow.read(clock)
    const frames = frameWindow.read(clock)
    const active = bodies.filter((body) => body.fall?.state === 'conscious' || body.fall?.state === 'unconscious' || body.fall?.state === 'recovering').length
    return { physicsMean: physics.mean, physicsP95: physics.p95, frameMs: frames.mean * 1000, fps: frames.mean > 0 ? 1 / frames.mean : 0, active, bodies: bodies.length }
  }

  const pushAll = (direction: readonly [number, number], impulse: number, limp: boolean): void => {
    reset()
    const length = Math.hypot(direction[0], direction[1]) || 1
    for (const body of bodies) body.fall?.push([(direction[0] / length) * impulse, 0, (direction[1] / length) * impulse], !limp)
  }

  const blastAll = (from: readonly [number, number], distance: number, tnt: number): boolean => {
    reset()
    const length = Math.hypot(from[0], from[1]) || 1
    let hit = false
    for (const body of bodies) {
      const point: [number, number, number] = [body.at[0] + (from[0] / length) * distance, BLAST_HEIGHT, body.at[1] + (from[1] / length) * distance]
      hit = (body.fall?.blast({ point, energy: 0, tnt, radius: BLAST_RADIUS }) ?? false) || hit
    }
    return hit
  }

  const api: QuedaFisicaApi = {
    get ready() {
      return ensure() && bodies.length > 0
    },
    get state() {
      return bodies[0]?.fall?.state ?? 'none'
    },
    get metrics() {
      return bodies[0]?.fall?.metrics ?? null
    },
    get time() {
      return time
    },
    get bodies() {
      return bodies.length
    },
    get stats() {
      return stats()
    },
    reset,
    setBodies,
    push(direction, impulse = SHOVE_IMPULSE, awake = true) {
      pushAll(direction, impulse, !awake)
    },
    blast(from, distance = BLAST_DISTANCE, tnt = BLAST_TNT) {
      return blastAll(from, distance, tnt)
    },
  }

  /** What a button or a key does. The `conscious` flag is the bench's switch: off, the shove leaves the body limp. */
  const act = (what: (typeof KEYS)[keyof typeof KEYS]): void => {
    if (what === 'front') pushAll(FROM_FRONT, SHOVE_IMPULSE, !conscious)
    else if (what === 'behind') pushAll(FROM_BEHIND, SHOVE_IMPULSE, !conscious)
    else if (what === 'left') pushAll(FROM_LEFT, SHOVE_IMPULSE, !conscious)
    else if (what === 'right') pushAll(FROM_RIGHT, SHOVE_IMPULSE, !conscious)
    else if (what === 'blast') blastAll([0, 1], BLAST_DISTANCE, BLAST_TNT)
    else if (what === 'limp') {
      conscious = !conscious
      host?.bench?.patch('conscious', { value: conscious })
    } else setBodies(Number(what.slice('bodies'.length)))
  }

  const text = {
    title: en ? 'Physical fall' : 'Queda física',
    front: en ? 'Shove from the front (Up)' : 'Empurrar pela frente (seta para cima)',
    behind: en ? 'Shove from behind (Down)' : 'Empurrar por trás (seta para baixo)',
    left: en ? 'Shove from the left side (Left)' : 'Empurrar de lado, esquerda (seta esquerda)',
    right: en ? 'Shove from the right side (Right)' : 'Empurrar de lado, direita (seta direita)',
    blast: en ? 'Blast near the bodies (Enter)' : 'Explosão perto dos corpos (Enter)',
    conscious: en ? 'Conscious (off: limp) (0)' : 'Consciente (desligado: mole) (0)',
    bodies: en ? 'Active bodies falling together (1 2 3 4)' : 'Corpos ativos caindo juntos (1 2 3 4)',
    physics: en ? 'Ragdoll physics, mean (2 s)' : 'Física dos ragdolls, média (2 s)',
    p95: en ? 'Ragdoll physics, p95 (2 s)' : 'Física dos ragdolls, p95 (2 s)',
    frame: en ? 'Frame (2 s)' : 'Quadro (2 s)',
    fps: 'fps',
    active: en ? 'Active bodies (in the ragdoll / total)' : 'Corpos ativos (no ragdoll / total)',
  }
  const actions: readonly { readonly id: string; readonly name: string; readonly what: (typeof KEYS)[keyof typeof KEYS] }[] = [
    { id: 'push_front', name: text.front, what: 'front' },
    { id: 'push_behind', name: text.behind, what: 'behind' },
    { id: 'push_left', name: text.left, what: 'left' },
    { id: 'push_right', name: text.right, what: 'right' },
    { id: 'blast', name: text.blast, what: 'blast' },
  ]

  return {
    id: QUEDA_FISICA_AREA_ID,
    name: en ? 'Physical fall (prototype)' : 'Queda física (protótipo)',
    group: en ? 'Characters' : 'Personagens',
    items: () => [],
    area: (): ModuleArea => ({ placements: [], view: viewOf(wanted) }),
    controls: (): ModuleControl[] => [
      ...actions.map((action): ModuleControl => ({ kind: 'action', id: action.id, name: action.name })),
      { kind: 'boolean', id: 'conscious', name: text.conscious, default: true },
      { kind: 'choice', id: 'bodies', name: text.bodies, options: BODY_COUNTS.map((n) => ({ id: String(n), name: String(n) })), default: '1' },
    ],
    metrics: (): ModuleMetric[] => [
      { id: 'physics_ms', name: text.physics, unit: 'ms', digits: 2, read: () => stats().physicsMean },
      { id: 'physics_p95_ms', name: text.p95, unit: 'ms', digits: 2, read: () => stats().physicsP95 },
      { id: 'frame_window_ms', name: text.frame, unit: 'ms', digits: 1, read: () => stats().frameMs },
      { id: 'fps_window', name: text.fps, digits: 0, read: () => stats().fps },
      { id: 'active_bodies', name: text.active, read: () => `${stats().active} / ${bodies.length}` },
    ],
    quedaFisica: api,
    attach(lent) {
      host = lent
      const stopChange = lent.bench?.onChange((change) => {
        if (change.kind === 'action') {
          const action = actions.find((entry) => entry.id === change.id)
          if (action) act(action.what)
        } else if (change.kind === 'control' && change.id === 'conscious') conscious = change.value === true
        else if (change.kind === 'control' && change.id === 'bodies' && Number(change.value) !== wanted) setBodies(Number(change.value))
      })
      makeBodies()
      const stopFrame = lent.onFrame((dt) => {
        if (dt > 0) {
          clock += dt
          frameWindow.add(clock, dt)
        }
        if (clock - hudAt >= HUD_EVERY) {
          hudAt = clock
          const n = stats()
          hud.show([
            `${text.title}: ${n.bodies} ${en ? 'bodies' : 'corpos'}, ${n.active} ${en ? 'in the ragdoll' : 'no ragdoll'}`,
            `${en ? 'ragdoll physics' : 'física dos ragdolls'}: ${en ? 'mean' : 'média'} ${n.physicsMean.toFixed(2)} ms · p95 ${n.physicsP95.toFixed(2)} ms`,
            `${en ? 'frame' : 'quadro'}: ${n.frameMs.toFixed(1)} ms · ${n.fps.toFixed(0)} fps (${en ? 'last 2 s' : 'últimos 2 s'})`,
          ])
        }
        if (!ensure()) return
        for (const body of bodies) {
          body.fall?.pose(posed)
          body.mannequin.apply(posed)
        }
      })
      // the keys of the page: in the capture phase, so the room's own bindings of the same keys (the hotbar digits) stay out of the way
      const onKey = (event: KeyboardEvent): void => {
        const what = (KEYS as Readonly<Record<string, (typeof KEYS)[keyof typeof KEYS]>>)[event.code]
        if (!what || event.repeat || event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return
        const target = event.target
        if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement) return
        event.preventDefault()
        event.stopImmediatePropagation()
        act(what)
      }
      globalThis.addEventListener?.('keydown', onKey, true)
      return () => {
        stopChange?.()
        stopFrame()
        globalThis.removeEventListener?.('keydown', onKey, true)
        hud.dispose()
        stopPhase?.()
        stopPhase = null
        for (const body of bodies) {
          body.fall?.dispose()
          // the mannequin's dispose takes it out of the scene and releases it (`discardObject3D`)
          body.mannequin.dispose()
        }
        bodies = []
        host = null
      }
    },
  }
}
