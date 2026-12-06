// A vehicle of a plan (the car in the garage, the motorcycle in a parking spot, the bicycle against a wall) is a model of the vehicles SDK
// (game-vehicles-fleet), never a drawing of the house (CLAUDE.md §1, docs/checklist-ajustes.md §8.6): with a fleet each one is parked as a fleet model,
// without a fleet there is none.
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { FLEET_TWO_WHEELERS } from '../src/furniture/extra-types'
import { houseOf, planOf } from './helpers/houses'

type PlanItem = { readonly type: string }

const TEMPLATES = ['single_storey_a', 'townhouse', 'mid_modern_single_storey']
const SEEDS = 40
const VEHICLE_TYPES = ['car', 'car_small', 'motorcycle', 'bicycle'] as const

const fleet = {
  build(kind: string): { group: THREE.Group } {
    const group = new THREE.Group()
    group.add(new THREE.Mesh(new THREE.BoxGeometry(0.6, 1, 1.6), new THREE.MeshStandardMaterial({ color: 0x2244aa })))
    group.userData.kind = kind
    return { group }
  },
}

/** The first plan of the templates, seed after seed, with a motorcycle in it. */
function planWithMotorcycle(): ReturnType<typeof planOf> | undefined {
  for (const template of TEMPLATES) {
    for (let seed = 1; seed <= SEEDS; seed++) {
      const plan = planOf(template, seed)
      if ((plan.items as readonly PlanItem[]).some((item) => item.type === 'motorcycle')) return plan
    }
  }
  return undefined
}

/** A plan with an item of `type`: the generator seldom finds a free wall for a bicycle, so its motorcycles are turned into bicycles where they stand. */
function planWith(type: 'motorcycle' | 'bicycle'): ReturnType<typeof planOf> | undefined {
  const plan = planWithMotorcycle()
  if (!plan || type === 'motorcycle') return plan
  return { ...plan, items: (plan.items as readonly PlanItem[]).map((item) => (item.type === 'motorcycle' ? { ...item, type, category: type } : item)) } as typeof plan
}

const countOf = (plan: ReturnType<typeof planOf>, types: readonly string[]): number => (plan.items as readonly PlanItem[]).filter((item) => types.includes(item.type)).length

describe('the vehicles of a plan come from the fleet', () => {
  for (const type of ['motorcycle', 'bicycle'] as const) {
    it(`parks every ${type} of a plan as a fleet model`, () => {
      const plan = planWith(type)
      expect(plan, `no plan of ${TEMPLATES.join(', ')} with a ${type} in ${SEEDS} seeds`).toBeDefined()
      if (!plan) return
      const { house } = houseOf(plan, { fleet })
      expect(house.cars).toHaveLength(countOf(plan, VEHICLE_TYPES))
      expect(house.cars.filter((car) => FLEET_TWO_WHEELERS[type].includes(car.k))).toHaveLength(countOf(plan, [type]))
    })
  }

  for (const type of ['motorcycle', 'bicycle'] as const) {
    it(`draws no ${type} of its own without a fleet: the house is the same with its vehicles taken out of the plan`, () => {
      const plan = planWith(type)
      if (!plan) throw new Error(`no plan with a ${type}`)
      const withoutVehicles = { ...plan, items: (plan.items as readonly PlanItem[]).filter((item) => !(VEHICLE_TYPES as readonly string[]).includes(item.type)) } as typeof plan
      const { house } = houseOf(plan)
      expect(house.cars).toHaveLength(0)
      expect(trianglesOf(house.group)).toBe(trianglesOf(houseOf(withoutVehicles).house.group))
    })
  }
})

function trianglesOf(root: THREE.Object3D): number {
  let count = 0
  root.traverse((node) => {
    const mesh = node as THREE.Mesh
    if (!mesh.isMesh) return
    const geometry = mesh.geometry
    count += (geometry.index ? geometry.index.count : geometry.attributes.position?.count ?? 0) / 3
  })
  return count
}
