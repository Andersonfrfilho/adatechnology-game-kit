import { describe, expect, it } from 'vitest'

import { generateNetworks } from '@adatechnology/game-urban/networks'

import { composeCity, composeHighway, composeNeighborhood, composeVillage } from '../src'

const plan = {
  id: 'compose_town',
  scale: 'town',
  size: [300, 300],
  districts: [{ id: 'centre', kind: 'commercial_center', rect: [-150, -150, 150, 150] }],
  lines: [
    { id: 'main', kind: 'street', width: 10, points: [[-90, 0], [90, 0]] },
    { id: 'ring', kind: 'highway', width: 14, points: [[-140, 80], [140, 80]] },
  ],
} as const
const lots = [{ id: 'lot_a', rect: [10, 8, 30, 28] as const }, { id: 'lot_b', rect: [-30, 8, -10, 28] as const }]
const params = { plan, lots, seed: 5 }

const kinds = (generated: ReturnType<typeof composeCity>, kind: string) => generated.networks.nodes.filter((node) => node.kind === kind)

describe('the composition presets of a map', () => {
  it('a city centre puts a signal and a camera on the grid and no solar lamp', () => {
    const city = composeCity(params)
    expect(kinds(city, 'signal')).toHaveLength(1)
    expect(kinds(city, 'cctv')).toHaveLength(1)
    expect(city.networks.nodes.some((node) => node.offGrid && node.kind === 'pole' && node.id.startsWith('solar:'))).toBe(false)
  })

  it('a village keeps a solar lamp off the grid and has neither signal nor camera', () => {
    const village = composeVillage(params)
    const solar = village.networks.nodes.filter((node) => node.id.startsWith('solar:') && node.kind === 'pole')
    expect(solar).toHaveLength(1)
    expect(solar[0]).toMatchObject({ spec: 'solar_lamp_7m', offGrid: true })
    expect(kinds(village, 'signal')).toHaveLength(0)
    expect(kinds(village, 'cctv')).toHaveLength(0)
  })

  it('a neighbourhood is the networks the generator lays for the plan streets, with no furniture of the other presets', () => {
    const streets = { ...params, plan: { ...plan, lines: [plan.lines[0]] } }
    expect(composeNeighborhood(streets).networks).toEqual(generateNetworks({ plan: streets.plan, lots, seed: 5 }).networks)
    expect(kinds(composeNeighborhood(params), 'signal')).toHaveLength(0)
  })

  it('a neighbourhood keeps its poles off the ground the houses ask to keep free', () => {
    const open = composeNeighborhood(params)
    const pole = open.networks.nodes.find((node) => node.kind === 'pole' && node.carries.includes('power_lv'))!
    const avoid = [[pole.at[0] - 1, pole.at[2] - 1, pole.at[0] + 1, pole.at[2] + 1]] as const
    const kept = composeNeighborhood({ ...params, avoid })
    const stands = kept.networks.nodes.some((node) => node.kind === 'pole' && node.at[0] > avoid[0][0] && node.at[0] < avoid[0][2] && node.at[2] > avoid[0][1] && node.at[2] < avoid[0][3])
    expect(stands).toBe(false)
  })

  it('a highway keeps a camera and a solar remote junction on the corridor, no signal, and lays the highway line with its portals', () => {
    const highway = composeHighway(params)
    expect(highway.networks.nodes.some((node) => node.id.startsWith('ring:pole:') && node.spec === 'highway_portal_gantry')).toBe(true)
    expect(kinds(highway, 'cctv')).toHaveLength(1)
    expect(highway.networks.nodes.some((node) => node.id.startsWith('solar:') && node.offGrid)).toBe(true)
    expect(kinds(highway, 'signal')).toHaveLength(0)
    expect(kinds(composeNeighborhood(params), 'cctv')).toHaveLength(0)
  })
})
