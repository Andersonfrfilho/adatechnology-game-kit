import { createHouseholdAssemblies } from '@adatechnology/game-interactables-household'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createMeshApi } from '../src'

const M = {}

describe('an enclosed part is drawn hidden, naming the parts whose leaving shows it', () => {
  it('hides the meshes of the part the api was told is hidden, and only those', () => {
    const { api, finish } = createMeshApi(THREE)
    api.part('outer', [0, 0, 0], 0, () => api.box(M, 'plain', 0, 0, 0, 0.1, 0.1, 0.1, 0xaa5533, 0, 0, 0))
    api.part('inner', [0, 0, 0], 0, () => api.box(M, 'plain', 0.2, 0, 0, 0.1, 0.1, 0.1, 0xaa5533, 0, 0, 0))
    api.hidden?.('inner', ['outer'])
    const { parts } = finish()
    const meshes = (id: string): THREE.Mesh[] => parts[id]!.children.filter((child): child is THREE.Mesh => (child as THREE.Mesh).isMesh)
    expect(meshes('inner').length).toBeGreaterThan(0)
    for (const mesh of meshes('inner')) {
      expect(mesh.visible).toBe(false)
      expect(mesh.userData.revealedBy).toEqual(['outer'])
    }
    for (const mesh of meshes('outer')) expect(mesh.visible).toBe(true)
  })

  it.each(['fireplace', 'bbq', 'gourmet_counter'])('%s drawn through its assembly: the enclosed bricks are the hidden meshes', (type) => {
    const assemblies = createHouseholdAssemblies()
    const mesh = createMeshApi(THREE)
    const spec = assemblies.draw('pt-BR', type, mesh.api)
    const { parts } = mesh.finish(spec)
    const enclosed = assemblies.assemble('pt-BR', type).pieces.filter((piece) => piece.revealedBy)
    expect(enclosed.length).toBeGreaterThan(0)
    for (const piece of enclosed) {
      const drawn = parts[piece.id]!.children.filter((child) => (child as THREE.Mesh).isMesh)
      expect(drawn.length, piece.id).toBeGreaterThan(0)
      for (const child of drawn) expect(child.visible, piece.id).toBe(false)
    }
    const hidden = Object.values(parts).filter((group) => group.children.some((child) => !child.visible)).length
    expect(hidden).toBe(enclosed.length)
  })
})
