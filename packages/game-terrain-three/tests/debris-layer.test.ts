import * as THREE from 'three'
import type { Terrain, TerrainDebris } from '@adatechnology/game-terrain'
import { describe, expect, it } from 'vitest'
import { TERRAIN_PIECE_SHAPE, createDebrisLayer } from '../src/layers'

describe('the debris layer writes the instances as three.js composes them', () => {
  it('every matrix and colour is the one of Euler → Quaternion → Matrix4.compose and Color.setRGB', () => {
    const kinds = Object.keys(TERRAIN_PIECE_SHAPE) as TerrainDebris['kind'][]
    const pieces: TerrainDebris[] = Array.from({ length: 60 }, (_, id) => ({
      id, material: 'dirt', kind: kinds[id % kinds.length]!, radius: 0.05 + (id % 7) * 0.03, position: [id * 0.37 - 9, (id % 5) * 0.2, 4 - id * 0.21], velocity: [0, 0, 0], spin: [1 + (id % 3), -2, 0.5 * id], atRest: false, bounces: 0, born: id,
    }))
    const terrain = { budget: { maxDebris: 100 }, debris: () => pieces, debrisVersion: 1, material: () => ({ color: [0.45, 0.3, 0.2] }) } as unknown as Terrain
    const layer = createDebrisLayer(THREE, terrain)
    layer.sync()
    const matrix = new THREE.Matrix4()
    const colour = new THREE.Color()
    pieces.forEach((piece, at) => {
      const [x, y, z] = piece.position
      const travelled = x * 1.7 + z * 1.3 + y
      const euler = new THREE.Euler(piece.spin[0] * travelled * 0.2 + piece.id, piece.spin[1] * travelled * 0.2, piece.spin[2] * travelled * 0.2)
      const shape = TERRAIN_PIECE_SHAPE[piece.kind]
      matrix.compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(euler), new THREE.Vector3(shape[0] * piece.radius, shape[1] * piece.radius, shape[2] * piece.radius))
      const tone = 0.85 + ((piece.id * 37) % 30) / 100
      colour.setRGB(0.45 * tone, 0.3 * tone, 0.2 * tone)
      const got = new THREE.Matrix4()
      layer.mesh.getMatrixAt(at, got)
      expect(Array.from(got.elements)).toEqual(Array.from(new THREE.Matrix4().fromArray(Array.from(matrix.elements).map(Math.fround)).elements))
      const gotColour = new THREE.Color()
      layer.mesh.getColorAt(at, gotColour)
      expect([gotColour.r, gotColour.g, gotColour.b]).toEqual([colour.r, colour.g, colour.b].map(Math.fround))
    })
    expect(layer.mesh.count).toBe(60)
    layer.dispose()
  })
})
