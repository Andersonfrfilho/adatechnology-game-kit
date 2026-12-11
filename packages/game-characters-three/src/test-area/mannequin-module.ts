import { skeleton as pure } from '@adatechnology/game-characters'
import type { BenchChange, ModuleArea, ModuleControl, ModuleHost, ModuleLayer, ModuleMetric, TestableModule } from '@adatechnology/game-contracts'
import { discardObject3D } from '@adatechnology/game-shapes-three'

import { HAIR_STYLES, createMannequin } from '../mannequin'
import type { HairStyle, Mannequin } from '../mannequin'
import type { THREE_NS, Three } from '../three'

export const MANNEQUIN_AREA_ID = 'mannequin_area'

/** The bodies of the row: the extremes of the people the kit makes. Stature in metres, `build` moves girths and mass only. */
export const MANNEQUIN_ROW = [
  { id: 'short_thin_f', stature: 1.5, sex: 'female', age: 30, build: 0.75 },
  { id: 'tall_strong_m', stature: 2.0, sex: 'male', age: 30, build: 1.35 },
  { id: 'short_fat_m', stature: 1.5, sex: 'male', age: 30, build: 1.5 },
  { id: 'tall_thin_f', stature: 1.9, sex: 'female', age: 30, build: 0.75 },
  { id: 'child', stature: 1.15, sex: 'male', age: 6, build: 1 },
  { id: 'average_m', stature: 1.75, sex: 'male', age: 30, build: 1 },
  { id: 'average_f', stature: 1.63, sex: 'female', age: 30, build: 1 },
] as const
export type MannequinBodyId = (typeof MANNEQUIN_ROW)[number]['id']

const TEXT = {
  en: { group: 'Characters', name: 'Anatomical mannequin', sequence: 'Sequence', body: 'Body on the stage', hair: 'Hair', speed: 'Speed', axes: 'Joint axes and limits', centre_of_mass: 'Centre of mass', support: 'Support polygon', trails: 'Hand and foot trails', caption: 'Now', time: 'Sequence time' },
  'pt-BR': { group: 'Personagens', name: 'Boneco anatômico', sequence: 'Sequência', body: 'Corpo no palco', hair: 'Cabelo', speed: 'Velocidade', axes: 'Eixos e limites das juntas', centre_of_mass: 'Centro de massa', support: 'Polígono de apoio', trails: 'Rastros de mãos e pés', caption: 'Agora', time: 'Tempo da sequência' },
} as const

export type MannequinTestOptions = { readonly locale?: string }
export type MannequinTestModule = TestableModule & {
  /** For the room page and the checks: pauses at `seconds` of the sequence. */
  seek(seconds: number): void
  select(sequenceId: string): void
  durationOf(sequenceId: string): number
  /** Hides or shows the stage mannequin and its caption (for prints of the row). */
  setStageVisible(visible: boolean): void
  readonly sequenceIds: readonly string[]
  readonly stage: Mannequin | null
  readonly row: readonly Mannequin[]
}

/**
 * The anatomical mannequin area (spec 027 T1.3c): a row of mannequins of the extremes at rest, and a stage where one plays the demo sequences (`game-characters` skeleton
 * `DEMO_SEQUENCES` plus the sweep of every joint) in a loop with a caption. The reading layers are the bench's layers. Everything drawn comes from the pure skeleton.
 */
export function createMannequinTestModule(options: MannequinTestOptions = {}): MannequinTestModule {
  const text = TEXT[(options.locale ?? 'pt-BR') as keyof typeof TEXT] ?? TEXT['pt-BR']
  const settings = { sequence: 'walk', body: 'average_m' as MannequinBodyId, hair: 'none' as HairStyle, speed: 1, time: 0, paused: false }
  let host: ModuleHost | null = null
  let stage: Mannequin | null = null
  let stageSkeleton: pure.Skeleton | null = null
  let compiled: pure.CompiledSequence | null = null
  let caption = ''
  let label: THREE_NS.Sprite | null = null
  let row: Mannequin[] = []
  const posed: { value: pure.PosedSkeleton | null } = { value: null }
  const pose: { value: Float64Array | null } = { value: null }
  const skeletonOf = (id: MannequinBodyId): pure.Skeleton => {
    const body = MANNEQUIN_ROW.find((entry) => entry.id === id)!
    return pure.buildSkeleton(pure.bodyMeasuresOf({ stature: body.stature, sex: body.sex, age: body.age, build: body.build }))
  }
  const sequencesOf = (skeleton: pure.Skeleton): pure.DemoSequence[] => [...pure.DEMO_SEQUENCES, pure.jointSweeps(skeleton)]
  const sequenceIds = [...pure.DEMO_SEQUENCES.map((sequence) => sequence.id), 'sweep_all']

  const layerFlags = (): Record<string, boolean> => ({
    axes: host?.bench?.layer('axes') ?? false,
    centreOfMass: host?.bench?.layer('centre_of_mass') ?? false,
    support: host?.bench?.layer('support') ?? false,
    trails: host?.bench?.layer('trails') ?? false,
  })
  const applyLayers = (): void => {
    const flags = layerFlags()
    for (const mannequin of [...row, ...(stage ? [stage] : [])]) mannequin.setLayers(flags)
  }

  const drawLabel = (THREE: Three, words: string): void => {
    if (!label) return
    const canvas = document.createElement('canvas')
    canvas.width = 512
    canvas.height = 64
    const context = canvas.getContext('2d')
    if (context) {
      context.fillStyle = 'rgba(20,20,20,0.75)'
      context.fillRect(0, 0, 512, 64)
      context.fillStyle = '#ffffff'
      context.font = '28px sans-serif'
      context.fillText(words, 12, 42)
    }
    const material = label.material as THREE_NS.SpriteMaterial
    material.map?.dispose()
    material.map = new THREE.CanvasTexture(canvas)
    material.needsUpdate = true
  }

  const buildStage = (THREE: Three, scene: THREE_NS.Object3D): void => {
    if (stage) {
      scene.remove(stage.root)
      stage.dispose()
    }
    stageSkeleton = skeletonOf(settings.body)
    stage = createMannequin(stageSkeleton, { THREE, hair: settings.hair })
    stage.root.position.set(0, 0, 0)
    scene.add(stage.root)
    posed.value = pure.createPosedSkeleton(stageSkeleton)
    pose.value = pure.createPose(stageSkeleton)
    compiled = pure.compileSequence(stageSkeleton, sequencesOf(stageSkeleton).find((sequence) => sequence.id === settings.sequence) ?? pure.DEMO_SEQUENCES[0]!)
    settings.time = 0
    applyLayers()
  }

  const step = (dt: number): void => {
    if (!stage || !compiled || !pose.value || !posed.value || !stageSkeleton) return
    if (!settings.paused) settings.time += dt * settings.speed
    const { lids, label: words } = pure.sampleSequence(compiled, settings.time, pose.value)
    pure.poseSkeleton(stageSkeleton, pose.value, posed.value)
    stage.apply(posed.value)
    stage.setEyelids(lids)
    if (words !== caption) {
      caption = words
      if (host) drawLabel(host.THREE as Three, `${compiled.sequence.name[(options.locale ?? 'pt-BR') as 'en' | 'pt-BR'] ?? compiled.sequence.id}: ${words}`)
    }
  }

  const onChange = (change: BenchChange): void => {
    const THREE = host?.THREE as Three
    const scene = host?.scene as THREE_NS.Object3D
    if (change.kind === 'layer') return applyLayers()
    if (change.kind === 'action') {
      if (change.id === 'restart') settings.time = 0
      return
    }
    const value = change.value
    switch (change.id) {
      case 'sequence':
        settings.sequence = String(value)
        return buildStage(THREE, scene)
      case 'body':
        settings.body = String(value) as MannequinBodyId
        return buildStage(THREE, scene)
      case 'hair':
        settings.hair = String(value) as HairStyle
        stage?.setHair(settings.hair)
        return
      case 'speed':
        settings.speed = Number(value)
        return
      default:
    }
  }

  const select = (sequenceId: string): void => {
    settings.sequence = sequenceId
    if (host) buildStage(host.THREE as Three, host.scene as THREE_NS.Object3D)
  }

  const choice = (id: string, name: string, ids: readonly string[], fallback: string): ModuleControl => ({ kind: 'choice', id, name, options: ids.map((optionId) => ({ id: optionId, name: optionId })), default: fallback })

  return {
    id: MANNEQUIN_AREA_ID,
    name: text.name,
    group: text.group,
    ground: { surface: 'concrete_slab' },
    items: () => [],
    area: (): ModuleArea => ({ placements: [], view: { eye: [0, 1.5, 7], target: [0, 1, 0] } }),
    controls: (): ModuleControl[] => [
      choice('sequence', text.sequence, sequenceIds, 'walk'),
      choice('body', text.body, MANNEQUIN_ROW.map((entry) => entry.id), 'average_m'),
      choice('hair', text.hair, HAIR_STYLES, 'none'),
      { kind: 'number', id: 'speed', name: text.speed, min: 0, max: 3, step: 0.25, default: 1 },
      { kind: 'action', id: 'restart', name: 'restart' },
    ],
    layers: (): ModuleLayer[] => (['axes', 'centre_of_mass', 'support', 'trails'] as const).map((id) => ({ id, name: text[id], default: false })),
    metrics: (): ModuleMetric[] => [
      { id: 'time', name: text.time, unit: 's', digits: 2, read: () => settings.time },
      { id: 'caption', name: text.caption, read: () => caption },
    ],
    seek(seconds: number) {
      settings.paused = true
      settings.time = seconds
      step(0)
    },
    select,
    durationOf: (sequenceId) => (sequenceId === 'sweep_all' ? pure.jointSweeps(skeletonOf(settings.body)) : pure.DEMO_SEQUENCES.find((sequence) => sequence.id === sequenceId))?.duration ?? 0,
    setStageVisible(visible) {
      if (stage) stage.root.visible = visible
      if (label) label.visible = visible
    },
    sequenceIds,
    get stage() {
      return stage
    },
    get row() {
      return row
    },
    attach(lent) {
      host = lent
      const THREE = lent.THREE as Three
      const scene = lent.scene as THREE_NS.Object3D
      row = MANNEQUIN_ROW.map((body, index) => {
        const skeleton = skeletonOf(body.id)
        const mannequin = createMannequin(skeleton, { THREE })
        const rest = pure.createPosedSkeleton(skeleton)
        pure.poseSkeleton(skeleton, pure.createPose(skeleton), rest)
        mannequin.apply(rest)
        mannequin.root.position.set(-4 + index * 1.1, 0, 3)
        scene.add(mannequin.root)
        return mannequin
      })
      label = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: false }))
      label.scale.set(2.4, 0.3, 1)
      label.position.set(0, 2.3, 0)
      label.renderOrder = 30
      scene.add(label)
      buildStage(THREE, scene)
      const stopChange = lent.bench?.onChange(onChange)
      const stopFrame = lent.onFrame((dt) => step(dt))
      return () => {
        stopChange?.()
        stopFrame()
        for (const mannequin of row) mannequin.dispose()
        row = []
        stage?.dispose()
        stage = null
        if (label) {
          scene.remove(label)
          ;(label.material as THREE_NS.SpriteMaterial).map?.dispose()
          discardObject3D(label)
          label = null
        }
        host = null
      }
    },
  }
}
