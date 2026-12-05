import type { ItemModelBuilder } from './builder'

const RADIUS = 3.5
const SIZE = 7

/**
 * Authored in the kit (no team model delivered); replace when the items team delivers one.
 * A sheet crumpled into a ball: a faceted icosphere whose vertices are pushed in and out by a fixed arithmetic pattern (no random, so every build is the same), then fitted to the item's box; in centimetres, scale in `data/models.json` (`crumpled_paper`).
 */
export const crumpledPaper: ItemModelBuilder = ({ T, mesh, M, G }) => {
  const geometry = new T.IcosahedronGeometry(RADIUS, 1)
  const position = geometry.getAttribute('position')
  for (let index = 0; index < position.count; index += 1) {
    const x = position.getX(index) / RADIUS
    const y = position.getY(index) / RADIUS
    const z = position.getZ(index) / RADIUS
    const pattern = x * 12.9898 + y * 78.233 + z * 37.719
    const lump = 0.84 + 0.32 * (pattern - Math.floor(pattern))
    position.setXYZ(index, x * RADIUS * lump, y * RADIUS * lump, z * RADIUS * lump)
  }
  geometry.computeBoundingBox()
  const box = geometry.boundingBox as { min: { x: number; y: number; z: number }; max: { x: number; y: number; z: number } }
  const centre = { x: (box.min.x + box.max.x) / 2, y: (box.min.y + box.max.y) / 2, z: (box.min.z + box.max.z) / 2 }
  const fit = { x: SIZE / (box.max.x - box.min.x), y: SIZE / (box.max.y - box.min.y), z: SIZE / (box.max.z - box.min.z) }
  for (let index = 0; index < position.count; index += 1) {
    position.setXYZ(index, (position.getX(index) - centre.x) * fit.x, (position.getY(index) - centre.y) * fit.y, (position.getZ(index) - centre.z) * fit.z)
  }
  geometry.computeVertexNormals()
  geometry.computeBoundingBox()
  geometry.computeBoundingSphere()
  return G(mesh(geometry, M(0xe9e6df, 'paper', { roughness: 0.95, flatShading: true })))
}
