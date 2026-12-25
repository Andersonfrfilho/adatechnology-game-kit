import * as THREE from 'three'
import { expect, it } from 'vitest'

import { createFirearmInHand } from '../src'

/** The round a pistol will throw and the magazine it will let fall wait hidden inside its model: the fingers must not go round what is not drawn (a thumb once stood up behind a slide for it). */
it('a pistol with its carry is, to the fingers, the same pistol without it', () => {
  const frame = { position: new THREE.Vector3(), quaternion: new THREE.Quaternion() }
  const carry = { pouch: { socket: 'pouchWaistL', homes: [frame], clear: 0.1, magazines: [] } }
  const alone = createFirearmInHand({ THREE, weapon: 'beretta_92fs' })
  const carried = createFirearmInHand({ THREE, weapon: 'beretta_92fs', carry })
  expect(alone.solids!.length).toBeGreaterThan(20)
  expect(carried.solids!.length).toBe(alone.solids!.length)
})
