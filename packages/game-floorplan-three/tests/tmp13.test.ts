import { createDestruction } from '@adatechnology/game-destruction'
import { it } from 'vitest'
import { wallPiece } from '../src'
import { THREE } from './helpers/houses'
import { fakeDocument } from './helpers/fake-document'
it('dbg', () => {
  const piece = wallPiece(THREE, { w: 10, h: 3, house: { document: fakeDocument } })
  const world = createDestruction({ seed: 1 })
  const id = world.add(piece.spec, { id: 'target' })
  const root = piece.build(THREE)
  const f = piece.follow(root, world, id)!
  world.on('*', (x: any) => { if (x.part === 'plate_0_0') console.log('EV', x.type, JSON.stringify({ area: x.area, layer: x.layer, point: x.point ?? x.worldPoint, d: x.hole?.diameter })) })
  world.shoot([0, 2.9, 5], [0, 0, -1], 500, 9, 'test')
  f.update()
  let units = 0; root.traverse((o: any) => { if (o.name === 'breach:wall_0_0') units = o.count })
  const shell = root.getObjectByName('breach-shell') as any
  console.log('RES units', units, 'shell', !!shell, shell ? shell.userData.cutAt({ x: 0, y: 2.9, z: 0.075 }) : null)
})
