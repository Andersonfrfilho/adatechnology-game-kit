import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { buildVehicleItem, createVehicleDestructible } from '@adatechnology/game-vehicles'
import { fleetVehicleIds } from '../src'
import { makeFleetKit } from './helpers/kit'

/** A pane drawn on the shell keeps every point where the builder drew it, metres. */
const MOST_MOVED = 1e-6

// a windshield or rear window drawn on the greenhouse shell (`glassQuad` with `onShell`) follows the shell and carries its rubber round its own
// edge: the destructible's seat for a flat quad slid it, stretched its foot past the rubber and left the rubber standing proud over the glass,
// where it took the rounds aimed at the pane (entry_hatch: the shots at the windshield landed on the roof)
describe('a pane drawn on the shell stays where the builder drew it once the vehicle is destructible', () => {
  it.each(fleetVehicleIds)('%s', (id) => {
    const kit = makeFleetKit('en')
    const item = buildVehicleItem(kit, id)
    const panes = (item.vehicle.glass as THREE.Mesh[]).filter((pane) => (pane.userData.glass as { seated?: boolean } | undefined)?.seated)
    if (!panes.length) return
    const drawn = panes.map((pane) => Array.from(pane.geometry.attributes.position!.array as Float32Array))
    const placed = panes.map((pane) => pane.position.clone())
    createVehicleDestructible(kit, item.vehicle, { id: `${id}_1`, frame: item.root })
    panes.forEach((pane, k) => {
      const now = pane.geometry.attributes.position!.array as Float32Array
      const moved = Math.max(pane.position.distanceTo(placed[k]!), ...drawn[k]!.map((value, i) => Math.abs(value - now[i]!)))
      expect(moved, `${id}: ${(pane.userData.glass as { key?: string }).key} moved`).toBeLessThanOrEqual(MOST_MOVED)
    })
  })
})
