import { skeleton } from '@adatechnology/game-characters'

/**
 * The agents as a struct of arrays (G 66717 `Z`, ZMAX 6000): one typed array per field, the same types as the game so the floats round the same way.
 * The names are the game's in English; `armHp` and `legHp` hold two values per agent (left, right).
 */
export const createStore = (capacity: number) => {
  const f32 = () => new Float32Array(capacity)
  const u8 = () => new Uint8Array(capacity)
  return {
    n: 0,
    capacity,
    x: f32(),
    z: f32(),
    vx: f32(),
    vz: f32(),
    yaw: f32(),
    phase: f32(),
    type: u8(),
    age: u8(),
    outfit: u8(),
    height: f32(),
    build: f32(),
    chaseSpeed: f32(),
    wanderSpeed: f32(),
    hp: f32(),
    hpMax: f32(),
    headHp: f32(),
    armHp: new Float32Array(capacity * 2),
    legHp: new Float32Array(capacity * 2),
    missing: new Uint16Array(capacity),
    helmet: u8(),
    state: u8(),
    stateTimer: f32(),
    lost: f32(),
    attackTimer: f32(),
    band: u8(),
    next: f32(),
    wx: f32(),
    wz: f32(),
    crawl: u8(),
    limp: u8(),
    color: new Uint32Array(capacity),
    skin: f32(),
    alertIn: f32(),
    cooldown: f32(),
    y: f32(),
    floor: u8(),
    floorLocked: u8(),
    vy: f32(),
    abilityTimer: f32(),
    eaten: u8(),
    stuck: f32(),
    stepCell: new Int32Array(capacity),
    burn: f32(),
    hunts: new Int8Array(capacity),
    named: new Int8Array(capacity),
    dvx: f32(),
    dvz: f32(),
    steering: u8(),
    renderYaw: f32(),
    renderSpeed: f32(),
    pause: f32(),
    lod: u8(),
    variant: u8(),
    attackPose: u8(),
    arms: f32(),
    stepDir: new Int32Array(capacity),
    // physics (CrowdOptions.physics): they exist with it off, so the store keeps its shape; the game replays never read them
    pushX: f32(),
    pushZ: f32(),
    mass: f32(),
    pressure: f32(),
    field: f32(),
    fieldPrev: f32(),
    aimX: f32(),
    aimZ: f32(),
    directShove: f32(),
    blastStep: new Int32Array(capacity),
    balance: u8(),
    balanceTimer: f32(),
    fallCause: u8(),
    /** The side it went down to (`FALL_SIDE`), chosen by its motion the moment it left its feet; kept until the next fall. */
    fallSide: u8(),
    /** 1 for a body on the ground that came down from a flight: it lay from the landing, it did not fall from its feet. */
    landed: u8(),
    identity: new Uint32Array(capacity),
    stability: f32(),
    tripFactor: f32(),
    driveFactor: f32(),
    reaction: f32(),
    cadenceFactor: f32(),
    aggression: f32(),
    idle: u8(),
    gaitStyle: u8(),
    wounds: new Uint16Array(capacity),
    leanX: f32(),
    leanZ: f32(),
    /** The way the body leans its force on a movable piece this update (unit, or 0): the push pose. */
    shoveX: f32(),
    shoveZ: f32(),
    thrown: new Int8Array(capacity),
    /** Seconds left of the reaction to the last hit (`skeleton.FLINCH_SECONDS` as it lands, 0: none). */
    hitLeft: f32(),
    /** The shock of the hits at the last one (`HitReactionRules`). */
    hitShock: f32(),
    /** The way the last hit tips the body (m/s, the world's) and the side of the body it hit (m/s, + its left): the side it goes down to. */
    hitX: f32(),
    hitZ: f32(),
    hitSide: f32(),
    /** The flinch as the last hit left it (`skeleton.FLINCH_SIZE` numbers per agent). */
    flinch: new Float32Array(capacity * skeleton.FLINCH_SIZE),
    prevX: f32(),
    prevZ: f32(),
    prevY: f32(),
  }
}
export type CrowdStore = ReturnType<typeof createStore>
type Arrays = Omit<CrowdStore, 'n' | 'capacity' | 'armHp' | 'legHp' | 'flinch'>
/** The one-per-agent fields (G 66733 `FIELDS`): what a removal copies from the last agent. */
export const AGENT_FIELDS = [
  'x', 'z', 'vx', 'vz', 'yaw', 'phase', 'type', 'age', 'outfit', 'height', 'build', 'chaseSpeed', 'wanderSpeed', 'hp', 'hpMax', 'headHp', 'missing', 'helmet', 'state', 'stateTimer', 'lost', 'attackTimer',
  'band', 'next', 'wx', 'wz', 'crawl', 'limp', 'color', 'skin', 'alertIn', 'cooldown', 'y', 'floor', 'floorLocked', 'vy', 'abilityTimer', 'eaten', 'stuck', 'stepCell', 'burn', 'hunts', 'named', 'dvx', 'dvz',
  'steering', 'renderYaw', 'renderSpeed', 'pause', 'lod', 'variant', 'attackPose', 'arms', 'stepDir',
  'pushX', 'pushZ', 'mass', 'pressure', 'field', 'fieldPrev', 'aimX', 'aimZ', 'directShove', 'blastStep', 'balance', 'balanceTimer', 'fallCause', 'fallSide', 'landed', 'identity', 'stability', 'tripFactor', 'driveFactor', 'reaction',
  'cadenceFactor', 'aggression', 'idle', 'gaitStyle', 'wounds', 'leanX', 'leanZ', 'shoveX', 'shoveZ', 'thrown', 'hitLeft', 'hitShock', 'hitX', 'hitZ', 'hitSide', 'prevX', 'prevZ', 'prevY',
] as const satisfies readonly (keyof Arrays)[]
