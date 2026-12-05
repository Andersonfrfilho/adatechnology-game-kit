import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { fleetGroupOf, fleetVehicleIds } from '../src'
import { makeFleetKit } from './helpers/kit'
import { seeThroughHolesOf } from './helpers/see-through'
import type { SeeThroughHole } from './helpers/see-through'

/** The fleet is checked by this many files (see-through-fleet-<n>.test.ts), so CI deals them to different shards. */
export const SEE_THROUGH_PARTS = 4
const files = readdirSync(new URL('.', import.meta.url)).filter((name) => /^see-through-fleet-\d+\.test\.ts$/.test(name))
if (files.length !== SEE_THROUGH_PARTS) throw new Error(`SEE_THROUGH_PARTS is ${SEE_THROUGH_PARTS} but there are ${files.length} see-through-fleet-<n>.test.ts files`)

/** Slots each model had when the guard came in: the list only goes down (`UPDATE_SEE_THROUGH=1` lowers it after a fix). */
const LEDGER = join(process.cwd(), 'tests/fixtures/see-through-ledger.json')

function readLedger(): Record<string, number> {
  return existsSync(LEDGER) ? (JSON.parse(readFileSync(LEDGER, 'utf8')) as Record<string, number>) : {}
}

function describeHoles(holes: readonly SeeThroughHole[], max: number): string {
  return [...holes]
    .sort((a, b) => b.px - a.px)
    .slice(0, max)
    .map((h) => `  ${h.view} ${h.px} px at ${h.at.join(', ')} between ${h.near.join(' | ')}`)
    .join('\n')
}

/**
 * The groups with a closed body: cars, SUVs, pickups, vans and trucks and buses. A motorcycle's frame, a spoked wheel, a boat's open deck,
 * a plane's or a helicopter's struts, a tractor's or a military vehicle's open running gear are see-through by design: measured on the main
 * of 2026-12-04 they had 1 to 1 826 slots each, none of them a gap between closed pieces.
 */
const CLOSED_GROUPS = new Set(['cars', 'suvs', 'pickups', 'vans', 'heavy'])

/** The closed-body models of part `part` (0-based) of the fleet. */
function idsOf(part: number): string[] {
  return fleetVehicleIds.filter((id) => CLOSED_GROUPS.has(fleetGroupOf(id) ?? '')).filter((_, i) => i % SEE_THROUGH_PARTS === part)
}

/**
 * No line of sight crosses the closed body of a vehicle between its pieces: the hood and its opening, the bumpers and the lid, the
 * lamps and their lenses, the plate and its recess, the grilles, the pillars round the glass. The owner looked through the sedan at
 * each of those. A model that had slots when the guard came in is in the ledger, which only goes down; a new model must have none.
 */
export function describeSeeThroughFleet(part: number): void {
  const kit = makeFleetKit()
  describe(`see-through slots, part ${part + 1} of ${SEE_THROUGH_PARTS}`, () => {
    it('no model has a slot through its closed body beyond the ledger', async () => {
      const ledger = readLedger()
      const problems: string[] = []
      const found: Record<string, number> = {}
      for (const id of idsOf(part)) {
        const built = kit.build(id, 'intact')
        const keys = new Map<THREE.Object3D, string>()
        for (const p of built.parts) if (p.obj) keys.set(p.obj, p.key ?? p.kind)
        const label = (mesh: THREE.Mesh): string => {
          const material = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as THREE.MeshStandardMaterial
          return keys.get(mesh) ?? `${mesh.geometry.type.replace('Geometry', '')}#${material.color?.getHexString() ?? '?'}`
        }
        const holes = seeThroughHolesOf(built.vehicle as THREE.Object3D, label)
        found[id] = holes.length
        const allowed = ledger[id] ?? 0
        if (holes.length > allowed)
          problems.push(`${id}: ${holes.length} slots through the closed body (the ledger allows ${allowed})\n${describeHoles(holes, 6)}`)
        else if (holes.length < allowed && process.env.UPDATE_SEE_THROUGH !== '1')
          problems.push(`${id}: now ${holes.length} slots, the ledger still allows ${allowed}: lower it with UPDATE_SEE_THROUGH=1`)
        await new Promise((resolve) => setImmediate(resolve))
      }
      if (process.env.UPDATE_SEE_THROUGH === '1') {
        const next = { ...readLedger() }
        for (const [id, n] of Object.entries(found)) {
          const kept = Math.min(n, next[id] ?? 0)
          if (kept > 0) next[id] = kept
          else delete next[id]
        }
        writeFileSync(LEDGER, `${JSON.stringify(Object.fromEntries(Object.entries(next).sort(([a], [b]) => a.localeCompare(b))), null, 2)}\n`)
      }
      if (process.env.SEE_THROUGH_REPORT) writeFileSync(process.env.SEE_THROUGH_REPORT, `${JSON.stringify(found)}\n`, { flag: 'a' })
      expect(problems, problems.join('\n')).toEqual([])
    }, 1_800_000)
  })
}
