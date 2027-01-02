import { describe, expect, it } from 'vitest'

import { createProgramWarmup } from '../src'
import type { WarmupContext, WarmupRenderer } from '../src'
import { THREE } from './helpers'

function fakeRenderer(onDraw: (scene: THREE.Scene, camera: THREE.Camera) => void = () => undefined) {
  const context: WarmupContext = { MAX_FRAGMENT_UNIFORM_VECTORS: 1, getParameter: () => 1024, linkProgram: () => undefined }
  return {
    toneMapping: THREE.NoToneMapping,
    outputColorSpace: THREE.SRGBColorSpace,
    shadowMap: { type: THREE.PCFShadowMap },
    compile: (): void => undefined,
    render: onDraw,
    setRenderTarget: () => undefined,
    initTexture: () => undefined,
    getContext: () => context,
    info: { programs: [], memory: { geometries: 0, textures: 0 } },
  } as unknown as WarmupRenderer
}

function hostScene() {
  const scene = new THREE.Scene()
  const host = new THREE.Fog(0x223344, 25, 300)
  scene.fog = host
  return { scene, host }
}

describe('ProgramWarmup and the fog of the scene', () => {
  it('gives the host fog back when two warm-ups overlap', async () => {
    const { scene, host } = hostScene()
    const warmup = createProgramWarmup(THREE)
    const renderer = fakeRenderer()
    const camera = new THREE.PerspectiveCamera()
    const first = warmup.warmUpAsync(renderer, scene, camera, { fogStates: ['exp2'] })
    // starts while the first one holds its temporary fog, and ends after it
    const second = warmup.warmUpAsync(renderer, scene, camera, { fogStates: ['exp2'] })
    await Promise.all([first, second])
    expect(scene.fog).toBe(host)
    expect([host.near, host.far]).toEqual([25, 300])
  })

  it('draws each warm-up in its own fog state while another one runs', async () => {
    const { scene, host } = hostScene()
    const warmup = createProgramWarmup(THREE)
    const exp2Camera = new THREE.PerspectiveCamera()
    const linearCamera = new THREE.PerspectiveCamera()
    const drawn: boolean[] = []
    const renderer = fakeRenderer((at, camera) => {
      if (camera === exp2Camera) drawn.push((at.fog as { isFogExp2?: boolean }).isFogExp2 === true)
    })
    const first = warmup.warmUpAsync(renderer, scene, exp2Camera, { fogStates: ['exp2'] })
    const second = warmup.warmUpAsync(renderer, scene, linearCamera, { fogStates: ['linear'] })
    await Promise.all([first, second])
    expect(drawn).toEqual([true])
    expect(scene.fog).toBe(host)
  })

  it('gives the host fog back when the parallel link fails', async () => {
    const { scene, host } = hostScene()
    const warmup = createProgramWarmup(THREE)
    const broken = Object.assign(fakeRenderer(), {
      compileAsync: () => Promise.resolve(),
      compile: () => {
        throw new Error('context lost')
      },
    })
    await expect(warmup.warmUpAsync(broken, scene, new THREE.PerspectiveCamera(), { fogStates: ['exp2'] })).rejects.toThrow('context lost')
    expect(scene.fog).toBe(host)
  })
})
