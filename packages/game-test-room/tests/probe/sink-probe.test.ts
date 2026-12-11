import * as THREE from 'three'
import { it } from 'vitest'
import { makeRoom } from '../helpers'
import { householdArea, runFor } from '../support/household-room'

const KEEP = (process.env.KEEP ?? 'steel,tap_handle,mdf_9').split(',')
it('probe: the sink broken around its tap', async () => {
  const room = makeRoom({ scenery: { table: null, shelf: null } })
  room.loadModule(await householdArea())
  const piece = room.spawn(process.env.TYPE ?? 'sink_kitchen', [0, 0, -8], 0)
  runFor(room, 0.2)
  const id = piece.objectId
  const order = (room.world.state(id)?.parts ?? []).map((part) => part.id).filter((part) => !KEEP.includes(part))
  const ownerOf = (partId: string): string | undefined => room.world.ids().find((objectId) => objectId.startsWith(id) && room.world.state(objectId)?.parts.some((part) => part.id === partId))
  for (const partId of order) {
    for (let blow = 0; blow < 16; blow++) {
      const owner = ownerOf(partId)
      if (!owner || room.world.part(owner, partId)?.status === 'broken') break
      room.world.hitPart(owner, partId, { type: 'blunt', point: [piece.root.position.x, 1, piece.root.position.z], energy: 3e7, radius: 1 })
    }
    runFor(room, 0.1)
  }
  runFor(room, 4)
  const lines: string[] = []
  for (const objectId of room.world.ids()) {
    const state = room.world.state(objectId)
    if (!state) continue
    const alive = state.parts.filter((part) => part.status !== 'broken')
    if (!alive.some((part) => KEEP.includes(part.id))) continue
    lines.push(`${objectId}: alive ${alive.map((part) => `${part.id}:${part.status}`).join(' ')} pos ${state.position?.map((v: number) => v.toFixed(2)).join(',')}`)
  }
  const box = new THREE.Box3().setFromObject(piece.root)
  console.log('PROBE\n' + lines.join('\n') + `\nroot box y ${box.min.y.toFixed(2)}..${box.max.y.toFixed(2)}`)
}, 300_000)
