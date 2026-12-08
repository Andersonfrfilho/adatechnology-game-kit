import { describe, expect, it } from 'vitest'
import type { WebGLProgramParametersWithUniforms, WebGLRenderer } from 'three'

import { hasMasonryJoints, withMasonryJoints } from '../src'
import { THREE } from './helpers'

const JOINTS = { color: 0x9c968a, half: 0.003 }

/** The shader three hands `onBeforeCompile` for `material`, run through it. */
function compiled(material: InstanceType<typeof THREE.MeshLambertMaterial> | InstanceType<typeof THREE.MeshStandardMaterial>, kind: 'lambert' | 'physical'): WebGLProgramParametersWithUniforms {
  const shader = { uniforms: {}, vertexShader: THREE.ShaderLib[kind].vertexShader, fragmentShader: THREE.ShaderLib[kind].fragmentShader } as unknown as WebGLProgramParametersWithUniforms
  material.onBeforeCompile(shader, {} as WebGLRenderer)
  return shader
}

describe('masonry joints: the brick material draws the mortar on the edges of its faces', () => {
  it.each([
    ['lambert', () => new THREE.MeshLambertMaterial({ vertexColors: true })],
    ['physical', () => new THREE.MeshStandardMaterial({ vertexColors: true })],
  ] as const)('%s: the shader takes the face uv and mixes the mortar in after the brick colour', (kind, make) => {
    const shader = compiled(withMasonryJoints(THREE, make(), JOINTS), kind)
    expect(shader.vertexShader).toContain('vMasonryUv = uv;')
    expect(shader.fragmentShader).toContain('diffuseColor.rgb = mix( diffuseColor.rgb, masonryJointColor, masonryJoint );')
    expect(shader.fragmentShader.indexOf('#include <color_fragment>')).toBeLessThan(shader.fragmentShader.indexOf('masonryJoint )'))
    expect(shader.uniforms.masonryJointHalf?.value).toBe(0.003)
  })

  it('a clone keeps the joints and every patch chained before them, and its own clones do too', () => {
    const material = new THREE.MeshLambertMaterial({ vertexColors: true })
    const seen: string[] = []
    material.onBeforeCompile = () => void seen.push('host')
    withMasonryJoints(THREE, material, JOINTS)
    const copy = material.clone().clone()
    expect(hasMasonryJoints(copy)).toBe(true)
    expect(copy.customProgramCacheKey()).toBe(material.customProgramCacheKey())
    const shader = compiled(copy, 'lambert')
    expect(seen).toEqual(['host'])
    expect(shader.fragmentShader).toContain('masonryJointColor')
  })

  it('a material without the patch is told apart', () => {
    expect(hasMasonryJoints(new THREE.MeshLambertMaterial())).toBe(false)
  })
})
