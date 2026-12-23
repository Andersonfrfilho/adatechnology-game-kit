import type { ModuleHost } from '@adatechnology/game-contracts'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createAimReadout } from '../src/test-area/mannequin-aim-readout'

/** The mark of the aim (`?mira=1`): the dot and the line show what they are given, go with nobody in reach and leave the page when the mode ends. That it is what a punch is thrown at: `mannequin-aim-mark.test.ts`. */
describe('the mark of the aim', () => {
  it('puts the dot on the point, larger in third person, none with nobody in reach, and takes it away', () => {
    const scene = new THREE.Scene()
    let cameraMode = 'first'
    const host = { THREE, scene, player: () => ({ yaw: 0, cameraMode }) } as unknown as ModuleHost
    const readout = createAimReadout('pt-BR', () => host)
    readout.show({ region: 'chest', direct: true, point: [0.1, 1.25, -0.7] })
    const dot = scene.getObjectByName('play-aim-contact')!
    const line = (): HTMLElement => document.querySelector<HTMLElement>('[data-testid="mannequin-aim"]')!
    expect(dot.visible).toBe(true)
    expect(dot.position.toArray()).toEqual([0.1, 1.25, -0.7])
    expect(line().dataset['region']).toBe('chest')
    const near = dot.scale.x
    cameraMode = 'third'
    readout.show({ region: 'thighL', direct: false, point: [0, 0.6, -0.7] })
    expect(dot.scale.x).toBeGreaterThan(near)
    expect(line().dataset['direct']).toBe('false')
    readout.show(null)
    expect(dot.visible).toBe(false)
    expect(line().dataset['region']).toBe('')
    readout.hide()
    expect(scene.getObjectByName('play-aim-contact')).toBeUndefined()
    expect(line()).toBeNull()
  })
})
