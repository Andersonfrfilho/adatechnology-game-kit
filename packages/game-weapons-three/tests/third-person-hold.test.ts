import { afterEach, describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { createTestRoom } from '@adatechnology/game-test-room'
import type { TestRoom } from '@adatechnology/game-test-room'
import { createPlayerAvatar, toRoomAvatar } from '@adatechnology/game-characters-three'
import { phasesOfClip } from '@adatechnology/game-characters-people'

import { createWeaponsTestModule } from '../src'
import { VIEWMODEL_NODE_NAME } from '../src/laser-raycast'
import { roomPhysics } from './support/room-physics'
import { arsenal, stubRenderer } from './support/reload-room'

// In third person a body holds the gun on itself: the frame the weapon is placed in is the pocket of its right shoulder (`ModuleHost.holdFrame`), not a place raised into the eye's view.
// The first person's rule that lifts a gun until its grips are in view raised it 17 to 20 cm over the shoulder, and the arms reached up to it with the hands turned off their grips.

const rooms: TestRoom[] = []
afterEach(() => {
  for (const room of rooms.splice(0)) room.dispose()
  document.body.replaceChildren()
})

describe('the gun on the body in third person', () => {
  it.each(['glock_17', 'ak_47', 'hk_ump9', 'remington_870'])('%s is held at the pocket of the right shoulder, not raised into the view', (id) => {
    const container = document.createElement('div')
    document.body.appendChild(container)
    const avatar = createPlayerAvatar(THREE, { phasesOfClip, cascade: false })
    const room = createTestRoom({ physics: roomPhysics(), THREE, container, locale: 'en', catalog: [], renderer: stubRenderer(), ui: false, arsenal })
    rooms.push(room)
    room.loadModule(createWeaponsTestModule({ locale: 'en', sound: false, arsenal }))
    room.setAvatar(toRoomAvatar(avatar))
    room.setCameraMode('third')
    // the room's eye (1.7 m) stands above this body's eyes, as the eye of any body shorter than it does
    room.look([0, 1.7, 5], [0, 1.6, -11])
    room.setTool(id)
    for (let frame = 0; frame < 90; frame++) room.update(1 / 60)
    avatar.root.updateMatrixWorld(true)
    const shoulder = (avatar.rig.arms[1]!.g as unknown as THREE.Object3D).getWorldPosition(new THREE.Vector3())
    // the grip is where `BODY_HOLD` puts it against the pocket: a shouldered gun's a little under the bore, which is 5 cm over the pocket; a handgun's 4 cm under it
    const grip = room.handState().targets!.R!.position
    expect(grip[1] - shoulder.y, 'the weapon hand\'s grip is not raised over the shoulder').toBeLessThan(0.02)
    expect(room.scene.getObjectByName(VIEWMODEL_NODE_NAME)!.getWorldPosition(new THREE.Vector3()).y - shoulder.y, 'nor is the gun\'s frame').toBeLessThan(0.02)
  })
})
