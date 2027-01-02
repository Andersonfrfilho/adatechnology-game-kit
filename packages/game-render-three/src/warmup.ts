import { WARM_UP_PROBES_KEY } from '@adatechnology/game-contracts'
import type { WarmUpProbesSource } from '@adatechnology/game-contracts'
import type { BufferGeometry, Camera, Material, Object3D, Scene, WebGLRenderTarget } from 'three'

import { fogStateOf, lightSignature } from './lights/scene-state'
import type { FogState } from './lights/types'
import { createMaterialAnchors } from './pools/anchors'
import { hasMissingDistanceMaterial } from './probes'
import type { ThreeLib } from './three-lib'
import type { EffectWarmup, ProgramWarmup, WarmupContext, WarmupOptions, WarmupProbe, WarmupReport, WarmupRenderer } from './warmup-types'

const EFFECT_STEP_SECONDS = 1 / 50
const DEFAULT_EFFECT_FRAMES = 3
/** Programs finished per task by `warmUpAsync`: each first read of a program waits for its link. */
const FINISH_CHUNK = 16

type WarmStep = 'compile' | 'yield'

const nextTask = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0))
/** How long `linkInParallel` waits between two looks at the programs still linking (three's own `compileAsync` waits 10 ms). */
const LINK_POLL_MS = 10
const wait = (milliseconds: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, milliseconds))

type LinkingProgram = { isReady?(): boolean }

/**
 * `renderer.compile` and then the wait for each program it started to report linked: what three's `compileAsync` does, except that a material whose
 * program is gone before it reports (disposed meanwhile: the room cleared, an effect ended) is dropped instead of read. three r160's `compileAsync`
 * reads `currentProgram.isReady()` of such a material and throws from its timer, out of reach of any caller (a page error on every `room.clear()`
 * during the warm-up). A renderer whose `compile` does not hand back the materials (a fake, an older three) gets one task instead.
 */
async function linkInParallel(renderer: WarmupRenderer, scene: Object3D, camera: Camera): Promise<void> {
  const compiled = renderer.compile(scene, camera)
  const properties = renderer.properties
  if (!(compiled instanceof Set) || typeof properties?.get !== 'function') return nextTask()
  const linking = new Set<object>(compiled as Set<object>)
  for (;;) {
    for (const material of linking) {
      const program = (properties.get(material) as { currentProgram?: LinkingProgram } | undefined)?.currentProgram
      if (program === undefined || typeof program.isReady !== 'function' || program.isReady()) linking.delete(material)
    }
    if (linking.size === 0) return
    await wait(LINK_POLL_MS)
  }
}

function chunksOf<TItem>(items: readonly TItem[], size: number): TItem[][] {
  const chunks: TItem[][] = []
  for (let at = 0; at < items.length; at += size) chunks.push(items.slice(at, at + size))
  return chunks
}
const WARM_FOG_DENSITY = 0.01
const WARM_FOG_FAR = 100

/** Programs kept to name what linked after the warm-up (`linkedKeysSince`): the count goes on, but a context that links for hours does not hold every freed `WebGLProgram` (CLAUDE.md §8). */
const KEPT_LINKED_PROGRAMS = 64

type LinkCounter = { count: number; readonly programs: WebGLProgram[] }
/** `owned`: the probe made its materials for this warm-up alone (what an object carries), so the warm-up disposes the ones its anchors do not keep. */
type BuiltProbe = { readonly probe: WarmupProbe; readonly built: ReturnType<WarmupProbe['build']>; readonly owned?: boolean }

function register<TItem>(items: Set<TItem>, item: TItem): () => void {
  items.add(item)
  return () => void items.delete(item)
}

function countLinks(context: WarmupContext, counters: WeakMap<WarmupContext, LinkCounter>): void {
  const existing = counters.get(context)
  if (existing !== undefined) {
    existing.count = 0
    existing.programs.length = 0
    return
  }
  const counter: LinkCounter = { count: 0, programs: [] }
  counters.set(context, counter)
  const original = context.linkProgram.bind(context)
  context.linkProgram = (program) => {
    counter.count++
    if (counter.programs.length < KEPT_LINKED_PROGRAMS) counter.programs.push(program)
    original(program)
  }
}

function failedProgram(renderer: WarmupRenderer): string | undefined {
  const context = renderer.getContext()
  for (const program of renderer.info.programs ?? []) {
    const linked = program as { diagnostics?: { runnable?: boolean; programLog?: string }; program?: WebGLProgram }
    if (linked.diagnostics?.runnable === false) return linked.diagnostics.programLog ?? 'program failed to link'
    if (linked.program === undefined || context.LINK_STATUS === undefined || context.getProgramParameter === undefined) continue
    if (context.getProgramParameter(linked.program, context.LINK_STATUS) === false) return context.getProgramInfoLog?.(linked.program) || 'program failed to link'
  }
  return undefined
}

/**
 * Turns off three's per-program check: with it on, the first draw of each program reads the program's and both shaders' info logs, three calls that
 * each wait on the GPU process (753 calls, 19 s of one task at the test room's load, 2026-11-27). The warm-up reads each program's link status
 * instead (a cheap call) and only the log of one that failed.
 */
function quietLinkChecks(renderer: WarmupRenderer): void {
  if (renderer.debug !== undefined) renderer.debug.checkShaderErrors = false
}

/**
 * Finishes every program the renderer holds: three.js links a program when a material first compiles, but reads its link status, its logs and its
 * uniform locations only on the program's first draw (`getUniforms`), and that read waits for the driver to end the link: ~7 ms a program on the
 * RTX 5070 laptop, 43 ms for the six shadow-receiving programs the horde chain's first blast drew for the first time (perf.mjs, 2026-11-03).
 * A program linked here and drawn only in play (a hidden part of a vehicle, an effect of another area) pays that at load instead.
 */
function finishPrograms(programs: ReadonlyArray<object>): number {
  let finished = 0
  for (const program of programs) {
    const linked = program as { getUniforms?: () => unknown; getAttributes?: () => unknown }
    if (typeof linked.getUniforms !== 'function') continue
    linked.getUniforms()
    linked.getAttributes?.()
    finished++
  }
  return finished
}

export function createProgramWarmup(THREE: Pick<ThreeLib, 'Group' | 'Sprite' | 'SpriteMaterial' | 'DataTexture' | 'Fog' | 'FogExp2' | 'Mesh' | 'Points' | 'LineSegments' | 'BufferGeometry' | 'BufferAttribute' | 'WebGLRenderTarget'>): ProgramWarmup {
  const probes = new Set<WarmupProbe>()
  const effects = new Set<EffectWarmup>()
  const textures = new Set<Parameters<WarmupRenderer['initTexture']>[0]>()
  const anchors = createMaterialAnchors()
  const linkCounters = new WeakMap<WarmupContext, LinkCounter>()
  /** The host's fog of each scene being warmed, and how many warm-ups of it are running: they overlap (the room's frame and the page's boot), and the scene holds a temporary fog meanwhile. */
  const hostFogs = new WeakMap<Scene, { readonly fog: Scene['fog']; warmUps: number }>()

  /** Takes note of the scene's own fog before the temporary ones and returns the undo. A warm-up that starts during another one must not take that one's temporary fog for the host's. */
  function borrowFog(scene: Scene): () => void {
    const host = hostFogs.get(scene) ?? { fog: scene.fog, warmUps: 0 }
    hostFogs.set(scene, host)
    host.warmUps++
    return () => {
      scene.fog = host.fog
      if (--host.warmUps === 0) hostFogs.delete(scene)
    }
  }

  function setFog(scene: Scene, state: FogState): void {
    const color = scene.fog?.color.getHex() ?? 0
    if (state === 'none') scene.fog = null
    else if (state === 'linear' && (scene.fog as { isFog?: boolean } | null)?.isFog !== true) scene.fog = new THREE.Fog(color, 1, WARM_FOG_FAR)
    else if (state === 'exp2' && (scene.fog as { isFogExp2?: boolean } | null)?.isFogExp2 !== true) scene.fog = new THREE.FogExp2(color, WARM_FOG_DENSITY)
  }

  /**
   * The stand-in for the canvas: a warm-up never draws on the screen (it runs over several tasks in play, and the browser showed each of them: the probes and
   * the bare sky over the game). A plain render target would link other programs (three turns tone mapping off and the output linear for one); one flagged as
   * an XR target with the canvas's colour space links the very programs of the screen. Same bytes and samples as the canvas, a single pixel.
   */
  function offScreenSurface(renderer: WarmupRenderer): WebGLRenderTarget {
    const context = renderer.getContext()
    const samples = context.SAMPLES === undefined ? 0 : Number(context.getParameter(context.SAMPLES)) || 0
    const surface = new THREE.WebGLRenderTarget(1, 1, { samples })
    surface.texture.colorSpace = renderer.outputColorSpace as typeof surface.texture.colorSpace
    surface.texture.internalFormat = 'RGBA8'
    return Object.assign(surface, { isXRRenderTarget: true })
  }

  function draw(renderer: WarmupRenderer, scene: Scene, camera: Camera, surface: WebGLRenderTarget): void {
    renderer.setRenderTarget(surface)
    renderer.compile(scene, camera)
    renderer.render(scene, camera)
  }

  /**
   * Hides every drawable of the scene outside `root` and returns the undo. An object with a light under it stays: the lights are what the programs
   * are keyed by, and hiding one would warm programs for a light count the game never draws.
   */
  function drawOnly(scene: Scene, root: Object3D): () => void {
    const hidden: Object3D[] = []
    const visit = (object: Object3D): void => {
      if (object === root || !object.visible) return
      const drawable = object as Object3D & { isMesh?: boolean; isPoints?: boolean; isLine?: boolean; isSprite?: boolean }
      if (drawable.isMesh === true || drawable.isPoints === true || drawable.isLine === true || drawable.isSprite === true) {
        if (!holdsLight(object) && !holdsObject(object, root)) {
          object.visible = false
          hidden.push(object)
          return
        }
      }
      for (const child of object.children) visit(child)
    }
    for (const child of scene.children) visit(child)
    return () => hidden.forEach((object) => (object.visible = true))
  }

  function holdsLight(object: Object3D): boolean {
    let found = false
    object.traverse((each) => {
      if ((each as { isLight?: boolean }).isLight === true) found = true
    })
    return found
  }

  function holdsObject(object: Object3D, target: Object3D): boolean {
    for (let at: Object3D | null = target; at !== null; at = at.parent) if (at === object) return true
    return false
  }

  function playEffect(renderer: WarmupRenderer, scene: Scene, camera: Camera, effect: EffectWarmup, surface: WebGLRenderTarget): void {
    const root = effect.root?.()
    const restore = root === null || root === undefined ? (): void => undefined : drawOnly(scene, root)
    try {
      playFrames(renderer, scene, camera, effect, surface, root ?? scene)
    } finally {
      restore()
    }
  }

  /**
   * Plays the effect and draws each frame with frustum culling off for everything under `drawn` (the effect's `root`; the whole scene when it has none, which then is drawn
   * whole each frame too): it plays at a point of the world the camera may be looking away from at load, and a mesh the camera does not see (a shock's shell and ring, a
   * solid particle) links its program only when it is drawn, which would then be the first blast of play. What a step makes is picked in the same frame, after the step and
   * before the draw; the undo puts culling back on the ones that had it.
   */
  function playFrames(renderer: WarmupRenderer, scene: Scene, camera: Camera, effect: EffectWarmup, surface: WebGLRenderTarget, drawn: Object3D): void {
    const culled = new Set<Object3D>()
    effect.play()
    try {
      for (let frame = 0; frame < (effect.frames ?? DEFAULT_EFFECT_FRAMES); frame++) {
        effect.step(EFFECT_STEP_SECONDS)
        drawn.traverse((object) => {
          if (object.frustumCulled) {
            object.frustumCulled = false
            culled.add(object)
          }
        })
        renderer.setRenderTarget(surface)
        renderer.render(scene, camera)
      }
    } finally {
      // culling comes back even when the effect's `stop` throws
      try {
        effect.stop()
      } finally {
        culled.forEach((object) => (object.frustumCulled = true))
      }
    }
  }

  /** One object per material, of the kind its program is for, each a single triangle: drawn once so that the program is used, not only linked. */
  function materialsProbe(materials: readonly Material[]): BuiltProbe {
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, 0, 0.001, 0, 0, 0, 0.001, 0]), 3))
    const group = new THREE.Group()
    for (const material of materials) group.add(drawableOf(material, geometry))
    return { probe: { id: 'materials', build: () => ({ group, materials: [], dispose: () => geometry.dispose() }) }, built: { group, materials: [], dispose: () => geometry.dispose() } }
  }

  function drawableOf(material: Material, geometry: BufferGeometry): Object3D {
    const flags = material as { isSpriteMaterial?: boolean; isPointsMaterial?: boolean; isLineBasicMaterial?: boolean }
    const object: Object3D =
      flags.isSpriteMaterial === true ? new THREE.Sprite(material as never)
      : flags.isPointsMaterial === true ? new THREE.Points(geometry, material)
      : flags.isLineBasicMaterial === true ? new THREE.LineSegments(geometry, material)
      : new THREE.Mesh(geometry, material)
    object.frustumCulled = false
    return object
  }

  function buildProbes(scene: Scene, materials: readonly Material[] | undefined): BuiltProbe[] {
    const built = [...probes].map((probe) => ({ probe, built: probe.build() }))
    if (materials !== undefined && materials.length > 0) built.push(materialsProbe(materials))
    return [...built, ...carriedProbes(scene)]
  }

  /**
   * The probes the objects of the scene carry (`userData[WARM_UP_PROBES_KEY]`): what an object makes only at its first hit (the shell and the bricks of a cut wall), drawn
   * with the scene by every host that warms it. Only a host that registered a probe used to link them: a house of a module's area linked its breach programs in the frame
   * of the first shot on its walls (one ~150 ms frame per shot on the integrated GPU, 2026-12-21).
   */
  function carriedProbes(scene: Scene): BuiltProbe[] {
    const sources: Array<{ readonly id: string; readonly source: WarmUpProbesSource }> = []
    scene.traverse((object) => {
      const source = object.userData[WARM_UP_PROBES_KEY] as unknown
      if (typeof source === 'function') sources.push({ id: `carried:${object.name || object.uuid}`, source: source as WarmUpProbesSource })
    })
    const built: BuiltProbe[] = []
    // equal objects (a street of the same house) link the same programs: the first of each key is built, not one set of probes per object
    const keys = new Set<string>()
    for (const { id, source } of sources) {
      const key = source.key?.() ?? null
      if (key !== null) {
        if (keys.has(key)) continue
        keys.add(key)
      }
      const probes = source()
      if (probes === null) continue
      const group = probes.group as Object3D
      const item = { group, materials: materialsUnder(group), dispose: () => probes.dispose() }
      built.push({ probe: { id, build: () => item }, built: item, owned: true })
    }
    return built
  }

  function materialsUnder(group: Object3D): Material[] {
    const found = new Set<Material>()
    group.traverse((object) => {
      const material = (object as { material?: Material | Material[] }).material
      for (const each of Array.isArray(material) ? material : material ? [material] : []) found.add(each)
    })
    return [...found]
  }

  function addProbes(scene: Scene, built: readonly BuiltProbe[]): void {
    for (const { probe, built: item } of built) {
      const missing = hasMissingDistanceMaterial(item.group)
      if (missing !== undefined) throw new Error(`warmup probe "${probe.id}": instanced mesh "${missing}" casts shadows with a customDepthMaterial but no customDistanceMaterial`)
      scene.add(item.group)
    }
  }

  function removeProbes(scene: Scene, built: readonly BuiltProbe[]): void {
    for (const { built: item, owned } of built) {
      scene.remove(item.group)
      item.dispose()
      // a material the anchors refuse is of a program that is kept already: its use count of the program must go down, or the program is never freed
      for (const material of item.materials) if (!anchors.offer(material) && owned === true) material.dispose()
    }
  }

  function drawState(renderer: WarmupRenderer, scene: Scene, camera: Camera, at: { readonly index: number; readonly options: WarmupOptions; readonly surface: WebGLRenderTarget }): void {
    // the compile already covers the fog variants: later states only draw what they drew, and shadow maps and GPU uploads are not redone for nothing
    const restoreCulling = at.index === 0 ? drawEverything(scene, at.options.shadowCasters !== 'visible') : (): void => undefined
    try {
      draw(renderer, scene, camera, at.surface)
    } finally {
      restoreCulling()
    }
  }

  /**
   * Turns off frustum culling of every object of the scene and returns the undo: three r160 links a program only when its object is drawn, and an object outside the
   * camera at load (behind it, or past the edge) would link it the first time it comes into view, in play. A shadow caster is also culled by the light's shadow camera in the
   * shadow pass (the sun's box follows the player), so its depth and distance programs need it too; `casters: false` (`shadowCasters: 'visible'`) leaves those culled.
   */
  function drawEverything(scene: Scene, casters: boolean): () => void {
    const culled: Object3D[] = []
    scene.traverse((object) => {
      if (object.frustumCulled && (casters || !object.castShadow)) {
        object.frustumCulled = false
        culled.push(object)
      }
    })
    return () => culled.forEach((object) => (object.frustumCulled = true))
  }

  /** Makes every instanced batch draw at least once: three skips an empty instanced batch, and a driver finishes a program's state on its first real draw (a 200 ms stall). Returns the undo. */
  function forceDraws(scene: Scene): () => void {
    const undo: Array<() => void> = []
    scene.traverse((object) => {
      const drawable = object as Object3D & { isInstancedMesh?: boolean; count?: number; geometry?: { isInstancedBufferGeometry?: boolean; instanceCount?: number } }
      const { geometry } = drawable
      if (geometry?.isInstancedBufferGeometry === true && geometry.instanceCount === 0) {
        geometry.instanceCount = 1
        undo.push(() => void (geometry.instanceCount === 1 && (geometry.instanceCount = 0)))
      }
      if (drawable.isInstancedMesh === true && drawable.count === 0) {
        drawable.count = 1
        undo.push(() => void (drawable.count === 1 && (drawable.count = 0)))
      }
    })
    return () => undo.forEach((restore) => restore())
  }

  /**
   * The warm-up as steps: `compile` (the programs of what is about to be drawn, linked in parallel by `warmUpAsync`) and `yield` (the end of a
   * piece of work). `warmUp` runs them in one go; `warmUpAsync` gives each piece its own task, so the page keeps answering while the driver links.
   */
  function* warmSteps(renderer: WarmupRenderer, scene: Scene, camera: Camera, options: WarmupOptions): Generator<WarmStep, WarmupReport> {
    const started = performance.now()
    const { lights, target } = options
    quietLinkChecks(renderer)
    anchors.bind(renderer)
    const running = hostFogs.get(scene)
    if (running !== undefined) scene.fog = running.fog
    const states = options.fogStates ?? [fogStateOf(scene)]
    lights?.seal(renderer, scene, { fogStates: options.fogStates, cameras: [camera], target })
    scene.traverse((object) => {
      const light = object as { castShadow?: boolean; shadow?: { needsUpdate: boolean } }
      if (light.castShadow === true && light.shadow !== undefined) light.shadow.needsUpdate = true
    })
    const built = buildProbes(scene, options.materials)
    const surface = target ?? offScreenSurface(renderer)
    let restoreDraws = (): void => undefined
    const restoreFog = borrowFog(scene)
    try {
      addProbes(scene, built)
      restoreDraws = forceDraws(scene)
      for (const [index, state] of states.entries()) {
        setFog(scene, state)
        renderer.setRenderTarget(surface)
        yield 'compile'
        // another warm-up of this scene may have run meanwhile and left its own state, or the host's fog
        setFog(scene, state)
        drawState(renderer, scene, camera, { index, options, surface })
        // nothing that draws between two tasks lands in the stand-in
        renderer.setRenderTarget(null)
        yield 'yield'
      }
      if (options.scope !== 'scene') {
        // an effect's programs are keyed by the fog like the scene's: it is played in each state the scene was drawn in
        for (const state of states) {
          for (const effect of effects) {
            setFog(scene, state)
            playEffect(renderer, scene, camera, effect, surface)
            renderer.setRenderTarget(null)
            yield 'yield'
          }
        }
        for (const texture of textures) renderer.initTexture(texture)
      }
    } finally {
      restoreDraws()
      restoreFog()
      removeProbes(scene, built)
      renderer.setRenderTarget(null)
      if (surface !== target) surface.dispose()
    }
    // also what lets failedProgram see a broken link: three only fills `diagnostics` on the first use
    for (const programs of chunksOf(renderer.info.programs ?? [], FINISH_CHUNK)) {
      finishPrograms(programs)
      yield 'yield'
    }
    return finishWarmUp(renderer, scene, started)
  }

  function finishWarmUp(renderer: WarmupRenderer, scene: Scene, started: number): WarmupReport {
    const context = renderer.getContext()
    const uniformVectors = Number(context.getParameter(context.MAX_FRAGMENT_UNIFORM_VECTORS))
    const failure = failedProgram(renderer)
    if (failure !== undefined) {
      throw new Error(`a shader program failed to link (MAX_FRAGMENT_UNIFORM_VECTORS ${uniformVectors}, lights: ${lightSignature(scene)}): ${failure}`)
    }
    countLinks(context, linkCounters)
    // the GPU process is still working through all of the above: wait here, at load, or the first upload of play stalls on it
    if (context.RGBA !== undefined && context.UNSIGNED_BYTE !== undefined) context.readPixels?.(0, 0, 1, 1, context.RGBA, context.UNSIGNED_BYTE, new Uint8Array(4))
    return {
      programs: renderer.info.programs?.length ?? 0,
      geometries: renderer.info.memory.geometries,
      textures: renderer.info.memory.textures,
      milliseconds: performance.now() - started,
      lightSignature: lightSignature(scene),
      uniformVectors,
      anchors: anchors.size,
    }
  }

  return {
    anchors,
    register: (probe) => register(probes, probe),
    registerEffect: (effect) => register(effects, effect),
    registerTexture: (texture) => register(textures, texture),
    warmUp(renderer, scene, camera, options = {}): WarmupReport {
      const steps = warmSteps(renderer, scene, camera, options)
      for (let step = steps.next(); ; step = steps.next()) if (step.done === true) return step.value
    },
    async warmUpAsync(renderer, scene, camera, options = {}): Promise<WarmupReport> {
      // the parallel link is three r158+'s (`compileAsync` marks it); the wait is the kit's own (`linkInParallel`), which survives a material disposed meanwhile
      const parallel = typeof renderer.compileAsync === 'function'
      const steps = warmSteps(renderer, scene, camera, options)
      for (let step = steps.next(); ; step = steps.next()) {
        if (step.done === true) return step.value
        try {
          if (step.value === 'compile' && parallel) await linkInParallel(renderer, scene, camera)
          else await nextTask()
        } catch (error) {
          // ends the steps through their `finally` (fog, probes, render target), and rethrows
          steps.throw(error)
        }
      }
    },
    linkedSince(renderer) {
      return linkCounters.get(renderer.getContext())?.count ?? 0
    },
    linkedKeysSince(renderer) {
      const linked = linkCounters.get(renderer.getContext())?.programs ?? []
      const known = (renderer.info.programs ?? []) as ReadonlyArray<{ program?: WebGLProgram; cacheKey?: string }>
      return linked.map((program) => known.find((each) => each.program === program)?.cacheKey ?? '(program no longer held)')
    },
  }
}
