import { ANTHROPOMETRY_REFERENCE, skeleton as pure } from '@adatechnology/game-characters'
import type { BenchChange, ModuleArea, ModuleControl, ModuleHost, ModuleLayer, ModuleMetric, TestableModule } from '@adatechnology/game-contracts'
import { discardObject3D } from '@adatechnology/game-shapes-three'

import { HAIR_STYLES, createMannequin } from '../mannequin'
import type { HairStyle, Mannequin } from '../mannequin'
import { rankedRatiosOf } from './ranked-ratios'
import type { THREE_NS, Three } from '../three'

export const MANNEQUIN_AREA_ID = 'mannequin_area'

/**
 * The bodies of the row, all from data: the adult median stature of each sex (`ANTHROPOMETRY_REFERENCE.body.referenceStatureMm`), the thinnest build the sections accept (the lowest sourced BMI of the sex), the normal-class build 1, the obese end of the table (its top class centre) and a strong body at build 1; a child from the middle of the child preset of the people
 * catalogue, which the composition layer passes in (`MannequinTestOptions.child`). Stature in metres; `build` moves girths and mass only.
 */
export type MannequinChild = { readonly heightMetres: readonly [number, number]; readonly build: readonly [number, number] }
const middle = (range: readonly [number, number]): number => (range[0] + range[1]) / 2
const { bmi: BMI_TABLE, referenceStatureMm: MEDIAN_STATURE_MM } = ANTHROPOMETRY_REFERENCE.body
const THINNEST = { male: pure.buildOfBmi(BMI_TABLE.floor.male, 'male'), female: pure.buildOfBmi(BMI_TABLE.floor.female, 'female') } as const
const FULLEST = { male: pure.buildOfBmi(BMI_TABLE.classCentres.male[3]!, 'male'), female: pure.buildOfBmi(BMI_TABLE.classCentres.female[3]!, 'female') } as const
const adult = (id: string, sex: 'male' | 'female', build: number, muscularity: 'weak' | 'medium' | 'strong') => ({ id, stature: MEDIAN_STATURE_MM[sex] / 1000, sex, age: 30, build, muscularity }) as const
const ADULT_ROW = [
  adult('thin_f', 'female', THINNEST.female, 'medium'),
  adult('average_f', 'female', 1, 'medium'),
  adult('full_f', 'female', FULLEST.female, 'medium'),
  adult('strong_f', 'female', 1, 'strong'),
  adult('thin_m', 'male', THINNEST.male, 'medium'),
  adult('average_m', 'male', 1, 'medium'),
  adult('full_m', 'male', FULLEST.male, 'medium'),
  adult('strong_m', 'male', 1, 'strong'),
] as const
const childOf = (childPreset: MannequinChild) => ({ id: 'child', stature: middle(childPreset.heightMetres), sex: 'male', age: 6, build: middle(childPreset.build), muscularity: 'medium' }) as const
export type MannequinBody = ReturnType<typeof childOf> | (typeof ADULT_ROW)[number]
/** The row: the child first when the composition layer gives the child preset, the adults always (the kit holds no child ranges of its own: they are the people catalogue's). */
export const mannequinRowOf = (childPreset?: MannequinChild): readonly MannequinBody[] => (childPreset ? [childOf(childPreset), ...ADULT_ROW] : ADULT_ROW)
export type MannequinBodyId = MannequinBody['id']
const measuresOfBody = (body: MannequinBody): pure.BodyMeasures => pure.bodyMeasuresOf({ stature: body.stature, sex: body.sex, age: body.age, build: body.build, muscularity: body.muscularity })
/** The build class the row names a body by: the thin and full ends of the table, the normal class between them; the child is its own class. */
const buildClassOf = (body: MannequinBody): string => (body.id === 'child' ? 'child' : body.id.startsWith('thin') ? 'thin' : body.id.startsWith('full') ? 'full' : 'medium')
/** The label under a body, three lines: stature, sex and build class; muscularity and the build factor; BMI and mass (mass over stature squared, and the mass itself). */
export const bodyLabel = (body: MannequinBody): [string, string, string] => {
  const m = measuresOfBody(body)
  return [`${body.stature.toFixed(2)} m  ${body.sex === 'male' ? 'M' : 'F'}  build ${buildClassOf(body)}`, `muscle ${body.muscularity}  (build x ${body.build.toFixed(2)})`, `BMI ${(m.mass / (m.stature * m.stature)).toFixed(1)}  mass ${m.mass.toFixed(0)} kg`]
}

/** The spacing of the row, the board behind it and where the bodies stand: all in metres of the stage. */
const ROW_SPACING = 0.8
/**
 * The grazing light (a reading layer: a surface that turns fast shows as a line in it): the sun at this intensity from the side (+x) or from above, nearly parallel to the front of the
 * bodies, with the room's other lights at this share of theirs; where it comes from and points, metres.
 */
const GRAZING_INTENSITY = 3
const OTHER_LIGHTS_SHARE = 0.08
const GRAZING_AIM: readonly [number, number, number] = [0, 0.88, 0]
const GRAZING_FROM: Record<'grazing_side' | 'grazing_top', readonly [number, number, number]> = { grazing_side: [4, 0.88, 0.6], grazing_top: [0.3, 6, 1.2] }
const BOARD_BEHIND = 0.9
const BOARD_HEIGHT = 3.4

const TEXT = {
  en: { group: 'Characters', name: 'Anatomical mannequin', sequence: 'Sequence', body: 'Body on the stage', hair: 'Hair', speed: 'Speed', axes: 'Joint axes and limits', centre_of_mass: 'Centre of mass', support: 'Support polygon', trails: 'Hand and foot trails', grazing_side: 'Grazing light from the side', grazing_top: 'Grazing light from above', caption: 'Now', time: 'Sequence time' },
  'pt-BR': { group: 'Personagens', name: 'Boneco anatômico', sequence: 'Sequência', body: 'Corpo no palco', hair: 'Cabelo', speed: 'Velocidade', axes: 'Eixos e limites das juntas', centre_of_mass: 'Centro de massa', support: 'Polígono de apoio', trails: 'Rastros de mãos e pés', grazing_side: 'Luz rasante pelo lado', grazing_top: 'Luz rasante de cima', caption: 'Agora', time: 'Tempo da sequência' },
} as const

export type MannequinTestOptions = {
  readonly locale?: string
  /** The child preset of the people catalogue (`AGE_PRESETS`, id `child`): the ranges the child of the row is taken from. Without it the row holds the adults only. */
  readonly child?: MannequinChild
}
export type MannequinTestModule = TestableModule & {
  /** For the room page and the checks: pauses at `seconds` of the sequence. */
  seek(seconds: number): void
  select(sequenceId: string): void
  durationOf(sequenceId: string): number
  /** Hides or shows the stage mannequin and its caption (the caption alone with `caption`), for prints of the row or of one body. */
  setStageVisible(visible: boolean, caption?: boolean): void
  /** Hides or shows the row of bodies and their labels (for prints of one body). */
  setRowVisible(visible: boolean): void
  /** Turns every body (the row's and the stage's) about its own vertical axis, radians: the camera stays, so every print is from the same side of the stage. */
  turn(yaw: number): void
  /** Puts this body of the row on the stage. */
  setBody(id: MannequinBodyId): void
  /** Shows only these row bodies, side by side centred on x = 0, `spacing` metres apart (labels under them unless `labels` is false). */
  arrange(ids: readonly MannequinBodyId[], spacing: number, labels?: boolean): void
  /** Hides or shows the heads (with the face and hair) of the row bodies and of the stage body. */
  setHeadsVisible(visible: boolean): void
  /** Turns both hips of every row body by the given angles (degrees, the skeleton's hip slots); zero for both is the rest pose. */
  poseRowHips(flexion: number, abduction: number): void
  /** The eight ranked sex ratios of a body of the row: the model's value and the sourced one of its sex. */
  ratiosOf(id: MannequinBodyId): { name: string; model: number; sourced: number }[]
  /** The labels under the row bodies, in row order. */
  readonly rowLabels: readonly THREE_NS.Sprite[]
  readonly sequenceIds: readonly string[]
  readonly stage: Mannequin | null
  readonly row: readonly Mannequin[]
}

/**
 * The anatomical mannequin area (spec 027 T1.3c): a row of mannequins of the extremes at rest, and a stage where one plays the demo sequences (`game-characters` skeleton
 * `DEMO_SEQUENCES` plus the sweep of every joint) in a loop with a caption. The reading layers are the bench's layers. Everything drawn comes from the pure skeleton.
 */
export function createMannequinTestModule(options: MannequinTestOptions = {}): MannequinTestModule {
  const MANNEQUIN_ROW = mannequinRowOf(options.child)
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
  let board: THREE_NS.Mesh | null = null
  let rowLabels: THREE_NS.Sprite[] = []
  let yaw = 0
  const skeletonOf = (id: MannequinBodyId): pure.Skeleton => {
    const body = MANNEQUIN_ROW.find((entry) => entry.id === id)!
    return pure.buildSkeleton(pure.bodyMeasuresOf({ stature: body.stature, sex: body.sex, age: body.age, build: body.build, muscularity: body.muscularity }))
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
    applyGrazing()
  }

  /** What the grazing layers changed, to put back: the room's lights' intensities and the sun's position, intensity and aim. */
  const dimmed = new Map<THREE_NS.Light, number>()
  let sun: { light: THREE_NS.DirectionalLight; position: THREE_NS.Vector3; intensity: number; aim: THREE_NS.Vector3 } | null = null
  const putBack = (): void => {
    for (const [light, intensity] of dimmed) light.intensity = intensity
    dimmed.clear()
    if (sun) {
      sun.light.position.copy(sun.position)
      sun.light.intensity = sun.intensity
      sun.light.target.position.copy(sun.aim)
      sun = null
    }
  }
  /**
   * The grazing layers: the room's sun (the lights have one owner, the LightBudget, which has no directional light, so none is made here) is moved to the side (+x) or above, nearly parallel to
   * the front of the bodies, at a strong intensity, with the room's other lights at a small share of theirs; off, everything back as it was.
   */
  const applyGrazing = (): void => {
    if (!host) return
    const mode = host.bench?.layer('grazing_side') ? 'grazing_side' : host.bench?.layer('grazing_top') ? 'grazing_top' : null
    if (!mode) return putBack()
    let root: THREE_NS.Object3D = host.scene as THREE_NS.Object3D
    while (root.parent) root = root.parent
    root.traverse((object) => {
      const light = object as THREE_NS.Light
      if (!light.isLight) return
      const directional = light as THREE_NS.DirectionalLight
      if (directional.isDirectionalLight && !sun) {
        sun = { light: directional, position: directional.position.clone(), intensity: directional.intensity, aim: directional.target.position.clone() }
      }
      if (sun?.light === light) return
      if (!dimmed.has(light)) dimmed.set(light, light.intensity)
      light.intensity = dimmed.get(light)! * OTHER_LIGHTS_SHARE
    })
    if (sun) {
      sun.light.position.set(...GRAZING_FROM[mode])
      sun.light.target.position.set(...GRAZING_AIM)
      sun.light.target.updateMatrixWorld()
      sun.light.intensity = GRAZING_INTENSITY
    }
  }

  const drawLabel = (THREE: Three, target: THREE_NS.Sprite | null, words: string | readonly string[]): void => {
    if (!target) return
    const canvas = document.createElement('canvas')
    canvas.width = 512
    const lines = typeof words === 'string' ? [words] : words
    canvas.height = 36 + lines.length * 40
    const context = canvas.getContext('2d')
    if (context) {
      context.fillStyle = 'rgba(20,20,20,0.75)'
      context.fillRect(0, 0, 512, canvas.height)
      context.fillStyle = '#ffffff'
      context.font = '30px sans-serif'
      lines.forEach((line, k) => context.fillText(line, 12, 44 + k * 40))
    }
    const material = target.material as THREE_NS.SpriteMaterial
    material.map?.dispose()
    material.map = new THREE.CanvasTexture(canvas)
    material.needsUpdate = true
  }

  /** The height scale behind the bodies: a slate board with a line every 10 cm, bolder every 50 cm, and the height written at every 50 cm each 1.2 m along it. */
  const buildBoard = (THREE: Three, scene: THREE_NS.Object3D): void => {
    const width = ROW_SPACING * MANNEQUIN_ROW.length + 2
    const pixelsPerMetre = 220
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(width * pixelsPerMetre)
    canvas.height = Math.round(BOARD_HEIGHT * pixelsPerMetre)
    const context = canvas.getContext('2d')
    if (context) {
      context.fillStyle = '#5d6672'
      context.fillRect(0, 0, canvas.width, canvas.height)
      const yOf = (metres: number): number => canvas.height - metres * pixelsPerMetre
      for (let cm = 0; cm <= BOARD_HEIGHT * 100; cm += 10) {
        const major = cm % 50 === 0
        context.strokeStyle = major ? '#ffffff' : 'rgba(255,255,255,0.45)'
        context.lineWidth = major ? 3 : 1.5
        context.beginPath()
        context.moveTo(0, yOf(cm / 100))
        context.lineTo(canvas.width, yOf(cm / 100))
        context.stroke()
        if (major && cm > 0) {
          context.font = 'bold 30px sans-serif'
          context.fillStyle = '#ffffff'
          for (let x = 0.6; x < width; x += 1.2) context.fillText(`${(cm / 100).toFixed(1)} m`, x * pixelsPerMetre, yOf(cm / 100) - 6)
        }
      }
    }
    const texture = new THREE.CanvasTexture(canvas)
    texture.colorSpace = THREE.SRGBColorSpace
    const material = new THREE.MeshBasicMaterial({ map: texture, color: context ? 0xffffff : 0x5d6672 })
    board = new THREE.Mesh(new THREE.PlaneGeometry(width, BOARD_HEIGHT), material)
    board.name = 'height-scale'
    board.position.set(0, BOARD_HEIGHT / 2, -BOARD_BEHIND)
    scene.add(board)
  }

  const buildStage = (THREE: Three, scene: THREE_NS.Object3D): void => {
    if (stage) {
      scene.remove(stage.root)
      stage.dispose()
    }
    stageSkeleton = skeletonOf(settings.body)
    stage = createMannequin(stageSkeleton, { THREE, hair: settings.hair })
    stage.root.position.set(0, 0, 0)
    stage.root.rotation.y = yaw
    label?.position.set(0, stageSkeleton.measures.stature + 0.3, 0)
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
      if (host) drawLabel(host.THREE as Three, label, `${compiled.sequence.name[(options.locale ?? 'pt-BR') as 'en' | 'pt-BR'] ?? compiled.sequence.id}: ${words}`)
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
    area: (): ModuleArea => ({ placements: [], view: { eye: [0, 1.4, 7.5], target: [0, 0.95, 0] } }),
    controls: (): ModuleControl[] => [
      choice('sequence', text.sequence, sequenceIds, 'walk'),
      choice('body', text.body, MANNEQUIN_ROW.map((entry) => entry.id), 'average_m'),
      choice('hair', text.hair, HAIR_STYLES, 'none'),
      { kind: 'number', id: 'speed', name: text.speed, min: 0, max: 3, step: 0.25, default: 1 },
      { kind: 'action', id: 'restart', name: 'restart' },
    ],
    layers: (): ModuleLayer[] => (['axes', 'centre_of_mass', 'support', 'trails', 'grazing_side', 'grazing_top'] as const).map((id) => ({ id, name: text[id], default: false })),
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
    setStageVisible(visible, caption = visible) {
      if (stage) stage.root.visible = visible
      if (label) label.visible = caption
    },
    setRowVisible(visible) {
      for (const mannequin of row) mannequin.root.visible = visible
      for (const sprite of rowLabels) sprite.visible = visible
    },
    turn(next) {
      yaw = next
      for (const mannequin of [...row, ...(stage ? [stage] : [])]) mannequin.root.rotation.y = next
    },
    arrange(ids, spacing, labels = true) {
      MANNEQUIN_ROW.forEach((body, i) => {
        const k = ids.indexOf(body.id)
        const shown = k >= 0
        row[i]!.root.visible = shown
        rowLabels[i]!.visible = shown && labels
        if (!shown) return
        const x = (k - (ids.length - 1) / 2) * spacing
        row[i]!.root.position.x = x
        rowLabels[i]!.position.x = x
      })
    },
    setHeadsVisible(visible) {
      for (const mannequin of [...row, ...(stage ? [stage] : [])]) for (const id of ['head', 'jaw', 'eyeL', 'eyeR']) mannequin.nodes.get(id)!.visible = visible
    },
    poseRowHips(flexion, abduction) {
      MANNEQUIN_ROW.forEach((body, i) => {
        const skeleton = skeletonOf(body.id)
        const pose = pure.createPose(skeleton)
        for (const hip of ['hipL', 'hipR']) {
          pose[pure.poseSlot(skeleton, hip, 'flexion')] = flexion
          pose[pure.poseSlot(skeleton, hip, 'abduction')] = abduction
        }
        const posed = pure.createPosedSkeleton(skeleton)
        pure.poseSkeleton(skeleton, pose, posed)
        row[i]!.apply(posed)
      })
    },
    ratiosOf: (id) => rankedRatiosOf(measuresOfBody(MANNEQUIN_ROW.find((entry) => entry.id === id)!)),
    setBody(id) {
      settings.body = id
      if (host) buildStage(host.THREE as Three, host.scene as THREE_NS.Object3D)
    },
    get rowLabels() {
      return rowLabels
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
      buildBoard(THREE, scene)
      rowLabels = []
      row = MANNEQUIN_ROW.map((body, index) => {
        const skeleton = skeletonOf(body.id)
        const mannequin = createMannequin(skeleton, { THREE })
        const rest = pure.createPosedSkeleton(skeleton)
        pure.poseSkeleton(skeleton, pure.createPose(skeleton), rest)
        mannequin.apply(rest)
        const x = (index - (MANNEQUIN_ROW.length - 1) / 2) * ROW_SPACING
        mannequin.root.position.set(x, 0, 0)
        scene.add(mannequin.root)
        // the label hangs below the floor line in front of the feet (never over them), readable from the front camera
        const text = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: false }))
        text.scale.set(1, 156 / 512, 1)
        text.position.set(x, -0.17, 0.55)
        text.renderOrder = 30
        scene.add(text)
        drawLabel(THREE, text, bodyLabel(body))
        rowLabels.push(text)
        return mannequin
      })
      label = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: false }))
      label.scale.set(2.4, 0.3, 1)
      label.position.set(0, 2.3, 0)
      label.renderOrder = 30
      scene.add(label)
      buildStage(THREE, scene)
      const stopChange = lent.bench?.onChange(onChange)
      const stopFrame = lent.onFrame((dt) => {
        step(dt)
        if (dimmed.size > 0 || sun) applyGrazing()
      })
      return () => {
        stopChange?.()
        stopFrame()
        for (const mannequin of row) mannequin.dispose()
        row = []
        for (const sprite of rowLabels) {
          scene.remove(sprite)
          ;(sprite.material as THREE_NS.SpriteMaterial).map?.dispose()
          discardObject3D(sprite)
        }
        rowLabels = []
        if (board) {
          scene.remove(board)
          ;(board.material as THREE_NS.MeshBasicMaterial).map?.dispose()
          discardObject3D(board)
          board = null
        }
        stage?.dispose()
        stage = null
        putBack()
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
