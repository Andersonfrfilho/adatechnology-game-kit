// The people of the building: at their windows they look down at the dead and shake; the nearer the tower gets, the farther from the glass they go, and once it breaks they run for the door.
import { skeleton as bodies } from '@adatechnology/game-characters'

const { PERSON_FEAR_WALL, personFearOf, personRecoilAt } = bodies
const SAMPLES = 30
/** Design values. Metres under their floor from which the one that comes up startles them; seconds of the startle; how fast they run (m/s), and readily they turn (1/s). */
const STARTLED_AT = 2.6
const STARTLE = 0.9
const RUNS = 3.4
const TURNS = 9
/** Seconds one shakes before it does another thing, and one fear goes over into the next. */
const SHAKES = [2.5, 6]
const BLENDS = 0.22
/** Seconds between the screams of one of them, calm enough to watch and not. */
const SCREAMS = { watches: [7, 15], scared: [2.6, 5.5] }
/** How many of the ones with their back to the wall go down on the floor. */
const COWERS = 0.5

/** @typedef {import('@adatechnology/game-characters').skeleton.PersonFear} Fear */
/** @typedef {[number, number, number]} Point */
/** @typedef {import('@adatechnology/game-characters-three').HordeCivilian} HordeCivilian */
/** Where each stands: its window's room, how far from the front its back wall is and the way out of it. @typedef {{ room: string, x: number, y: number, z: number, back: number, way: Point[] }} Post */
/** @typedef {HordeCivilian & Post & { yaw: number, vx: number, vz: number, state: string, mood: 'watches' | 'recoils' | 'backs' | 'shakes' | 'flees', since: number, lasts: number, next: number, screamsIn: number, fear: Fear, hides: Fear, isMirrored: boolean }} Resident */

const between = (/** @type {number[]} */ [least, most]) => least + Math.random() * (most - least)

/**
 * @param {{ posts: readonly Post[], skeletonOf: (person: HordeCivilian) => import('@adatechnology/game-characters').skeleton.Skeleton | null, scream: (at: Point, isLoud: boolean, isWoman: boolean) => void }} options
 */
export function createResidents({ posts, skeletonOf, scream }) {
  /** @type {WeakMap<object, Map<string, ReturnType<typeof personFearOf>>>} */
  const made = new WeakMap()
  const clipOf = (/** @type {import('@adatechnology/game-characters').skeleton.Skeleton} */ body, /** @type {Fear} */ fear, /** @type {boolean} */ isMirrored) => {
    const own = made.get(body) ?? new Map()
    made.set(body, own)
    const id = `${fear}${isMirrored}`
    if (!own.has(id)) own.set(id, personFearOf(body, fear, SAMPLES, isMirrored))
    return /** @type {ReturnType<typeof personFearOf>} */ (own.get(id))
  }
  /** What the fear of `person` puts over its walk: the one it is in, gone over into from the one before. */
  const actionOf = (/** @type {Resident} */ person) => {
    /** @type {Float64Array | null} */
    let shown = null
    /** @type {Float64Array | null} */
    let from = null
    let [fear, seconds, weight] = [person.fear, Math.random() * 2, 0]
    return (/** @type {Float64Array} */ pose, /** @type {number} */ dt) => {
      const body = skeletonOf(person)
      const isOn = person.mood !== 'flees' && body !== null
      weight = Math.max(0, Math.min(1, weight + (isOn ? dt : -dt) / BLENDS))
      if (!body) return { weight: 0, lids: 0 }
      if (person.fear !== fear) {
        from = shown && Float64Array.from(shown)
        ;[fear, seconds] = [person.fear, 0]
      }
      seconds += dt
      const { frames, duration } = clipOf(body, fear, person.isMirrored)
      const at = fear === 'recoils' ? Math.min(frames.length - 1, seconds * SAMPLES) : ((seconds % duration) * SAMPLES) % (frames.length - 1)
      const [a, b] = [frames[Math.floor(at)], frames[Math.min(frames.length - 1, Math.floor(at) + 1)]]
      const mixed = from ? Math.min(1, seconds / BLENDS) : 1
      shown ??= new Float64Array(pose.length)
      for (let k = 0; k < pose.length; k++) {
        const now = a.angles[k] + (b.angles[k] - a.angles[k]) * (at % 1)
        shown[k] = pose[k] = from ? from[k] + (now - from[k]) * mixed : now
      }
      return { weight, lids: 0 }
    }
  }
  /** @type {Resident[]} */
  const people = posts.map((post, k) => {
    /** @type {Resident} */
    const person = { ...post, id: `posted_${k}`, k, yaw: 0, vx: 0, vz: 0, state: 'roaming', mood: 'watches', since: 0, lasts: 0, next: 0, screamsIn: 1 + Math.random() * 6, fear: 'watches', hides: k % 2 === 0 || Math.random() < COWERS ? 'cowers' : 'begs', isMirrored: k % 3 === 1 }
    return Object.assign(person, { action: actionOf(person) })
  })
  const into = (/** @type {Resident} */ person, /** @type {Resident['mood']} */ mood, /** @type {Fear} */ fear, lasts = 0) => Object.assign(person, { mood, fear, lasts, since: 0, next: 0, vx: 0, vz: 0 })
  const turnTo = (/** @type {Resident} */ person, /** @type {number} */ yaw, /** @type {number} */ dt) => {
    person.yaw += Math.atan2(Math.sin(yaw - person.yaw), Math.cos(yaw - person.yaw)) * Math.min(1, TURNS * dt)
  }
  return {
    people,
    /** `highestAt(x)`: how high the dead are on the front near `x` (m); `isBroken(room)`: one of them is at its window, or in. */
    update(/** @type {number} */ dt, /** @type {(x: number) => number} */ highestAt, /** @type {(room: string) => boolean} */ isBroken) {
      for (const person of people) {
        if (person.state === 'gone') continue
        person.since += dt
        const isNear = highestAt(person.x) > person.y - STARTLED_AT
        if ((person.screamsIn -= dt) <= 0) {
          scream([person.x, person.y + 1.5, person.z], person.mood !== 'watches', person.k % 2 === 1)
          person.screamsIn = between(person.mood === 'watches' ? SCREAMS.watches : SCREAMS.scared)
        }
        if (person.mood !== 'flees' && isBroken(person.room)) {
          into(person, 'flees', person.fear)
          person.screamsIn = Math.min(person.screamsIn, Math.random() * 0.3)
        }
        if (person.mood === 'watches') {
          turnTo(person, 0, dt)
          if (isNear) into(person, 'recoils', 'recoils', STARTLE)
        } else if (person.mood === 'recoils') {
          // the step back is in the clip: the body goes by it
          const was = personRecoilAt(person.since - dt)
          person.z = Math.max(person.back + PERSON_FEAR_WALL.cowers, person.z + personRecoilAt(person.since) - was)
          if (person.since >= person.lasts) into(person, 'backs', 'begs')
        } else if (person.mood === 'backs') {
          const wall = person.back + PERSON_FEAR_WALL[person.hides === 'cowers' ? 'cowers' : 'begs']
          person.vz = person.z > wall + 0.02 ? -0.9 : 0
          person.z = Math.max(wall, person.z + person.vz * dt)
          if (person.vz === 0) into(person, 'shakes', person.hides, between(SHAKES))
        } else if (person.mood === 'shakes' && person.since > person.lasts) {
          // the tower came down: it dares to look again
          if (!isNear) into(person, 'watches', 'watches')
          else into(person, 'shakes', person.fear === 'begs' ? 'cowers' : 'begs', between(SHAKES))
        } else if (person.mood === 'flees') {
          const goal = person.way[person.next]
          if (!goal) {
            person.state = 'gone'
            continue
          }
          const [dx, dz] = [goal[0] - person.x, goal[2] - person.z]
          const far = Math.hypot(dx, dz)
          const pace = RUNS * Math.min(1, 0.25 + person.since * 2)
          if (far < pace * dt + 0.05) person.next++
          Object.assign(person, { vx: (dx / (far || 1)) * pace, vz: (dz / (far || 1)) * pace })
          person.x += person.vx * Math.min(dt, far / pace)
          person.z += person.vz * Math.min(dt, far / pace)
          turnTo(person, Math.atan2(person.vx, person.vz), dt)
        }
        // whoever dared to look goes back to the glass
        if (person.mood === 'watches') {
          const post = posts[person.k]
          person.vz = Math.abs(post.z - person.z) > 0.03 ? Math.sign(post.z - person.z) * 0.6 : 0
          person.z += person.vz * dt
        }
      }
    },
  }
}
