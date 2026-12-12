// Furniture and interactive objects area for the shared destruction test room.
//
// `createFurnitureArea` returns a module that follows the `TestableModule` contract of @adatechnology/game-contracts (types only:
// `@adatechnology/game-contracts`; nothing here imports it at run time): one item per household type, drawn through the three adapter, with the
// `DestructibleSpec`, the clips of the doors, drawers, lids, knobs and rockers and the water of the fixtures of the household's one assembly
// (`createHouseholdAssemblies` of game-interactables-household, CLAUDE.md §17), and
//   - scenarios (pt-BR and en) written against the test room's `ScenarioContext`.
import { buildScenarios } from './scenarios.js'
import { createFixtureStreams } from './fixture-streams.js'
import { createSpanWires } from './span-wires.js'

/** @typedef {typeof import('@adatechnology/game-interactables-household')} HouseholdPack */
/** @typedef {typeof import('@adatechnology/game-interactables-three')} InteractablesThree */
/** @typedef {import('@adatechnology/game-interactables-three').ThreeLib} ThreeLib */
/** @typedef {import('@adatechnology/game-interactables-household').HouseholdLocale} HouseholdLocale */
/** @typedef {import('@adatechnology/game-interactables-household').HouseholdAssembly} FurnitureAnalysis */
/** @typedef {import('@adatechnology/game-interactables').ObjectSpec} ObjectSpec */
/** @typedef {import('@adatechnology/game-contracts').TestableItem} TestableItem */
/** @typedef {typeof import('@adatechnology/game-interactables').castWithMember} CastWith */

/** Longest step (m) a wire fixed along the pieces is read at for the piece under it: the seam between two stretches of a pole is found within it. */
const WIRE_RUN_STEP = 0.02

// catalogue ids that are a household type built with options: the padrão of a street with a utility network is the slim 6 m post (`variant: 'network'`), not the pole with the arm
/** @type {Readonly<Record<string, { type: string; item: Record<string, unknown>; name: { en: string; 'pt-BR': string } }>>} */
export const ALIASES = {
  service_entrance_network: { type: 'service_entrance', item: { variant: 'network', h: 6 }, name: { en: 'Service post of a network street (slim 6 m)', 'pt-BR': 'Padrão de rua com rede (poste esbelto de 6 m)' } },
}

/**
 * The distance between two boxes `[minX, minY, minZ, maxX, maxY, maxZ]`.
 * @param {number[]} a
 * @param {number[]} b
 */
const boxGap = (a, b) => Math.hypot(Math.max(0, a[0] - b[3], b[0] - a[3]), Math.max(0, a[1] - b[4], b[1] - a[4]), Math.max(0, a[2] - b[5], b[2] - a[5]))

/**
 * The piece a point of the object is fixed on: the one whose box holds it, else the nearest.
 * @param {ReadonlyArray<{ id: string; box: number[] }>} pieces
 * @param {ReadonlyArray<number>} point
 */
function fixedOn(pieces, point) {
  /** @type {{ id: string; box: number[] } | undefined} */
  let best
  let bestGap = Infinity
  for (const pc of pieces) {
    const gap = boxGap(pc.box, [point[0], point[1], point[2], point[0], point[1], point[2]])
    if (gap < bestGap) {
      best = pc
      bestGap = gap
    }
  }
  return best
}

/**
 * The first mesh drawn in a piece's group: what a wire fixed on the piece hangs from.
 * @param {import('three').Object3D | undefined} group
 * @returns {import('three').Mesh | undefined}
 */
function meshOf(group) {
  /** @type {import('three').Mesh | undefined} */
  let found
  group?.traverse((o) => {
    if (!found && /** @type {Partial<import('three').Mesh>} */ (o).isMesh) found = /** @type {import('three').Mesh} */ (o)
  })
  return found
}

// ---------------------------------------------------------------------------------------------------------------------------------------

/**
 * @param {{ GameInteractablesHousehold: HouseholdPack, GameInteractablesThree: InteractablesThree, fillContainers?: (THREE: ThreeLib, group: import('three').Group, spec: ObjectSpec, type: string) => void, createFixtureEmitters?: (spec: ObjectSpec) => import('@adatechnology/game-interactables').FixtureEmitters, createObjectControls?: typeof import('@adatechnology/game-interactables').createObjectControls, polylineLength?: typeof import('@adatechnology/game-interactables').polylineLength, wireRuns?: typeof import('@adatechnology/game-interactables').wireRuns, castWithMember: CastWith, materials?: readonly { id: string; density: number; tension?: { elasticGPa: number; ultimateMPa: number } }[], locale?: string }} options
 * `fillContainers` puts the contents of the containers of a piece of furniture in its group (the entry gives the one that draws them as real items).
 * `createFixtureEmitters` (game-interactables) makes the water of the taps, the shower and the flush run while their handles are worked; without it no water runs.
 * `createObjectControls` (game-interactables) gives each piece what its spec says it does (a TV, a tap, a washing machine, a bin): without it a piece only opens.
 * `castWithMember` (game-interactables, required) casts a collar, a foot or a cap drawn on a pole's shaft with the stretch it is on (the SDK's assembly casts with it by default).
 * `wireRuns` (game-interactables) lays each wire fixed along the pieces on the piece under each stretch of it; without it a wire stays where it was drawn.
 * `polylineLength` (game-interactables) and `materials` (game-destruction `MATERIALS`) hang the wires strung between two points as spans of their material; without them they stay as drawn.
 */
export function createFurnitureArea({ GameInteractablesHousehold: HHP, GameInteractablesThree: GT, fillContainers, createFixtureEmitters, createObjectControls, polylineLength, wireRuns, castWithMember, materials, locale: defaultLocale = 'en' }) {
  // the water the taps, the shower and the flush run while their handles are worked (the room moves the parts; this draws the water)
  const streams = createFixtureEmitters ? createFixtureStreams({ createFixtureEmitters, createEffects: GT.createEffects }) : null
  // the wires strung between two points (a drop from the pole to the house) hang between where their ends are, and snap past their material
  const spans = polylineLength && materials ? createSpanWires({ createSpanWire: GT.createSpanWire, polylineLength, materials }) : null
  const isEn = (/** @type {string} */ l) => (l ?? defaultLocale) === 'en'
  // the one assembly of the household objects (CLAUDE.md §17): the same pieces, materials, joints, clips and water every room shows
  const assemblies = HHP.createHouseholdAssemblies(castWithMember ? { castWith: castWithMember } : {})
  const localeOf = (/** @type {string} */ loc) => /** @type {HouseholdLocale} */ (isEn(loc) ? 'en' : 'pt-BR')
  const household = (/** @type {string} */ loc) => assemblies.household(localeOf(loc))
  /** @type {Map<string, { household: import('@adatechnology/game-interactables-household').Household; assembly: import('@adatechnology/game-interactables-household').HouseholdAssembly }>} */
  const aliased = new Map()
  // an alias is assembled through a household that builds its type with the alias's options
  const aliasOf = (/** @type {string} */ loc, /** @type {string} */ id) => {
    const alias = ALIASES[id]
    if (!alias) return undefined
    const key = `${localeOf(loc)}:${id}`
    let made = aliased.get(key)
    if (!made) {
      const base = household(loc)
      const withOptions = { ...base, build: (/** @type {string} */ type, /** @type {Record<string, unknown>} */ item, /** @type {import('@adatechnology/game-interactables-household').HouseholdApi} */ api) => base.build(type, { ...item, ...alias.item }, api) }
      made = { household: withOptions, assembly: HHP.assembleHouseholdType({ household: withOptions, type: alias.type, ...(castWithMember ? { castWith: castWithMember } : {}) }) }
      aliased.set(key, made)
    }
    return made
  }
  const analysis = (/** @type {string} */ loc, /** @type {string} */ type) => aliasOf(loc, type)?.assembly ?? assemblies.assemble(localeOf(loc), type)
  /** @type {WeakMap<ThreeLib, import('@adatechnology/game-interactables-three').ThreeAdapter>} */
  const adapters = new WeakMap()
  /** @type {ThreeLib | null} the three.js the pieces were built with: their controls draw with it */
  let builtWith = null

  /**
   * The controls of a piece, from its spec: the room lends its hand and its parts by the room's ids of the parts (the destruction parts the clips move), and the
   * drawing of the state follows it every frame. A piece whose spec does nothing of its own gets none.
   * @param {string} loc
   * @param {string} type
   * @returns {TestableItem['controls']}
   */
  const controlsOf = (loc, type) => {
    const a = analysis(loc, type)
    const s = a.spec
    if (!createObjectControls || !(s.devices?.length || s.fixtures?.length || s.burners?.length || s.uses?.length || s.bowls?.length)) return undefined
    const make = createObjectControls
    const hh = household(loc)
    const roomPart = (/** @type {string} */ part) => a.partIds.get(part) ?? part
    return (root) => {
      const controls = make({ spec: s, locale: isEn(loc) ? 'en' : 'pt-BR', strings: hh.strings })
      /** @type {WeakMap<import('@adatechnology/game-contracts').ItemControlsHost, import('@adatechnology/game-contracts').ItemControlsHost>} */
      const lent = new WeakMap()
      const lend = (/** @type {import('@adatechnology/game-contracts').ItemControlsHost} */ host) => {
        let mine = lent.get(host)
        if (!mine) lent.set(host, (mine = { ...host, setPart: (part, open) => host.setPart(roomPart(part), open), partOpening: (part) => host.partOpening(roomPart(part)) }))
        return mine
      }
      const group = /** @type {import('three').Object3D} */ (root)
      // the drawing of the state goes with the piece: released the moment the room lets go of the piece, not a frame later
      // a running device turns its part (the washer's drum, found by the room's id of it) and hums through the room's sound
      const view = builtWith
        ? GT.createControlsView(builtWith, { spec: s, root: group, document: globalThis.document, partNode: (part) => group.getObjectByName(roomPart(part)), audio: () => streams?.audio() })
        : null
      if (view) streams?.control({ group, state: () => controls.state(), view })
      return {
        list: (host) => controls.list(lend(host)),
        run: (id, host) => controls.run(id, lend(host)),
        update: (dt, host) => controls.update(dt, lend(host)),
        dispose: () => {
          controls.dispose()
          if (view) streams?.forget(group)
          view?.dispose()
        },
      }
    }
  }

  /**
     * @param {ThreeLib} THREE
     * @param {string} loc
     * @param {string} type
     */
  function build(THREE, loc, type) {
    const a = analysis(loc, type)
    builtWith = THREE
    let gfx = adapters.get(THREE)
    if (!gfx) adapters.set(THREE, (gfx = GT.createThreeAdapter(THREE, { document: globalThis.document })))
    const mesh = gfx.createMeshApi({ quality: 'high', shadows: true })
    const aliasedType = aliasOf(loc, type)
    const spec = aliasedType ? HHP.drawHouseholdAssembly({ household: aliasedType.household, assembly: aliasedType.assembly, api: mesh.api }) : assemblies.draw(localeOf(loc), type, mesh.api)
    const res = mesh.finish(spec)
    for (const l of res.lights) l.removeFromParent()
    const tagGroup = (/** @type {string} */ id, /** @type {string} */ material, /** @type {{ id: string; piece?: string; joint?: string; liquidDrainParts?: readonly string[] }} */ tag) => {
      const g = res.parts[id]
      if (!g) return
      g.name = id
      g.userData.destructionMaterial = material
      g.userData.destructionPart = id
      g.userData.destructionPiece = tag.piece
      g.traverse((o) => {
        if (!(/** @type {Partial<import('three').Mesh>} */ (o)).isMesh) return
        o.name = id
        o.userData.destructionMaterial = material
        o.userData.destructionPart = id
        if (o.userData.material === 'water' && tag.liquidDrainParts) o.userData.destructionDrainParts = tag.liquidDrainParts
        o.castShadow = o.userData.material !== 'glass' && o.userData.material !== 'emissive'
        o.receiveShadow = false
      })
    }
    for (const p of a.pieces) tagGroup(p.id, p.material, { id: p.id, piece: p.key, ...(p.liquidDrainParts ? { liquidDrainParts: p.liquidDrainParts } : {}) })
    for (const m of a.movers) tagGroup(/** @type {string} */ (a.partIds.get(m.source.id)), m.material, { id: m.id, piece: m.tag.piece, joint: m.tag.joint })
    // the wires (a conduit run, the clothesline's cables) are the host's to draw: the kit's tubes, a wire that is a piece of its own tagged as that piece
    for (const wire of GT.wireMeshes(THREE, spec.wires)) {
      const piece = a.pieces.find((p) => p.id === wire.name)
      if (piece) {
        Object.assign(wire.userData, { destructionMaterial: piece.material, destructionPart: piece.id, destructionPiece: piece.key })
        res.group.add(wire)
        continue
      }
      // a wire that is no piece of its own is fixed along what it runs on (the riser strapped up the pole, the earth from the meter box): each stretch of it is
      // drawn with the piece under it, so it goes with that piece when the pole comes down and breaks at the seam between two, never drawn across the air from the
      // top to the stub; it takes no part in what those pieces are or meet
      const wireSpec = (spec.wires ?? []).find((w) => w.id === wire.name)
      const points = wireSpec?.points ?? []
      const top = points.reduce((/** @type {number[] | undefined} */ high, point) => (!high || point[1] > high[1] ? point : high), undefined)
      const holder = top ? fixedOn(a.pieces, top) : undefined
      const mesh = holder ? meshOf(res.parts[holder.id]) : undefined
      // a span (the drop) goes from the piece its upper end is fixed on to where its other end was strung, and hangs between them as they move
      if (mesh && wireSpec && spans?.hang(THREE, { group: res.group, holder: mesh, spec: wireSpec, drawn: wire })) continue
      const runs = wireSpec && wireRuns ? wireRuns({ points: wireSpec.points, step: WIRE_RUN_STEP, holderOf: (point) => fixedOn(a.pieces, point) }) : []
      if (!wireSpec || runs.length === 0) {
        res.group.add(wire)
        continue
      }
      /** @type {import('three').Material} */ (wire.material).dispose()
      wire.geometry.dispose()
      res.group.updateMatrixWorld(true)
      runs.forEach((run, index) => {
        const [tube] = GT.wireMeshes(THREE, [{ ...wireSpec, id: runs.length > 1 ? `${wireSpec.id}_${index}` : wireSpec.id, points: run.points }])
        if (!tube) return
        res.group.add(tube)
        const on = run.holder ? meshOf(res.parts[run.holder.id]) : undefined
        if (!on) return
        Object.assign(tube.userData, { destructionIgnore: true, destructionDebris: true })
        on.attach(tube)
      })
    }
    // household ids can be kebab-case; the groups were named by `finish` with the original id
    res.group.name = type
    res.group.userData.furnitureType = type
    fillContainers?.(THREE, res.group, spec, type)
    streams?.track(res.group, spec, res.parts)
    return res.group
  }

  const area = {
    id: 'furniture_area',
    name: isEn(defaultLocale) ? 'Furniture and objects' : 'Móveis e objetos',
    ground: { surface: 'tile_floor' },
    group: isEn(defaultLocale) ? 'Furniture & objects' : 'Móveis e objetos',
    /** @param {import('@adatechnology/game-contracts').ModuleHost} host */
    attach: (host) => {
      const water = streams?.attach(host)
      const wires = spans?.attach(host)
      return () => {
        water?.()
        wires?.()
      }
    },
    /**
     * @param {string} loc
     */
    items(loc) {
      const hh = household(loc)
      const aliases = Object.entries(ALIASES).map(([id, alias]) => ({ ...(/** @type {(typeof hh.types)[number]} */ (hh.types.find((t) => t.id === alias.type))), id, name: alias.name[isEn(loc) ? 'en' : 'pt-BR'] }))
      return [...hh.types, ...aliases].map((t) => {
        const a = analysis(loc, t.id)
        /** @type {TestableItem} */
        const item = {
          id: t.id,
          name: t.name,
          build: (/** @type {unknown} */ THREE) => build(/** @type {ThreeLib} */ (THREE), loc, t.id),
          spec: a.destructible,
        }
        if (a.animations.length) item.animations = a.animations
        if (a.spec.seats?.length) item.seats = a.spec.seats
        if (a.fluid) item.fluid = a.fluid
        if (!t.solid || t.group === 'window' || t.fixed) item.movable = false
        if (t.pushable) item.pushable = true
        if (t.sounds) item.sounds = t.sounds
        const controls = controlsOf(loc, t.id)
        if (controls) item.controls = controls
        return item
      })
    },
    scenarios: (/** @type {string} */ loc) => buildScenarios(isEn(loc) ? 'en' : 'pt-BR', (/** @type {string} */ type) => analysis(loc, type)),
  }
  return area
}
