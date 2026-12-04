import type JoltNS from 'jolt-physics/wasm-compat'

import { LAYERS } from '@adatechnology/game-physics'
import type { Layer } from '@adatechnology/game-physics'

export type Jolt = typeof JoltNS

/** Object layers: the contract's layers, plus one the queries run as (meets everything but sensors and a vehicle's stand-in boxes: a query reads the drawn shape). */
export const LAYER_INDEX = new Map<Layer, number>(LAYERS.map((layer, i) => [layer, i]))
export const QUERY_LAYER = LAYERS.length
export const QUERY_BLIND_LAYERS: readonly Layer[] = ['sensor', 'vehicleProxy', 'vehicleStandIn']
/** The layer a vehicle's wheel probes run as: it meets what a wheel can stand on and not people, dead bodies, sensors, specks or a vehicle's stand-in boxes. */
export const WHEEL_PROBE_LAYER = LAYERS.length + 1
export const WHEEL_BLIND_LAYERS: readonly Layer[] = ['agent', 'corpse', 'sensor', 'rubble', 'vehicleProxy', 'vehicleStandIn', 'speck']
export const NUM_OBJECT_LAYERS = LAYERS.length + 2
/** Broadphase layers: what does not move, what moves, and the crowd agents (many, kinematic, moved every frame). */
export const BP_STATIC = 0
export const BP_MOVING = 1
export const BP_AGENT = 2
export const BP_SENSOR = 3
export const NUM_BP = 4

export const ROW_CAPACITY = 4096
/** Height field blocks (samples a side) and Jolt's value for a sample with no ground (`HeightFieldShapeConstants::cNoCollisionValue`, FLT_MAX). */
export const HEIGHT_BLOCK = 4
export const NO_COLLISION = 3.4028234663852886e38
/** How much larger the inertia a dynamic body is made with is than its own (see `settingsFor`). */
export const INERTIA_SCALE = 1e6
export const POINTS_PER_BODY = 16
/** Fastest (m/s) the farthest point of a body may move about its centre: a body's turn cap is this over its radius, so a small piece spins faster than a large one. */
export const MAX_EDGE_SPEED = 6
/** Most a body may turn (rad) in one fixed step, whatever its size: a quarter turn, what Jolt's own cap allows at 60 Hz (so a 60 Hz world keeps that cap, a 120 Hz one may go twice as fast). */
export const MAX_TURN_PER_STEP = Math.PI / 4
/** Jolt's own turn cap (rad/s, a quarter turn per step at 60 Hz): a body's cap is never lower than this, so a large piece turns as before. */
export const DEFAULT_MAX_TURN_RATE = 0.25 * Math.PI * 60
/** A sub-shape's user data when it has no tag: all 32 bits set, read back signed as -1. */
export const NO_TAG = 0xffffffff

export const layerOf = (layer: Layer): number => LAYER_INDEX.get(layer) ?? 0

/** Jolt's own sleep speed (m/s) and sleep time (s), for a world that does not say. */
export const DEFAULT_SLEEP_SPEED = 0.03
export const DEFAULT_SLEEP_AFTER = 0.5
