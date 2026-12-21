import { describe, expect, it, vi } from 'vitest'
import { WARM_UP_PROBES_KEY } from '@adatechnology/game-contracts'

import { type WarmupContext, type WarmupRenderer, createLightBudget, createMaterialPool, createProgramWarmup } from '../src'
import { THREE } from './helpers'

function fakeRenderer() {
  const context: WarmupContext = { MAX_FRAGMENT_UNIFORM_VECTORS: 1, getParameter: () => 1024, linkProgram: vi.fn() }
  const programs: object[] = []
  const renderer = {
    toneMapping: THREE.NoToneMapping,
    outputColorSpace: THREE.SRGBColorSpace,
    shadowMap: { type: THREE.PCFShadowMap },
    compile: vi.fn(),
    render: vi.fn(),
    setRenderTarget: vi.fn(),
    initTexture: vi.fn(),
    getContext: () => context,
    info: { programs, memory: { geometries: 3, textures: 2 } },
  }
  return { renderer: renderer as unknown as WarmupRenderer & typeof renderer, context, programs }
}

function fakeProbe(id: string) {
  const material = new THREE.MeshBasicMaterial()
  const disposeMaterial = vi.spyOn(material, 'dispose')
  const geometryDispose = vi.fn()
  const build = vi.fn(() => {
    const group = new THREE.Group()
    group.add(new THREE.Mesh(new THREE.BoxGeometry(), material))
    return { group, materials: [material], dispose: geometryDispose }
  })
  return { probe: { id, build }, build, disposeMaterial, geometryDispose, material }
}

describe('ProgramWarmup.warmUp', () => {
  it('draws an empty instanced batch once, then gives it back empty', () => {
    const scene = new THREE.Scene()
    const batch = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial(), 4)
    batch.count = 0
    scene.add(batch)
    const { renderer } = fakeRenderer()
    const seen: number[] = []
    renderer.render.mockImplementation(() => seen.push(batch.count))
    createProgramWarmup(THREE).warmUp(renderer, scene, new THREE.PerspectiveCamera())
    expect(seen[0]).toBe(1)
    expect(batch.count).toBe(0)
  })

  it('never draws on the screen: every draw goes to a surface that links the programs of the canvas', () => {
    const scene = new THREE.Scene()
    scene.add(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial()))
    const { renderer } = fakeRenderer()
    let bound: THREE.WebGLRenderTarget | null = null
    const drawnOn: (THREE.WebGLRenderTarget | null)[] = []
    renderer.setRenderTarget.mockImplementation((next: THREE.WebGLRenderTarget | null) => void (bound = next))
    renderer.render.mockImplementation(() => drawnOn.push(bound))
    const warmup = createProgramWarmup(THREE)
    warmup.registerEffect({ id: 'spark', play: () => undefined, step: () => undefined, stop: () => undefined })
    warmup.warmUp(renderer, scene, new THREE.PerspectiveCamera(), { fogStates: ['none', 'linear'] })
    expect(drawnOn.length).toBeGreaterThan(2)
    for (const surface of drawnOn) {
      expect(surface).not.toBeNull()
      // what three r160 reads to pick the canvas's program (tone mapping on, the canvas's colour space) on a render target
      expect((surface as THREE.WebGLRenderTarget & { isXRRenderTarget?: boolean }).isXRRenderTarget).toBe(true)
      expect(surface!.texture.colorSpace).toBe(renderer.outputColorSpace)
    }
    expect(bound).toBeNull()
  })

  it('waits for the GPU at the end, so that the first upload of play does not', () => {
    const { renderer, context } = fakeRenderer()
    const readPixels = vi.fn()
    Object.assign(context, { RGBA: 1, UNSIGNED_BYTE: 2, readPixels })
    createProgramWarmup(THREE).warmUp(renderer, new THREE.Scene(), new THREE.PerspectiveCamera())
    expect(readPixels).toHaveBeenCalledTimes(1)
  })

  it('draws each probe once per fog state, on the target, seals the budget, warms shadows and never disposes probe materials', () => {
    const scene = new THREE.Scene()
    scene.fog = new THREE.Fog(0x888888, 1, 100)
    const budget = createLightBudget(THREE, scene, { point: 2, pointShadows: 1, spot: 0 })
    const camera = new THREE.PerspectiveCamera()
    const { renderer } = fakeRenderer()
    const warmup = createProgramWarmup(THREE)
    const first = fakeProbe('a')
    const second = fakeProbe('b')
    warmup.register(first.probe)
    warmup.register(second.probe)
    const target = new THREE.WebGLRenderTarget(4, 4)
    const shadowLight = budget.group.children.find((child) => (child as InstanceType<typeof THREE.PointLight>).castShadow) as InstanceType<typeof THREE.PointLight>
    expect(shadowLight.shadow.needsUpdate).toBe(false)
    let sawShadowReady = false
    renderer.render.mockImplementation(() => {
      sawShadowReady = shadowLight.shadow.needsUpdate
    })

    const report = warmup.warmUp(renderer, scene, camera, { lights: budget, fogStates: ['linear', 'exp2'], target })

    expect(first.build).toHaveBeenCalledTimes(1)
    expect(renderer.compile).toHaveBeenCalledTimes(2)
    expect(renderer.render).toHaveBeenCalledTimes(2)
    expect(renderer.setRenderTarget).toHaveBeenCalledWith(target)
    expect(sawShadowReady).toBe(true)
    expect(scene.fog).toBeInstanceOf(THREE.Fog)
    expect(scene.children).toHaveLength(1)
    expect(first.disposeMaterial).not.toHaveBeenCalled()
    expect(second.disposeMaterial).not.toHaveBeenCalled()
    expect(first.geometryDispose).toHaveBeenCalledTimes(1)
    expect(warmup.anchors.size).toBe(2)
    expect(report.anchors).toBe(2)
    expect(report.uniformVectors).toBe(1024)
    expect(report.geometries).toBe(3)
    expect(budget.check(renderer, scene).ok).toBe(true)
    scene.fog = new THREE.FogExp2(0x888888, 0.01)
    expect(budget.check(renderer, scene).ok).toBe(true)
    scene.fog = null
    expect(budget.check(renderer, scene).ok).toBe(false)
  })

  it('draws the probes an object of the scene carries (userData.warmUpProbes) with the scene, then takes them out, disposes them and keeps their materials', () => {
    const scene = new THREE.Scene()
    const house = new THREE.Group()
    const shellMaterial = new THREE.MeshLambertMaterial()
    const disposeMaterial = vi.spyOn(shellMaterial, 'dispose')
    const shell = new THREE.Mesh(new THREE.BoxGeometry(), shellMaterial)
    const dispose = vi.fn()
    // what a house of a module's area makes only at the first shot on its walls: no host registered it
    house.userData[WARM_UP_PROBES_KEY] = vi.fn(() => ({ group: shell, dispose }))
    const bare = new THREE.Group()
    bare.userData[WARM_UP_PROBES_KEY] = () => null
    scene.add(house, bare)
    const { renderer } = fakeRenderer()
    const drawn: boolean[] = []
    renderer.render.mockImplementation(() => drawn.push(shell.parent === scene))
    const warmup = createProgramWarmup(THREE)

    warmup.warmUp(renderer, scene, new THREE.PerspectiveCamera(), { fogStates: ['none', 'linear'] })

    expect(house.userData[WARM_UP_PROBES_KEY]).toHaveBeenCalledTimes(1)
    expect(drawn).toEqual([true, true])
    expect(shell.parent).toBeNull()
    expect(scene.children).toEqual([house, bare])
    expect(dispose).toHaveBeenCalledTimes(1)
    expect(disposeMaterial).not.toHaveBeenCalled()
    expect(warmup.anchors.size).toBe(1)
  })

  it('builds the probes of one key once: two equal objects of the scene (the same house twice) are one set of probes, not two', () => {
    const scene = new THREE.Scene()
    const sources = [0, 1, 2].map((n) => {
      const source = vi.fn(() => ({ group: new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshLambertMaterial()), dispose: vi.fn() }))
      const holder = new THREE.Group()
      holder.userData[WARM_UP_PROBES_KEY] = Object.assign(source, { key: () => (n === 2 ? 'breach:other' : 'breach:wall') })
      scene.add(holder)
      return source
    })
    const { renderer } = fakeRenderer()

    createProgramWarmup(THREE).warmUp(renderer, scene, new THREE.PerspectiveCamera())

    expect(sources.map((source) => source.mock.calls.length)).toEqual([1, 0, 1])
  })

  it('disposes the carried materials its anchors refuse (their program is kept by another), and never the one a registered probe made', () => {
    const scene = new THREE.Scene()
    const kept = new THREE.MeshLambertMaterial()
    const refused = new THREE.MeshLambertMaterial()
    const holder = new THREE.Group()
    holder.userData[WARM_UP_PROBES_KEY] = () => ({ group: new THREE.Group().add(new THREE.Mesh(new THREE.BoxGeometry(), kept), new THREE.Mesh(new THREE.BoxGeometry(), refused)), dispose: vi.fn() })
    scene.add(holder)
    const registered = fakeProbe('registered')
    const { renderer } = fakeRenderer()
    // every material was drawn with the one program 'p'
    Object.assign(renderer, { properties: { get: () => ({ programs: new Map([['p', {}]]) }) } })
    const keptDispose = vi.spyOn(kept, 'dispose')
    const refusedDispose = vi.spyOn(refused, 'dispose')
    const warmup = createProgramWarmup(THREE)
    warmup.register(registered.probe)

    warmup.warmUp(renderer, scene, new THREE.PerspectiveCamera())

    expect(warmup.anchors.size).toBe(1)
    // the registered probe's material holds the program; the two carried ones are refused and disposed, the registered one is left alone
    expect(keptDispose).toHaveBeenCalledTimes(1)
    expect(refusedDispose).toHaveBeenCalledTimes(1)
    expect(registered.disposeMaterial).not.toHaveBeenCalled()
  })

  it('plays each effect for its frames, renders after every step and stops it, then inits textures', () => {
    const scene = new THREE.Scene()
    const { renderer } = fakeRenderer()
    const warmup = createProgramWarmup(THREE)
    const calls: string[] = []
    warmup.registerEffect({ id: 'm67', play: () => calls.push('play'), step: () => calls.push('step'), stop: () => calls.push('stop') })
    const texture = new THREE.Texture()
    warmup.registerTexture(texture)
    renderer.render.mockImplementation(() => calls.push('render'))
    warmup.warmUp(renderer, scene, new THREE.PerspectiveCamera())
    expect(calls).toEqual(['render', 'play', 'step', 'render', 'step', 'render', 'step', 'render', 'stop'])
    expect(renderer.initTexture).toHaveBeenCalledWith(texture)
  })

  it('draws an effect with a root alone: the rest of the scene is hidden for its frames (lights and what holds them stay), then shown again', () => {
    const scene = new THREE.Scene()
    const room = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial())
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial())
    lamp.add(new THREE.PointLight())
    const off = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial())
    off.visible = false
    const effects = new THREE.Group()
    const puff = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial())
    effects.add(puff)
    scene.add(room, lamp, off, effects)
    const { renderer } = fakeRenderer()
    const warmup = createProgramWarmup(THREE)
    warmup.registerEffect({ id: 'm67', frames: 1, root: () => effects, play: vi.fn(), step: vi.fn(), stop: vi.fn() })
    const seen: string[] = []
    renderer.render.mockImplementation(() => seen.push([room, lamp, off, puff].map((object) => (object.visible ? '1' : '0')).join('')))
    warmup.warmUp(renderer, scene, new THREE.PerspectiveCamera())
    // the scene in its fog state, then the blast's frame: the room hidden, the lamp (a light under it) and the effect drawn
    expect(seen).toEqual(['1101', '0101'])
    expect([room.visible, lamp.visible, off.visible, puff.visible]).toEqual([true, true, false, true])
  })

  it('draws what an effect makes with culling off, so a mesh the camera is not looking at still links its program, and puts culling back after', () => {
    const scene = new THREE.Scene()
    const effects = new THREE.Group()
    scene.add(effects)
    const early = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial())
    const offCulling = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial())
    offCulling.frustumCulled = false
    effects.add(early, offCulling)
    // a shock's pair of meshes is made in the first step of the effect, not before it plays
    const made = new THREE.Mesh(new THREE.SphereGeometry(), new THREE.MeshBasicMaterial())
    const { renderer } = fakeRenderer()
    const warmup = createProgramWarmup(THREE)
    warmup.registerEffect({ id: 'm67', frames: 2, root: () => effects, play: vi.fn(), step: () => effects.add(made), stop: vi.fn() })
    const culledAtDraw: boolean[][] = []
    renderer.render.mockImplementation(() => culledAtDraw.push([early, offCulling, made].map((object) => object.frustumCulled)))
    warmup.warmUp(renderer, scene, new THREE.PerspectiveCamera())
    // the scene's own draw first (culling as it is), then the two frames of the effect: the mesh made by the step is not culled in either
    expect(culledAtDraw.slice(1)).toEqual([
      [false, false, false],
      [false, false, false],
    ])
    expect([early.frustumCulled, offCulling.frustumCulled, made.frustumCulled]).toEqual([true, false, true])
  })

  it('puts frustum culling back even when the effect\'s stop throws', () => {
    const scene = new THREE.Scene()
    const effects = new THREE.Group()
    const puff = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial())
    effects.add(puff)
    scene.add(effects)
    const { renderer } = fakeRenderer()
    const warmup = createProgramWarmup(THREE)
    warmup.registerEffect({ id: 'm67', frames: 1, root: () => effects, play: vi.fn(), step: vi.fn(), stop: () => { throw new Error('stop failed') } })
    expect(() => warmup.warmUp(renderer, scene, new THREE.PerspectiveCamera())).toThrow('stop failed')
    expect(puff.frustumCulled).toBe(true)
  })

  it('plays each effect in every fog state the scene is warmed in, then puts the scene fog back', () => {
    const scene = new THREE.Scene()
    const { renderer } = fakeRenderer()
    const warmup = createProgramWarmup(THREE)
    const fogs: string[] = []
    const fogOf = (): string => (scene.fog === null ? 'none' : (scene.fog as { isFogExp2?: boolean }).isFogExp2 === true ? 'exp2' : 'linear')
    warmup.registerEffect({ id: 'm67', frames: 1, play: () => fogs.push(fogOf()), step: vi.fn(), stop: vi.fn() })
    warmup.warmUp(renderer, scene, new THREE.PerspectiveCamera(), { fogStates: ['none', 'linear', 'exp2'] })
    expect(fogs).toEqual(['none', 'linear', 'exp2'])
    expect(scene.fog).toBeNull()
  })

  it('names the programs linked after warmUp by their three.js cache key', () => {
    const { renderer, context, programs } = fakeRenderer()
    const warmup = createProgramWarmup(THREE)
    warmup.warmUp(renderer, new THREE.Scene(), new THREE.PerspectiveCamera())
    expect(warmup.linkedKeysSince(renderer)).toEqual([])
    const shock = {} as WebGLProgram
    const gone = {} as WebGLProgram
    programs.push({ program: shock, cacheKey: 'shock-shell,fog:none' })
    context.linkProgram(shock)
    context.linkProgram(gone)
    expect(warmup.linkedKeysSince(renderer)).toEqual(['shock-shell,fog:none', '(program no longer held)'])
  })

  it('keeps at most 64 linked programs to name, but counts them all', () => {
    const { renderer, context } = fakeRenderer()
    const warmup = createProgramWarmup(THREE)
    warmup.warmUp(renderer, new THREE.Scene(), new THREE.PerspectiveCamera())
    for (let index = 0; index < 100; index++) context.linkProgram({} as WebGLProgram)
    expect(warmup.linkedSince(renderer)).toBe(100)
    expect(warmup.linkedKeysSince(renderer)).toHaveLength(64)
  })

  it('refuses an instanced shadow caster with a depth material but no distance material', () => {
    const scene = new THREE.Scene()
    const { renderer } = fakeRenderer()
    const warmup = createProgramWarmup(THREE)
    warmup.register({
      id: 'horde',
      build: () => {
        const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial(), 2)
        mesh.castShadow = true
        mesh.customDepthMaterial = new THREE.MeshDepthMaterial()
        const group = new THREE.Group()
        group.add(mesh)
        return { group, materials: [], dispose: () => undefined }
      },
    })
    expect(() => warmup.warmUp(renderer, scene, new THREE.PerspectiveCamera())).toThrow(/customDistanceMaterial/)
  })

  it('turns a program that failed to link into an error that names the uniform budget', () => {
    const { renderer, programs } = fakeRenderer()
    programs.push({ diagnostics: { runnable: false, programLog: 'too many uniforms' } })
    expect(() => createProgramWarmup(THREE).warmUp(renderer, new THREE.Scene(), new THREE.PerspectiveCamera())).toThrow(/MAX_FRAGMENT_UNIFORM_VECTORS 1024.*too many uniforms/)
  })

  it('finishes every linked program at load (its first use reads the link), so no draw in play waits for the driver', () => {
    const { renderer, programs } = fakeRenderer()
    const used: string[] = []
    // three's WebGLProgram: getUniforms and getAttributes run the first-use check, which reads the link status and the logs
    const program = (id: string) => ({ getUniforms: () => used.push(`${id}.uniforms`), getAttributes: () => used.push(`${id}.attributes`) })
    programs.push(program('lit'), program('shadow'))
    createProgramWarmup(THREE).warmUp(renderer, new THREE.Scene(), new THREE.PerspectiveCamera())
    expect(used).toEqual(['lit.uniforms', 'lit.attributes', 'shadow.uniforms', 'shadow.attributes'])
  })

  it('sees a broken link only diagnosed on first use', () => {
    const { renderer, programs } = fakeRenderer()
    const broken: { diagnostics?: { runnable: boolean; programLog: string }; getUniforms(): void } = {
      getUniforms() {
        this.diagnostics = { runnable: false, programLog: 'link failed' }
      },
    }
    programs.push(broken)
    expect(() => createProgramWarmup(THREE).warmUp(renderer, new THREE.Scene(), new THREE.PerspectiveCamera())).toThrow(/link failed/)
  })

  it('unregisters a probe', () => {
    const { renderer } = fakeRenderer()
    const warmup = createProgramWarmup(THREE)
    const { probe, build } = fakeProbe('a')
    warmup.register(probe)()
    warmup.warmUp(renderer, new THREE.Scene(), new THREE.PerspectiveCamera())
    expect(build).not.toHaveBeenCalled()
  })
})

describe('ProgramWarmup.linkedSince', () => {
  it('counts linkProgram calls after warmUp, even when info.programs does not change', () => {
    const { renderer, context, programs } = fakeRenderer()
    const warmup = createProgramWarmup(THREE)
    const original = context.linkProgram
    warmup.warmUp(renderer, new THREE.Scene(), new THREE.PerspectiveCamera())
    expect(warmup.linkedSince(renderer)).toBe(0)
    const program = {} as WebGLProgram
    context.linkProgram(program)
    context.linkProgram(program)
    context.linkProgram(program)
    expect(warmup.linkedSince(renderer)).toBe(3)
    expect(programs).toHaveLength(0)
    expect(original).toHaveBeenCalledTimes(3)
    warmup.warmUp(renderer, new THREE.Scene(), new THREE.PerspectiveCamera())
    expect(warmup.linkedSince(renderer)).toBe(0)
  })
})

describe('ProgramWarmup.warmUp when something throws', () => {
  it('puts the fog back, takes the probes out of the scene, disposes them and stops the effect', () => {
    const scene = new THREE.Scene()
    const fog = new THREE.Fog(0x888888, 1, 100)
    scene.fog = fog
    const { renderer } = fakeRenderer()
    const warmup = createProgramWarmup(THREE)
    const probe = fakeProbe('a')
    warmup.register(probe.probe)
    const stop = vi.fn()
    warmup.registerEffect({ id: 'boom', frames: 1, play: vi.fn(), step: () => { throw new Error('effect broke') }, stop } as never)
    expect(() => warmup.warmUp(renderer, scene, new THREE.PerspectiveCamera(), { fogStates: ['exp2'] })).toThrow('effect broke')
    expect(scene.fog).toBe(fog)
    expect(scene.children.some((child) => child.children.some((mesh) => (mesh as InstanceType<typeof THREE.Mesh>).material === probe.material))).toBe(false)
    expect(probe.geometryDispose).toHaveBeenCalledTimes(1)
    expect(stop).toHaveBeenCalledTimes(1)
  })

  it('cleans up when a draw throws too', () => {
    const scene = new THREE.Scene()
    const { renderer } = fakeRenderer()
    renderer.render.mockImplementation(() => {
      throw new Error('gl lost')
    })
    const warmup = createProgramWarmup(THREE)
    const probe = fakeProbe('a')
    warmup.register(probe.probe)
    expect(() => warmup.warmUp(renderer, scene, new THREE.PerspectiveCamera(), { fogStates: ['linear'] })).toThrow('gl lost')
    expect(scene.fog).toBeNull()
    expect(scene.children).toHaveLength(0)
    expect(probe.geometryDispose).toHaveBeenCalledTimes(1)
  })
})

describe('ProgramWarmup.warmUp with materials', () => {
  it('draws every material it is given once, as the kind of object its program is for, and takes them out again without disposing them', () => {
    const scene = new THREE.Scene()
    const { renderer } = fakeRenderer()
    const seen: Array<Array<{ type: string; material: unknown }>> = []
    renderer.render.mockImplementation((drawn: InstanceType<typeof THREE.Scene>) => {
      const drawables: Array<{ type: string; material: unknown }> = []
      drawn.traverse((object) => {
        const material = (object as InstanceType<typeof THREE.Mesh>).material
        if (material) drawables.push({ type: object.type, material })
      })
      seen.push(drawables)
    })
    const mesh = new THREE.MeshBasicMaterial()
    const sprite = new THREE.SpriteMaterial()
    const points = new THREE.PointsMaterial()
    const line = new THREE.LineBasicMaterial()
    const dispose = vi.spyOn(mesh, 'dispose')
    createProgramWarmup(THREE).warmUp(renderer, scene, new THREE.PerspectiveCamera(), { fogStates: ['none'], materials: [mesh, sprite, points, line] })
    expect(seen).toHaveLength(1)
    expect(seen[0]).toEqual([
      { type: 'Mesh', material: mesh },
      { type: 'Sprite', material: sprite },
      { type: 'Points', material: points },
      { type: 'LineSegments', material: line },
    ])
    expect(scene.children).toHaveLength(0)
    expect(dispose).not.toHaveBeenCalled()
  })

  it('a pool lists the materials it was told to register, and only those', () => {
    const pool = createMaterialPool()
    const kept = pool.register('kept', () => new THREE.MeshBasicMaterial())
    pool.acquire('shared', () => new THREE.MeshBasicMaterial())
    expect(pool.registeredMaterials?.()).toEqual([kept])
  })
})

describe('ProgramWarmup link checks', () => {
  it('turns off three\'s per-program log reads and names a program whose link status is false', () => {
    const { renderer, context, programs } = fakeRenderer()
    const debug = { checkShaderErrors: true }
    const handle = {} as WebGLProgram
    Object.assign(renderer, { debug })
    Object.assign(context, { LINK_STATUS: 35714, getProgramParameter: (program: WebGLProgram) => program !== handle, getProgramInfoLog: () => 'too many varyings' })
    programs.push({ program: {} as WebGLProgram }, { program: handle })
    expect(() => createProgramWarmup(THREE).warmUp(renderer, new THREE.Scene(), new THREE.PerspectiveCamera())).toThrow(/too many varyings/)
    expect(debug.checkShaderErrors).toBe(false)
  })
})

describe('ProgramWarmup.warmUpAsync', () => {
  it('links each fog state in parallel just before drawing it, and draws what warmUp draws, giving the page a task between the steps', async () => {
    const scene = new THREE.Scene()
    const fog = new THREE.Fog(0x888888, 1, 100)
    scene.fog = fog
    const { renderer } = fakeRenderer()
    const order: string[] = []
    const fogName = (): string => (scene.fog === null ? 'none' : (scene.fog as { isFogExp2?: boolean }).isFogExp2 === true ? 'exp2' : 'linear')
    // the parallel link waits on each program three reports for what `compile` handed back; `compileAsync` only marks a three that has it
    const linked = new THREE.MeshBasicMaterial()
    let ready = false
    Object.assign(renderer, { compileAsync: vi.fn(), properties: { get: () => ({ currentProgram: { isReady: () => ready } }) } })
    renderer.compile.mockImplementation(() => {
      order.push(`compile:${fogName()}`)
      ready = false
      setTimeout(() => (ready = true), 15)
      return new Set([linked])
    })
    renderer.render.mockImplementation(() => void order.push(`draw:${fogName()}`))
    const { probe } = fakeProbe('decals')
    const warmup = createProgramWarmup(THREE)
    warmup.register(probe)
    const childrenBefore = scene.children.length
    const report = await warmup.warmUpAsync(renderer, scene, new THREE.PerspectiveCamera(), { fogStates: ['none', 'linear', 'exp2'] })
    // drawState compiles again before it draws (a no-op for programs already linked)
    expect(order.filter((entry, index) => entry.startsWith('draw') || !order[index - 1]?.startsWith('compile'))).toEqual(['compile:none', 'draw:none', 'compile:linear', 'draw:linear', 'compile:exp2', 'draw:exp2'])
    expect(renderer.compileAsync).not.toHaveBeenCalled()
    expect(report.programs).toBe(0)
    expect(scene.fog).toBe(fog)
    expect(scene.children.length).toBe(childrenBefore)
  })

  it('drops a material disposed while its program links instead of reading the program it no longer has (three r160 compileAsync threw from its timer)', async () => {
    const scene = new THREE.Scene()
    const { renderer } = fakeRenderer()
    const kept = new THREE.MeshBasicMaterial()
    const disposed = new THREE.MeshBasicMaterial()
    const programs = new Map<object, { isReady(): boolean } | undefined>([
      [kept, { isReady: () => true }],
      [disposed, { isReady: () => false }],
    ])
    Object.assign(renderer, { compileAsync: vi.fn(), properties: { get: (material: object) => ({ currentProgram: programs.get(material) }) } })
    renderer.compile.mockImplementation(() => {
      // the room is cleared while the program links: three forgets the program of the disposed material
      setTimeout(() => programs.set(disposed, undefined), 5)
      return new Set([kept, disposed])
    })
    await expect(createProgramWarmup(THREE).warmUpAsync(renderer, scene, new THREE.PerspectiveCamera(), { fogStates: ['none'] })).resolves.toBeDefined()
  })

  it('draws the same as warmUp on a renderer without compileAsync', async () => {
    const synchronous = fakeRenderer()
    const asynchronous = fakeRenderer()
    createProgramWarmup(THREE).warmUp(synchronous.renderer, new THREE.Scene(), new THREE.PerspectiveCamera(), { fogStates: ['none', 'exp2'] })
    await createProgramWarmup(THREE).warmUpAsync(asynchronous.renderer, new THREE.Scene(), new THREE.PerspectiveCamera(), { fogStates: ['none', 'exp2'] })
    expect(asynchronous.renderer.render).toHaveBeenCalledTimes(synchronous.renderer.render.mock.calls.length)
  })
})
