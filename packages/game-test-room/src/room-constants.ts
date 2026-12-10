/** The room's tuning numbers: steps, masses, reaches and limits. */
export const FIXED_DT = 1 / 60
/** Kg of liquid gained or lost before the piece's mass is updated (a gulp is a few cl; a drip or a slow pour does not reshape the body every frame). */
export const MASS_SYNC_KG = 0.01
export const WATER_DENSITY_KG_M3 = 1000
export const NO_STATE_PIECE_KG = 0.2
export const LITERS_PER_CUBIC_METRE = 1000
/** Metres a holder's drawn box may fall short of a point and still hold it (the rim of a top), and how far under its declared top it may end and still be the top (a broken stand's base is not). */
export const HOLDER_EDGE = 0.02
export const HOLDER_TOP_DROP = 0.06
// the left hand's tool (a tool in each hand): its blows wait on a key of their own and its random streams start from a seed of their own
export const LEFT_HAND_KEY = '#L'
export const OFF_HAND_SEED = 11
// how the picker's button names its key: the one left of 1 shows as the quote it prints on a Brazilian (ABNT2) keyboard
export const TOOL_MENU_KEY_LABELS: Readonly<Record<string, string>> = { Backquote: "'" }
/** The most loose bodies (casings, magazines) the room lets its modules keep alive at once: the cap the weapons viewmodel had on its own. */
export const DEFAULT_PARTICLE_LIMIT = 900
/** Meshes an object needs before the room draws its still ones in batches (a bookcase, a shelf of books): fewer cost less than the batch check. */
export const BATCH_MIN_MESHES = 8
/** Owners that draw their own batches or move every frame (a vehicle batches itself; people and animals are posed each frame). */
export const UNBATCHED_OWNERS = /vehicles|characters|animals|crowd/
/** Metres a round is followed for the water it meets, and where its tracer ends when it hits nothing. */
export const SHOT_REACH = 40
/** Seconds between two looks at what stands still on the ground. */
export const LOAD_EVERY = 0.2
/** Metres over the ground a body can be and still stand on it. */
export const RESTING_GAP = 0.06
export const PLAYER_FOOTPRINT = 0.25
/** Metres per second under which a body counts as standing still. */
export const RESTING_SPEED = 0.3
export const GRAVITY_EARTH = 9.81

/** Speed (m/s) the rounds of one trigger pull must give a free-standing object to move it: a shotgun moves a bookcase, a pistol does not. */
export const SHOVE_SPEED = 0.04
export const METRICS_INTERVAL_S = 0.25
/** Faster than this (m/s) a change of the player's position is a teleport, not walking: the avatar does not stride for it. The player runs at 6.2. */
export const MAX_STRIDE_SPEED = 10
/** The destruction events that already play the impact of a blow (a mark, a break): a blow without any of them plays its contact sound itself. */
export const MARK_EVENTS: ReadonlySet<string> = new Set(['dent', 'hole', 'crack', 'chip', 'stage', 'fracture'])
