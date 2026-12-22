import { createHash } from 'node:crypto'

import { createDestruction } from '@adatechnology/game-destruction'
import { createDestructionRenderer } from '@adatechnology/game-destruction-three'
import type { DestructionEvent } from '@adatechnology/game-contracts'
import { describe, expect, it } from 'vitest'

import { THREE, houseOf, planOf } from './helpers/houses'
import { physicsOption } from './setup-physics'

const BLAST_ENERGY = 4e6
const BLAST_RADIUS = 6
// sha1 of the results, events and state of that blast on this house (with its ground beams and sill beams, its wood split by how it is made on a stream of its
// own; its windows open in the wall, frames of real weight and the grille a steel piece of its own; a reinforced member out of the cut reach keeps a floor of its hit points; the infill panel in front of the charge comes down, ragged on its frame; the water tank on its platform under the tiles, its pillars on beams under the slab that bear on the bond beams or on pillars of their own, off the doorways; its outer baseboard on the sidewalk, the sidewalk and a threshold across each outside door): the solver gives the same whether it remembers the contact boxes of its parts or not
// Recorded again with the wave read from Hopkinson-Cranz scaling and the P-I work (`waveWork`) instead of a tenth of the energy: 4 MJ is 4.8 kg of TNT 0.4 m from the
// wall (Z = 0.24 m/kg^(1/3), 99 MPa and 1.7 kPa s reflected), and the panel in front of it still comes down (wall_0_0 broken, 46 parts broken, the upper walls over it and the rafters fall)
// Recorded again for the house of round 10 (12 cm precast slabs, the gas cylinder in its outdoor shelter, a chase cut for each wall box): the same blast still
// brings the panel down (wall_0_0 broken, 46 parts broken, as before); only the spec of the house it hits changed
// Recorded again when the furniture, flights, frames and floors came to keep out of the walls (no two faces on one plane): the charge still fractures
// wall_0_0 in front of it; only the parts' boxes the blast meets changed
// Recorded again when the wave began to load only the solid share of a part's box (a sloped rafter or roof bay) and the doors and jambs to be held in their walls,
// and once more when its heat became the fireball's: the charge still brings wall_0_0 down (39 parts broken, 7 collapsed), nothing catches fire.
// Recorded again when the contact shock and the side-on impulse took products instead of `**` past 2, so Node 22 and 24 give the same last bits
// Recorded again on the merge of the house release: the windows' panes rest on the mullion, the pipes and wires detach in segments and the drop's second conductor runs parallel to the first
// Recorded again with the drain runs of the house (sewer stretches in its walls and slabs, the downpipes in stretches clamped to the wall): they are parts of the spec the blast meets now, and a hole in a wall shows the ones in it
// Recorded again with the wall pipes of the house built by stages cut in stretches hosted by their wall, and the door thresholds laid between the posts of their frame, clear of the structure
// Recorded again with the wires of the poles detaching as pieces of their own (they hang from the pole by a joint that tears): 21 more objects, the pole's piece keeps only its shaft, crossarm and insulators, and the state of a joint says whether it tears
// Recorded again when the panes became 4 mm glass of their real mass (they were read as 12 mm and held) and the frame of a budget house wood: the charge still
// brings wall_0_0 down (41 parts broken, 6 collapsed), the panes of the windows it reaches now break, nothing catches fire
// Recorded again when the members cast in a wall (its pillars, lintels, bond beam) took the units out of the wall's grid there and the blows that land on them:
// the charge still brings wall_0_0 down (41 parts broken), no brick comes out of where the concrete is
// Recorded again when laid masonry that loses its support goes over about its foot (its bricks leave across the wall): only the speeds of the bricks of a
// crumble changed, every part ends as it did (checked with the topple taken out: the old record came back)
// Recorded again when what is attached in the real world came to be attached in the world: lot walls and poles set in the ground, gates, doors and drawers on their hinges and slides, the gas cylinder resting on the floor (the house loads as one group)
// Recorded again when what is set in the ground held as its buried base (poles, lot walls and gate pillars drawn into the terrain, their anchors by `embedmentStrength`), furniture pieces came to stand on their parts' corners, and a loose group at load sleeps only when balanced
// Recorded again on the merge of both: the 4 mm panes and the parts held in the ground
// Recorded again on the merge with the moulded members, pier and pillar corners of main: both changes meet in the blast
// Recorded again when the world came to solve the structure once per operation: every detach comes at the end of the blast, with the groups it left; every part ends as it did
// Recorded again when the furniture kept room for its doors and drawers, the nightstands went beside the bed and the lights and curtains stopped hanging into what stands under them: the house blown up holds other pieces
// Recorded again when a band of a member whose blocks a blast took out all round came to be cut there (`knockOutUnits`), letting go of what stood on it as the
// shots' cut always did and leaving it on the steel across the cut (a `yield` hinge)
// Recorded again when trim held by its back on what carries it (the outer baseboard's tiles, the floor tiles) came to break where it is struck, by the pieces
// of its material, instead of as a whole tile: the blast takes the stretch of tile where it breaks the wall behind it
// Recorded again when a blast came to drive the units it breaks out of the far side of the wall (not along it from the point it struck), each one without its mortar joint
// Recorded again when a ceramic covering came to shatter off the piece a round lands on, and a bonded plate to break by its own resistance (the floor's paving)
// Recorded again when a concrete slab came to be cast as blocks over its steel (`CAGED_ROLES`), so the blast opens it where it reaches instead of wearing the whole panel
// Recorded again when desks came to have a drawer and hampers and water tanks a lid the hand lifts (the house holds other pieces)
// Recorded again when the roof came to be laid in patches up the slope, its drawn timber to rest on the timber under it, and a blast to loosen only the joints near it
// Recorded again when each lighting point (its socket and the fitting in it) came to be a piece hung from what is over it, and a charge at contact to tear the steel of the opening it makes
// Recorded again when every brittle plate came to break under a blast at its elastic limit (Biggs SDOF, mu = 1): more glass and tile break round the charge
// Recorded again when MDF came to bend to its elastic deflection under a blast (failureGPa 3): the furniture panels near the charge break by their own modulus
// Recorded again when each roof patch came to be a thin slab on its own row up the slope, weighed by its covering (#835), and the drains came to be routed clear of
// the structure (#839): the house the charge goes off in holds other parts
// Recorded again when the ridge came to stand on posts (#848: the house holds the `ridge_post_*`) and a rafter to wait for both supports it needs
// (`JointSpec.required`): the events, the results and every part's status and hp are those of #848 alone; the order the load path reaches the rafters
// moves the last bit of some loads and stresses (relative 2e-16)
// Recorded again when the eave boards, gables, gutters, hip caps and outbuilding covers came to be pieces of the house: the world holds more parts; and when the
// soffit and fascia came to hang on the rafters (the cover over them) and a ridge or hip cap on both planes it is bedded on: other joints
// And when the lot's wall came to be parts of the structure, carried by the plan by default: more parts in the world; and when what stands on the wall came
// to rest on its coping instead of its bond beam: other joints
// Recorded again when a rafter came to be the beam laid on its slope, not the box from the eave to the ridge's height round it: the wave no longer grazes the
// rafters of the far side (four stay intact, eight damage events fewer) and two near ones lose a little less; every other part's status and hp is the same
// Recorded again when the gates came to hang on pillars of the structure (with their piles), the stub of lot wall inside one gone and the car that is not drawn
// no longer colliding: the world holds other parts of the lot; and when each gate came to declare what it hangs on (pistons, track and fittings are pieces)
// Recorded again when every door opening came to be at least 0.8 m (a person passes): other wall pieces beside the doors, other door frames and leaves
// Recorded again when the bars across a cut pillar came to hold the plastic moment of the bars left with the weight above (pressed bars limited by buckling over
// their bared length) and a charge to cut the bars it is big enough for (game-destruction `barsMoment`, `cutBarsByCharge`): other moments on the pillars' hinges
// Recorded again when the pillars, beams and slabs drawn rendered came to carry the plaster coat they are drawn with (bugs-rua R34): every part's status and hp
// is the same but two baseboards (a chip lands on the other one); 31 more spalls of plaster (layer 0) on them, three of them cracked to stage 1, two wall chips fewer
// Recorded again when a cut through a member came to break along the 45° crack (`CUT_CRACK_REACH`), to part the member in two at the cut (`partAtCut`, the band it
// opened with the side that stands) and the bars a charge bares and does not cut to bow and buckle sooner (`barBowOf`, Perry-Robertson): game-destruction, PR #917
// And again when the stretch of a pillar over a cut came to hang from its bond beam without bearing it, and the crack of a cut to stay its face (PR #917)
// And again when the crack of a cut came to start where the concrete starts again past a breach (`breakRagged`, PR #921): the crack of wall_column_0_0.cut1 starts
// two rows further, draws another count from the world's stream, and the rest of the blast is drawn from there
// And again when the blocks a bar grips came to be drawn by the piece of concrete they are part of (`clingingPiece`): neighbours on one bar the blow did not crack apart
// are one lump, so the bared bars of the blast carry fewer, longer lumps (PR #921)
// And again when each lump came to name its block and the bar it grips (`expose` lumps `block`, `bar`), drawn as a broken piece round it, and the block a blow
// strikes square on to be driven the way the blow came (`grippedByBars`)
// And again when every stretch of bared steel came to be drawn once (`mergeBars`: a bar in a knocked-out block, a bared box and the opening is one piece), the
// blocks on a bar joined along that bar's own axis, and the way of the blow left out again (no blow strikes a block's middle)
// And again when the bars of a cage came to yield at their grade (CA-50, 500 MPa: game-destruction `rebarYield`): the free ends of the bars the blast bares at the cut
// of wall_column_0_0 curl a little less (`curlTurn`); every event, part status and hp the same
// And again when the blocks a blow throws off a member's bars came to leave the bond zone round each bar on it (game-destruction `bondShells`): the blocks the
// blast knocks out of the cast members fly as what is left of them round that concrete, which stays on the bars as lumps (`expose` lumps, the parts' mass)
// And again when what a blow crushes out of a cast member came to leave it level through its side faces (game-destruction `memberHeading`): never up out of it,
// never down into what it bears on, never back against the blow: the velocities of the chips thrown off the members change
// And again when the weight a column cast in blocks carries through a place came to be that of its blocks still standing over it (game-destruction `standingAbove`),
// not its length's share: the bars bared over a crushed stretch carry none of it
// And again when a blast came to crush a solid member cast in blocks by the work of its wave on the face toward it (game-destruction `crushMember` with
// `WaveWork.shock`), not to empty every layer behind a disc of fixed reach (`blastUnits`): other blocks out of the house's pillars and beams, other bars kinked
// And again when the blocks of a cast member came to be as deep as they are wide across it (game-destruction `unitDepth`: a 15 cm pillar is two by two blocks of
// 7.5 cm, not two blocks through it) and its far face to spall by UFC 3-340-02 §4-55 (`concreteSpall`): other blocks out of the pillars and beams
// And again when the section a member cast in layers of blocks lost came to be the area its blocks out took, not the width they span across it (game-destruction
// `measureSections`): only the stress and flexure of the bond beam plate_0_0 (9 blocks out) read lower, 0.351 for 0.395; every event and part status the same
const RECORDED_BLAST_OUTCOME = '2108805d9f673555015d6065fa6e2502512a0ef6'

function setup(paintBudgetMs?: number, isDrawn = true) {
  const world = createDestruction({ seed: 5 })
  const scene = new THREE.Scene()
  const renderer = createDestructionRenderer(THREE, { physics: physicsOption(), scene, world })
  const { house } = houseOf(planOf('sobrado', 3), { destruction: world, ...(isDrawn ? { destructionRenderer: renderer } : {}), ...(paintBudgetMs !== undefined ? { breachPaintBudgetMs: paintBudgetMs } : {}) })
  scene.add(house.group)
  const d = house.destruction
  d.activate()
  const events: DestructionEvent[] = []
  world.on('*', (event: DestructionEvent) => events.push(event))
  const wall = house.structure.byId.get('wall_0_0')
  const point: [number, number, number] = [(wall!.aabb[0] + wall!.aabb[2]) / 2, (wall!.y0 + wall!.y1) / 2, (wall!.aabb[1] + wall!.aabb[3]) / 2 + 0.4]
  const centre = (id: string): [number, number, number] => { const p = house.structure.byId.get(id); return [(p!.aabb[0] + p!.aabb[2]) / 2, (p!.y0 + p!.y1) / 2, (p!.aabb[1] + p!.aabb[3]) / 2] }
  return { world, renderer, house, d, events, point, centre }
}

const outcomeOf = (world: ReturnType<typeof createDestruction>, id: string) => world.state(id)?.parts.map((part) => [part.id, part.status, part.hp, part.stage])

describe('the blast of a house', () => {
  it('has the same events and part states with the house drawing it as with the bare world', () => {
    const { world, d, events, point } = setup()
    const state = world.state(d.id!)!
    const bare = createDestruction({ seed: 5 })
    bare.add(d.spec!, { id: d.id!, position: state.position, rotation: state.rotation })
    const bareEvents: DestructionEvent[] = []
    bare.on('*', (event: DestructionEvent) => bareEvents.push(event))
    world.explode(point, BLAST_ENERGY, BLAST_RADIUS)
    bare.explode(point, BLAST_ENERGY, BLAST_RADIUS)
    expect(events.length).toBeGreaterThan(0)
    expect(events.some((event) => event.type === 'spall' || event.type === 'chip' || event.type === 'stage')).toBe(true)
    expect(events).toEqual(bareEvents)
    expect(outcomeOf(world, d.id!)).toEqual(outcomeOf(bare, d.id!))
  })

  it('keeps the outcome the solver gave before it remembered the contact boxes of the parts', () => {
    const { world, d, point } = setup(undefined, false)
    const state = world.state(d.id!)!
    const bare = createDestruction({ seed: 5 })
    bare.add(d.spec!, { id: d.id!, position: state.position, rotation: state.rotation })
    const events: DestructionEvent[] = []
    bare.on('*', (event: DestructionEvent) => events.push(event))
    const results = bare.explode(point, BLAST_ENERGY, BLAST_RADIUS)
    bare.update(0.05)
    bare.update(0.05)
    const outcome = JSON.stringify({ r: results, events, state: bare.state(d.id!) })
    expect(createHash('sha1').update(outcome).digest('hex')).toBe(RECORDED_BLAST_OUTCOME)
  })

  it('paints the plaster chipped off each wall once per frame within the budget, and all of them in the end', () => {
    const { world, d, house, centre } = setup(0)
    const shotWalls = ['wall_0_0', 'wall_0_1', 'wall_0_2']
    for (const id of shotWalls) world.hitPart(d.id!, id, { type: 'ballistic', point: centre(id), direction: [0, 0, -1], energy: 500, caliber: 9 })
    const walls = [...house.structure.byId.keys()].filter((id) => d.breach.has(id)).length
    expect(walls).toBeGreaterThan(1)
    let waiting = d.breach.flush(0)
    expect(waiting).toBe(walls - 1)
    while (waiting > 0) {
      const before = waiting
      waiting = d.breach.flush(0)
      expect(waiting).toBe(before - 1)
    }
    expect(d.breach.statistics().walls).toBe(walls)
    expect(d.breach.statistics().flakes).toBeGreaterThan(0)
  })

  it('leaves no damage waiting once the frame that follows the blast has run', () => {
    const { world, renderer, d, point } = setup()
    world.explode(point, BLAST_ENERGY, BLAST_RADIUS)
    world.update(0.016)
    renderer.update(0.016)
    d.animate(0.016)
    expect(d.breach.flush(0)).toBe(0)
  })
})
