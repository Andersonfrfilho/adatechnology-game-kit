import type { PartDestruction } from '@adatechnology/game-interactables'

/**
 * Destruction tags of the pack: plain ids that match `@adatechnology/game-destruction` (materials, joint kinds). This package does not depend
 * on the SDK; the host maps the tags to the SDK's parts. `body` is the default for everything that is not a movable part.
 */
export interface TypeDestruction {
  body: { material: string; joint: string; reinforcement?: PartDestruction['reinforcement']; units?: PartDestruction['units'] }
  /** First match wins. A string matches the part id exactly, a RegExp is tested against it. */
  parts: Array<[string | RegExp, PartDestruction]>
}

const door = (material: string, joint = 'hinge', piece = 'door'): PartDestruction => ({ material, joint, piece })
// a drawer rides on its pair of runners (`slide`): it comes off when they break or are unscrewed
const drawer: PartDestruction = { material: 'mdf', joint: 'slide', piece: 'drawer' }
const knob: PartDestruction = { material: 'plastic', joint: 'clip', piece: 'knob' }
/** The lever of a main breaker, clipped in its plastic case. */
const mainLever: PartDestruction = { material: 'plastic', joint: 'clip', piece: 'breaker' }
const tap: PartDestruction = { material: 'steel', joint: 'screw', piece: 'handle' }
const mdfBody = { material: 'mdf', joint: 'screw' }
const cabinet: TypeDestruction = { body: mdfBody, parts: [[/^drawer/, drawer], [/^door/, door('mdf')]] }
const fridgeLike: TypeDestruction = { body: { material: 'steel', joint: 'weld' }, parts: [[/^door/, door('steel')]] }
const bin: TypeDestruction = { body: { material: 'plastic', joint: 'fused' }, parts: [['lid', door('plastic', 'hinge', 'lid')]] }
const upholstery = { material: 'fabric', joint: 'glue' }
/** The cage of a small concrete pole (the padrão's): 10 mm bars, 10 cm apart (`PartDestruction.reinforcement`). */
const POLE_CAGE = { material: 'steel', spacing: 0.1, diameter: 0.01 }
/** The standard solid fired-clay brick (length, course height, width, metres): the unit of `brick_wall_plastered` of `game-destruction`, the one the barbecue and the fireplace are laid with. */
export const BRICK_SIZE: readonly [number, number, number] = [0.23, 0.075, 0.11]
/** Standard bricks laid in running bond on cement mortar. */
const BRICKWORK = { size: [...BRICK_SIZE] as [number, number, number], bond: 'running' as const, mortar: 'mortar' }

const gourmetMasonry: TypeDestruction = { body: { material: 'brick', joint: 'mortar', units: BRICKWORK }, parts: [['door', door('mdf')], ['tap_handle', tap]] }

export const DESTRUCTION: Record<string, TypeDestruction> = {
  fridge: fridgeLike,
  fridge_compact: fridgeLike,
  kitchen_cabinet_base: cabinet,
  kitchen_cabinet_wall: cabinet,
  pantry: cabinet,
  wardrobe: cabinet,
  dresser: cabinet,
  nightstand: cabinet,
  bathroom_cabinet: cabinet,
  stove: { body: { material: 'steel', joint: 'weld' }, parts: [['oven_door', door('steel')], [/^knob/, knob]] },
  gas_bottle: { body: { material: 'steel', joint: 'weld' }, parts: [['valve', { material: 'copper', joint: 'screw', piece: 'valve' }]] },
  sink_kitchen: { body: { material: 'ceramic', joint: 'glue' }, parts: [['tap_handle', tap], [/^door/, door('mdf')]] },
  sink_bathroom: { body: { material: 'ceramic', joint: 'glue' }, parts: [['tap_handle', tap], [/^door/, door('mdf')]] },
  utility_sink: { body: { material: 'ceramic', joint: 'glue' }, parts: [['tap_handle', tap]] },
  shower: {
    body: { material: 'tempered_glass', joint: 'clip' },
    parts: [['valve', { material: 'steel', joint: 'screw', piece: 'handle' }], ['glass_door', { material: 'tempered_glass', joint: 'clip', piece: 'glass' }]],
  },
  toilet: {
    body: { material: 'ceramic', joint: 'bolt' },
    parts: [['lid', door('plastic', 'hinge', 'lid')], ['seat_ring', door('plastic', 'hinge', 'lid')], ['flush_button', { material: 'plastic', joint: 'clip', piece: 'button' }]],
  },
  wall_socket: { body: { material: 'plastic', joint: 'screw' }, parts: [] },
  wall_switch: { body: { material: 'plastic', joint: 'screw' }, parts: [['rocker', { material: 'plastic', joint: 'clip', piece: 'rocker' }]] },
  // a cast concrete pole (NBR 8451: CA-50 bars in the concrete), its segments held by the bars; the meter box, the cross arm and the bracket are bolted to it
  service_entrance: { body: { material: 'concrete', joint: 'rebar', reinforcement: POLE_CAGE }, parts: [['meter_door', door('steel')], ['main_breaker', mainLever]] },
  conduit_run: { body: { material: 'plastic', joint: 'clip' }, parts: [] },
  // one galvanised pipe bent over the top: its stretches are the same steel (welded, not clipped: the clamps hold it to the wall, not to itself)
  service_mast: { body: { material: 'steel', joint: 'weld' }, parts: [] },
  electrical_panel: {
    body: { material: 'steel', joint: 'screw' },
    parts: [[/^breaker/, { material: 'plastic', joint: 'clip', piece: 'breaker' }], ['door', door('steel')]],
  },
  power_meter: { body: { material: 'plastic', joint: 'screw' }, parts: [['door', door('plastic')], ['main_breaker', mainLever]] },
  tv: { body: { material: 'plastic', joint: 'screw' }, parts: [['power', { material: 'plastic', joint: 'clip', piece: 'button' }]] },
  microwave: { body: { material: 'steel', joint: 'screw' }, parts: [['door', door('steel')], ['dial', knob]] },
  // the drum turns on its bearing, bolted to the tub: a part of its own
  washing_machine: { body: { material: 'steel', joint: 'screw' }, parts: [['dial', knob], ['door', door('tempered_glass')], ['drum', { material: 'steel', joint: 'bolt', piece: 'drum' }]] },
  sofa: { body: upholstery, parts: [] },
  armchair: { body: upholstery, parts: [] },
  pouf: { body: upholstery, parts: [] },
  box_bed: { body: upholstery, parts: [] },
  upholstered_chair: { body: upholstery, parts: [] },
  dining_chair: { body: { material: 'wood_hard', joint: 'screw' }, parts: [] },
  bed_double: { body: { material: 'wood_soft', joint: 'screw' }, parts: [] },
  bed_single: { body: { material: 'wood_soft', joint: 'screw' }, parts: [] },
  bench: { body: { material: 'wood_soft', joint: 'nail' }, parts: [] },
  blinds: {
    body: { material: 'aluminium', joint: 'clip' },
    parts: [[/^slat_/, { material: 'aluminium', joint: 'clip', piece: 'slat' }], ['raise', { material: 'aluminium', joint: 'tie', piece: 'cord' }]],
  },
  curtain: { body: { material: 'fabric', joint: 'tie' }, parts: [[/^panel_/, { material: 'fabric', joint: 'tie', piece: 'curtain' }]] },
  trash_bin: bin,
  wheelie_bin: bin,
  mailbox: {
    body: { material: 'steel', joint: 'weld' },
    parts: [['flap', door('steel', 'hinge', 'flap')], ['flag', { material: 'steel', joint: 'hinge', piece: 'flag' }]],
  },
  dog_house: { body: { material: 'plywood', joint: 'nail' }, parts: [] },
  bbq: { body: { material: 'brick', joint: 'mortar', units: BRICKWORK }, parts: [['counter_door', door('steel')]] },
  bunk_bed: { body: { material: 'wood_soft', joint: 'screw' }, parts: [] },
  wood_stove: {
    body: { material: 'cast_iron', joint: 'bolt' },
    // the window of the door is glass-ceramic: it breaks as glass (`glass`, annealed, the closest: it shatters, it does not dice as tempered glass does)
    parts: [['firebox_door', { material: 'cast_iron', joint: 'hinge', piece: 'door' }], ['firebox_glass', { material: 'glass', joint: 'clip', piece: 'glass' }]],
  },
  fireplace: { body: { material: 'brick', joint: 'mortar', units: BRICKWORK }, parts: [] },
  outhouse: {
    body: { material: 'wood_soft', joint: 'nail' },
    parts: [['door', door('wood_soft', 'hinge', 'door')], ['seat_lid', door('wood_soft', 'hinge', 'lid')]],
  },
  well: {
    body: { material: 'stone', joint: 'mortar' },
    parts: [
      ['crank', { material: 'wood_hard', joint: 'bolt', piece: 'handle' }],
      ['bucket', { material: 'wood_soft', joint: 'tie', piece: 'bucket' }],
      ['rope', { material: 'fabric', joint: 'tie', piece: 'cord' }],
    ],
  },
  cooler: { body: { material: 'plastic', joint: 'fused' }, parts: [['lid', door('plastic', 'hinge', 'lid')]] },
  campfire: { body: { material: 'stone', joint: 'mortar' }, parts: [] },
  camp_stove: { body: { material: 'steel', joint: 'weld' }, parts: [['knob', knob]] },
  gas_canister: { body: { material: 'steel', joint: 'weld' }, parts: [['valve', { material: 'copper', joint: 'screw', piece: 'valve' }]] },
  lantern_lamp: { body: { material: 'copper', joint: 'screw' }, parts: [['wick', knob]] },
  camp_chair: { body: { material: 'aluminium', joint: 'clip' }, parts: [] },
  camp_table: { body: { material: 'aluminium', joint: 'clip' }, parts: [] },
  // a masonry counter under a stone top: the grill's brickwork and the cabinet's door are its parts
  gourmet_counter: gourmetMasonry,
  gourmet_counter_small: gourmetMasonry,
  // cast concrete (the builder draws it `CONCRETE`; a bowl 7 cm thick is no carved stone), the pump's rocker clipped in its box
  fountain: { body: { material: 'concrete', joint: 'mortar' }, parts: [['pump_switch', { material: 'plastic', joint: 'clip', piece: 'rocker' }]] },
  wall_ac: { body: { material: 'plastic', joint: 'screw' }, parts: [['power', { material: 'plastic', joint: 'clip', piece: 'button' }]] },
  clothesline: { body: { material: 'steel', joint: 'weld' }, parts: [[/^cloth_/, { material: 'fabric', joint: 'tie', piece: 'cloth' }]] },
}

/** Tags of one movable part of a type, or undefined when the type has no rule for it. */
export function partDestruction(type: string, partId: string): PartDestruction | undefined {
  const rule = DESTRUCTION[type]?.parts.find(([m]) => (typeof m === 'string' ? m === partId : m.test(partId)))
  return rule ? { ...rule[1] } : undefined
}
