import { it } from 'vitest'
import * as THREE from 'three'
import { createTestRoom } from '@adatechnology/game-test-room'
import type { RoomAvatar } from '@adatechnology/game-test-room'
import { createArsenal } from '@adatechnology/game-weapons'
import { createWeaponsTestModule } from '../src'
import { roomPhysics } from './support/room-physics'

function stubRenderer(): THREE.WebGLRenderer {
  const dom = document.createElement('canvas')
  return { domElement: dom, shadowMap: { enabled: false, type: 0 }, setSize: () => undefined, setPixelRatio: () => undefined, render: () => undefined, dispose: () => undefined } as unknown as THREE.WebGLRenderer
}
it('probe', () => {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const arsenal = createArsenal({ seed: 1, rules: { faults: false } })
  const room = createTestRoom({ physics: roomPhysics(), THREE, container, locale: 'en', catalog: [], renderer: stubRenderer(), ui: false, arsenal })
  room.loadModule(createWeaponsTestModule({ locale: 'en', sound: false, arsenal }))
  const avatar: RoomAvatar = { root: new THREE.Group(), update: () => undefined, strike: () => null }
  room.setAvatar(avatar)
  room.look([0, 1.7, 5], [0, 1.2, -11])
  const step = (n: number, each?: () => void) => { for (let i = 0; i < n; i++) { room.update(1 / 60); each?.() } }
  room.setTool('fn_five_seven')
  step(40)
  for (let n = 0; room.tool.ammo > 0 && n < 120; n++) { room.use(); step(6) }
  step(60)
  const vm = room.scene.getObjectByName('weapon-viewmodel')!
  const slide = vm.getObjectByName('slide')
  console.log('slide found', !!slide, vm.children.length, room.tool.ammo)
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyR' }))
  const log: string[] = []
  let t = 0
  step(60 * 5, () => {
    t += 1 / 60
    if (Math.round(t * 60) % 6 === 0) log.push(`${t.toFixed(2)} rl=${room.tool.reloading} slideX=${slide!.position.x.toFixed(3)} magY=${vm.getObjectByName('mag')?.position.y.toFixed(3)} L=${room.handState().targets?.L?.position.map((n: number) => n.toFixed(2))}`)
  })
  console.log(log.join('\n'))
})
