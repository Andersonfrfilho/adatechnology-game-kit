import { describe, expect, it } from 'vitest'

import { assemblyFlex, fastenerStiffness, MATERIALS, settlementAt, torsionConstant } from '../src'
import type { FlexJoint, FlexPart, MaterialDef } from '../src'

const material = (id: string): MaterialDef => MATERIALS.find((m) => m.id === id)!
const OAK = material('wood_hard')
const STEEL = material('steel')
const part = (id: string, m: MaterialDef, dims: [number, number, number], position: [number, number, number]): FlexPart => ({
  id,
  material: m,
  dims,
  position,
  rotation: [0, 0, 0, 1],
  mass: m.density * dims[0] * dims[1] * dims[2],
})
const joint = (a: string, b: string, kind: FlexJoint['kind'], position: [number, number, number] = [0, 0, 0]): FlexJoint => ({ a, b, kind, position })

/** The room's long table (`gourmet_table_small` at 4.4 x 0.9 x 0.78 m): six boards 4 cm thick side by side, a 5 cm leg screwed under each corner, no apron. */
const longTable = (length = 4.4, depth = 0.9): { parts: FlexPart[]; joints: FlexJoint[] } => {
  const parts: FlexPart[] = []
  const joints: FlexJoint[] = []
  const boards = 6
  for (let b = 0; b < boards; b++) parts.push(part(`board_${b}`, OAK, [length, 0.04, depth / boards], [0, 0.76, -depth / 2 + ((b + 0.5) * depth) / boards]))
  for (let b = 0; b + 1 < boards; b++) joints.push(joint(`board_${b}`, `board_${b + 1}`, 'screw'))
  for (const [i, [sx, sz]] of ([[-1, -1], [-1, 1], [1, -1], [1, 1]] as const).entries()) {
    parts.push(part(`leg_${i + 1}`, OAK, [0.05, 0.74, 0.05], [sx * (length / 2 - 0.06), 0.37, sz * (depth / 2 - 0.06)]))
    joints.push(joint(`leg_${i + 1}`, sz < 0 ? 'board_0' : `board_${boards - 1}`, 'screw'))
  }
  return { parts, joints }
}

describe('the numbers the frame is made of', () => {
  it('a fastener is as stiff as EN 1995-1-1 table 7.1 says for the density of what it joins', () => {
    const screw = fastenerStiffness('screw', OAK, OAK)!
    // 750^1.5 x 4.5 / 23 N/mm
    expect(screw.lateral / 1000).toBeCloseTo(4018.6, 0)
    // Blass 2006: 234 (750 x 4.5)^0.2 (6 x 4.5)^0.4 N/mm
    expect(screw.axial / 1000).toBeCloseTo(234 * 3375 ** 0.2 * 27 ** 0.4, 3)
    // against steel only the wood gives, and the joint is twice as stiff
    expect(fastenerStiffness('bolt', OAK, STEEL)!.lateral / 1000).toBeCloseTo((2 * 750 ** 1.5 * 8) / 23, 0)
    // steel to steel: nothing gives under the bolt
    expect(fastenerStiffness('bolt', STEEL, STEEL)).toBeNull()
    expect(fastenerStiffness('hinge', OAK, OAK)).toBeNull()
  })

  it('the torsion constant of a rectangle is the textbook one: 0.1406 a⁴ for a square, b t³ / 3 for a thin strip', () => {
    expect(torsionConstant(0.1, 0.1) / 0.1 ** 4).toBeCloseTo(0.1406, 3)
    expect(torsionConstant(1, 0.001) / (0.001 ** 3 / 3)).toBeCloseTo(1, 2)
    expect(torsionConstant(0.04, 0.9)).toBe(torsionConstant(0.9, 0.04))
  })
})

describe('a frame of parts sags as its material and its section say', () => {
  it('a plank on two blocks goes down under a weight in its middle by P L³ / 48 E I', () => {
    const span = 2
    const plank = part('plank', OAK, [span + 0.02, 0.03, 0.2], [0, 0.115, 0])
    // two steel blades on edge: 2 cm of foot cannot hold the plank's ends level, so it sags as on two knife edges
    const blocks = [-1, 1].map((s) => part(`block_${s}`, STEEL, [0.02, 0.1, 0.2], [(s * span) / 2, 0.05, 0]))
    const joints = blocks.map((b) => joint(b.id, 'plank', 'glue'))
    const bare = assemblyFlex({ parts: [plank, ...blocks], joints })!
    const loaded = assemblyFlex({ parts: [plank, ...blocks], joints, loads: [{ position: [0, 0.13, 0], mass: 20 }] })!
    const sag = bare.deflection('plank', [0, 0.115, 0])![1] - loaded.deflection('plank', [0, 0.115, 0])![1]
    const inertia = (0.2 * 0.03 ** 3) / 12
    const expected = (20 * 9.81 * span ** 3) / (48 * 12e9 * inertia)
    expect(sag).toBeGreaterThan(0.9 * expected)
    expect(sag).toBeLessThan(1.05 * expected)
    // its own weight sags it too, by about 5 w L⁴ / 384 E I
    const own = -bare.deflection('plank', [0, 0.115, 0])![1]
    const weight = (OAK.density * 0.03 * 0.2 * 9.81 * 5 * span ** 4) / (384 * 12e9 * inertia)
    expect(own).toBeGreaterThan(0.85 * weight)
    expect(own).toBeLessThan(1.1 * weight)
  })

  it.each([
    ['mdf', 3.0e9, 0.8],
    ['plywood', 6.96e9, 0.44],
  ])('a shelf of %s on two blocks sags by the modulus of its source (spec 023, table 1): P L³ / 48 E I', (id, modulus, shearGPa) => {
    const board = material(id)
    expect(board.elastic?.alongGPa).toBe(modulus / 1e9)
    expect(board.elastic?.shearGPa).toBe(shearGPa)
    const span = 0.9
    const shelf = part('shelf', board, [span + 0.02, 0.018, 0.2], [0, 0.109, 0])
    const blocks = [-1, 1].map((s) => part(`block_${s}`, STEEL, [0.02, 0.1, 0.2], [(s * span) / 2, 0.05, 0]))
    const joints = blocks.map((b) => joint(b.id, 'shelf', 'glue'))
    const bare = assemblyFlex({ parts: [shelf, ...blocks], joints })
    const loaded = assemblyFlex({ parts: [shelf, ...blocks], joints, loads: [{ position: [0, 0.118, 0], mass: 20 }] })
    // a count, where there was none
    expect(bare).not.toBeNull()
    expect(loaded).not.toBeNull()
    const sag = bare!.deflection('shelf', [0, 0.109, 0])![1] - loaded!.deflection('shelf', [0, 0.109, 0])![1]
    const expected = (20 * 9.81 * span ** 3) / (48 * modulus * ((0.2 * 0.018 ** 3) / 12))
    expect(sag).toBeGreaterThan(0.9 * expected)
    expect(sag).toBeLessThan(1.05 * expected)
  })

  it('a whole table stands level: its centre of mass does not move sideways and nothing starts it turning', () => {
    const table = longTable()
    const flex = assemblyFlex(table)!
    // every leg stands (on the edge of its foot it leans on: the top sags between the legs and turns them)
    for (const [x, z] of [[-1, -1], [-1, 1], [1, -1], [1, 1]] as const) expect(flex.feet.some((f) => Math.sign(f[0]) === x && Math.sign(f[2]) === z)).toBe(true)
    expect(Math.hypot(flex.shift[0], flex.shift[2])).toBeLessThan(1e-4)
    expect(flex.spin).toBeNull()
    expect(flex.released).toBe(0)
    expect(flex.mass).toBeCloseTo(4.4 * 0.9 * 0.04 * 750 + 4 * 0.05 * 0.05 * 0.74 * 750, 3)
  })

  it('the long table that lost a corner leg twists by T L / G J: the corner comes down centimetres and the weight goes toward it', () => {
    const table = longTable()
    const flex = assemblyFlex({ ...table, lost: ['leg_4'] })!
    // the three legs left carry it: two of them nearly all of it, on the diagonal, each half the weight 0.39 m off the middle line
    const weight = flex.mass * 9.81
    const torque = (weight / 2) * 0.39
    const twist = (torque * 4.28) / (1.02e9 * 6 * torsionConstant(0.15, 0.04))
    const corner = flex.deflection('board_5', [2.2, 0.76, 0.45])!
    const across = flex.deflection('board_0', [2.2, 0.76, -0.45])!
    const measured = (across[1] - corner[1]) / 0.9
    expect(measured).toBeGreaterThan(0.6 * twist)
    expect(measured).toBeLessThan(1.6 * twist)
    expect(-corner[1]).toBeGreaterThan(0.02)
    // toward the corner without a leg: +x and +z
    expect(flex.shift[2]).toBeGreaterThan(0.01)
    expect(flex.released).toBeGreaterThan(1)
    expect(flex.spin).not.toBeNull()
    expect(flex.spin!.rate).toBeGreaterThan(0.05)
    // the turn is about the diagonal of the legs left and takes the top toward the corner that went: what the right hand turns about `axis` moves the top along axis x up
    const [ax, , az] = flex.spin!.axis
    const toward = [-az, ax] as const
    expect(toward[0] * 2.14 + toward[1] * 0.39).toBeGreaterThan(0)
    expect(Math.abs(ax)).toBeGreaterThan(0.9)
  })

  it('a short table of the same boards hardly twists when it loses a leg', () => {
    const long = assemblyFlex({ ...longTable(), lost: ['leg_4'] })!
    const short = assemblyFlex({ ...longTable(1.6, 0.8), lost: ['leg_4'] })!
    expect(Math.hypot(short.shift[0], short.shift[2])).toBeLessThan(0.2 * Math.hypot(long.shift[0], long.shift[2]))
    expect(short.released).toBeLessThan(0.2 * long.released)
  })

  it('what a table lets go when it loses a leg is the fall of its weight: the floor stores nothing, whether its feet grip or slide, through either corner', () => {
    for (const [length, depth] of [[4.4, 0.9], [2.4, 1.53]] as const) {
      const released: number[] = []
      for (const friction of [0.05, 0.2, 0.5, 1]) {
        for (const lost of ['leg_1', 'leg_4']) {
          const flex = assemblyFlex({ ...longTable(length, depth), lost: [lost], friction })!
          // nothing of it comes down further than the corner that lost its leg: the frame cannot let go more than all its weight falling that far
          const x = lost === 'leg_1' ? -length / 2 : length / 2
          const z = lost === 'leg_1' ? -depth / 2 : depth / 2
          const corner = flex.deflection(lost === 'leg_1' ? 'board_0' : 'board_5', [x, 0.76, z])!
          expect(flex.released).toBeLessThan(flex.mass * 9.81 * -corner[1])
          if (flex.spin) expect(flex.spin.energy).toBeLessThanOrEqual(flex.released * (1 + 1e-9))
          released.push(flex.released)
        }
      }
      // the two corners are the same table turned round
      for (let i = 0; i < released.length; i += 2) expect(Math.abs(released[i + 1]! - released[i]!)).toBeLessThan(1e-3 * released[i]!)
    }
  })

  it('whole furniture stands: a stool on three legs and one on four let nothing go and start no turn', () => {
    for (const legs of [3, 4]) {
      const parts: FlexPart[] = [part('seat', OAK, [0.36, 0.03, 0.36], [0, 0.435, 0])]
      const joints: FlexJoint[] = []
      for (let i = 0; i < legs; i++) {
        const angle = (2 * Math.PI * i) / legs + Math.PI / 4
        parts.push(part(`leg_${i}`, OAK, [0.04, 0.42, 0.04], [0.14 * Math.cos(angle), 0.21, 0.14 * Math.sin(angle)]))
        joints.push(joint(`leg_${i}`, 'seat', 'glue'))
      }
      const flex = assemblyFlex({ parts, joints })!
      expect(flex.released).toBe(0)
      expect(flex.spin).toBeNull()
      expect(Math.hypot(...flex.shift)).toBeLessThan(1e-4)
      expect(new Set(flex.feet.map((f) => `${Math.sign(Math.round(f[0] * 100))},${Math.sign(Math.round(f[2] * 100))}`)).size).toBeGreaterThanOrEqual(3)
    }
  })

  it('a glued stool that loses one of four legs does not give: what it lets go is far less than what it takes to go over', () => {
    const parts: FlexPart[] = [part('seat', OAK, [0.36, 0.03, 0.36], [0, 0.435, 0])]
    const joints: FlexJoint[] = []
    for (const [i, [x, z]] of ([[-1, -1], [-1, 1], [1, -1], [1, 1]] as const).entries()) {
      parts.push(part(`leg_${i}`, OAK, [0.04, 0.42, 0.04], [0.14 * x, 0.21, 0.14 * z]))
      joints.push(joint(`leg_${i}`, 'seat', 'glue'))
    }
    const flex = assemblyFlex({ parts, joints, lost: ['leg_3'] })!
    expect(Math.hypot(flex.shift[0], flex.shift[2])).toBeLessThan(1e-4)
    if (flex.spin) expect(flex.spin.energy).toBeLessThan(0.1 * flex.spin.barrier)
  })

  it('weight on the far end holds the long table on three legs, weight in its middle does not', () => {
    const table = longTable()
    const far = assemblyFlex({ ...table, lost: ['leg_4'], loads: [{ position: [-1.9, 0.8, 0], mass: 40 }] })!
    expect(far.spin!.energy).toBeLessThan(far.spin!.barrier)
    const bare = assemblyFlex({ ...table, lost: ['leg_4'] })!
    expect(bare.spin!.energy).toBeGreaterThan(bare.spin!.barrier)
    const middle = assemblyFlex({ ...table, lost: ['leg_4'], loads: [{ position: [0, 0.8, 0], mass: 20 }] })!
    expect(middle.spin!.energy).toBeGreaterThan(middle.spin!.barrier)
    // the load is not part of the table: its mass and its centre are the table's own
    expect(far.mass).toBeCloseTo(bare.mass, 6)
  })

  it('tells how far down each part hangs: the corner over the leg that went goes down by centimetres, the far end by none, and a cloth tied on goes with the top', () => {
    const table = longTable()
    const cloth: FlexPart = part('cloth', material('fabric'), [0.6, 0.005, 0.6], [1.8, 0.8, 0])
    const far = assemblyFlex({ parts: [...table.parts, cloth], joints: [...table.joints, joint('cloth', table.parts[0]!.id, 'tie')], lost: ['leg_4'], loads: [{ position: [-1.9, 0.8, 0], mass: 40 }] })!
    const lost = table.parts.find((p) => p.id === 'leg_4')!
    const worst = Math.max(...table.parts.filter((p) => p.id !== 'leg_4').map((p) => Math.max(...far.settlement(p.id)!.drop)))
    expect(worst).toBeGreaterThan(0.01)
    expect(worst).toBeLessThan(0.1)
    // the same as `deflection` says at the corner of the top over that leg
    const top = table.parts.filter((p) => p.id !== 'leg_4' && p.position[1] > 0.5).sort((a, b) => Math.hypot(a.position[0] - lost.position[0], a.position[2] - lost.position[2]) - Math.hypot(b.position[0] - lost.position[0], b.position[2] - lost.position[2]))[0]!
    const line = far.settlement(top.id)!
    const end = Math.hypot(line.from[0] - lost.position[0], line.from[2] - lost.position[2]) < Math.hypot(line.to[0] - lost.position[0], line.to[2] - lost.position[2]) ? { at: line.from, drop: line.drop[0]! } : { at: line.to, drop: line.drop[line.drop.length - 1]! }
    expect(end.drop).toBeCloseTo(-far.deflection(top.id, end.at)![1], 9)
    // the part that went is told nothing, and the cloth hangs with the board it is tied to
    expect(far.settlement('leg_4')).toBeNull()
    expect(Math.max(...far.settlement('cloth')!.drop)).toBeGreaterThan(0.005)
  })

  it('the boards of a top that twists meet at their edges: each one goes down with the turn of its own section, not flat at the height of its middle', () => {
    const table = longTable()
    const far = assemblyFlex({ ...table, lost: ['leg_4'], loads: [{ position: [-1.9, 0.8, 0], mass: 40 }] })!
    const width = 0.9 / 6
    let across = 0
    for (let b = 0; b + 1 < 6; b++) {
      const near = far.settlement(`board_${b}`)!
      const next = far.settlement(`board_${b + 1}`)!
      // the edge the two share, at the end over the leg that went
      const edge: [number, number, number] = [2.2, 0.76, -0.45 + (b + 1) * width]
      const step = Math.abs(settlementAt(near, edge) - settlementAt(next, edge))
      const middles = Math.abs(settlementAt(next, [2.2, 0.76, edge[2] + width / 2]) - settlementAt(near, [2.2, 0.76, edge[2] - width / 2]))
      // the screws between two boards give tenths of a millimetre; one board's middle is millimetres below the other's
      expect(step).toBeLessThan(0.0005)
      expect(middles).toBeGreaterThan(0.004)
      across += middles
    }
    expect(across).toBeGreaterThan(0.03)
    // and the same as `deflection` says at that edge
    const last = far.settlement('board_5')!
    expect(settlementAt(last, [2.2, 0.76, 0.45])).toBeCloseTo(-far.deflection('board_5', [2.2, 0.76, 0.45])![1], 9)
  })

  it('says nothing of a frame it cannot tell: a material without stiffness data, or two legs only', () => {
    const plastic = material('plastic')
    const table = longTable()
    expect(assemblyFlex({ parts: table.parts.map((p) => ({ ...p, material: plastic })), joints: table.joints })).toBeNull()
    expect(assemblyFlex({ ...table, lost: ['leg_3', 'leg_4'] })).toBeNull()
  })
})
