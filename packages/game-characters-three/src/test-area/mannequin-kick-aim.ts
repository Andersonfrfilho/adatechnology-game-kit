import { skeleton as pure } from '@adatechnology/game-characters'

/**
 * Where the player's kicks go (owner, 2026-12-22: "socos por região, chutes e todos golpes manuais"): as the punches (`mannequin-punch-aim.ts`), the aim picks the region of the body in reach among those the
 * kick takes (`pure.KICK_REGIONS`) when it is thrown, and the foot or the shin arrives on its skin with the standing foot where it is (`pure.createPlantedKick`). The posture of the contact is looked for in the
 * first frames of the kick, two tries a frame, before the leg leaves its clip: a region the leg does not get to from where the bodies stand gives way to the next nearest to the aim.
 */

/** A body as the aim needs it: its object is kept from frame to frame, `place` is where it stands now. */
type Standing = { readonly skeleton: pure.Skeleton; readonly posed: pure.PosedSkeleton; readonly place: { readonly x: number; readonly z: number; readonly yaw: number } }
type Frame = { x: number; y: number; z: number; yaw: number }
/** The kicker now, and the way it will face at the contact with the view turning its body to a given yaw (left out: that yaw). */
type Laid = Frame & { readonly facesFrom?: (yaw: number) => number }

/** What a try has to give to be taken at once, and at the end of the tries of its region: how far the foot stays from the skin, how deep the leg is in the body, how far the weight is past the standing foot (metres). */
const GOOD = { shortBy: 0.01, depth: 0.01, offBalance: 0.05 } as const
const FAIR = { shortBy: 0.025, depth: 0.012, offBalance: 0.1 } as const
/** The region under the aim is not given up while the foot gets as near its skin as a kick counts (metres): the others leave a margin to it. */
const AIMED_FAIR = { ...FAIR, shortBy: 0.03 } as const
/** A knee more bent than this at the contact (degrees) has no room to strike: the region is too near for that kick. */
const KNEE_MOST: Readonly<Record<pure.KickKind, number>> = { front: 112, side: 115, round: 135, sweep: 135, low: 135, stomp: 135 }
/** After this many regions of the trunk not reached the bodies are too near for the foot to get there: the legs. */
const TRUNK_REGIONS = 3
/** The tries of a frame: the region is known early, and the leg has the rest of its way to go there. */
const TRIES = 2
/** The side kick's heel goes in over the last of its way at least this fast (metres a second), from this far out of the skin (metres): straight at the point, the toes swept up the trunk. */
const THRUST_SPEED = 5
const THRUST_FROM = 0.15
/** Past this weight no region is looked for a second time: the leg needs the rest of its way to go there. */
const AGAIN_UNTIL = 0.5
/** The body kicked may go this much farther than it was as the posture was found before the leg stops going after it (metres). */
const FOLLOWED = 0.15
/** A kick turned into another goes on from the pose it had over this long (seconds). */
const CARRY = 0.12
/** A kick that comes in from its side is aimed from this far beside its hip (metres): the flank of the region, not its front. */
const BESIDE = 0.6
const EVERY_SIDE = 180
/** A body that lies is stepped off by the shortest way when that is shorter than this (metres); by a longer one the legs go over it, to one side. */
const OFF_NEAR = 0.15
/** Stepping in over a body that lies, the leg has this much more room (metres): drawn, the calf and the ankle go in between the points it is read at, 3.3 cm of the ankle in an arm. A stomp goes up over it anyway: with more room its other foot came down 4.2 cm in the body. */
const STEP_SPARE = 0.015
/** The skin of a part of a body lying down is looked for from this far outside it (metres), in at most this many steps. */
const FROM_AFAR = 0.5
/** Of a body getting up it is looked for from this near: its other limbs cross the way to that part, and the kick went after a hand that was gone by the contact (28 cm short). CHOSEN. */
const FROM_NEAR = 0.1
/** Past the place of that part by this much (metres) the way there went by the body. */
const PASSED_BY = 0.15
const TRACE_TURNS = 40
/** The skin the aim reads is open between the thighs under the pelvis: the foot at the groin stops where that gap is this narrow on each side (metres), at the front of both, not through it. */
const GROIN_GAP = 0.03
/** The skin of a shin that gives is followed this far over the foot that hit it (metres), looked for in at most this many steps. */
const CAME_MOST = 0.15
const CAME_TURNS = 12

export type KickThrow<B extends Standing> = {
  readonly kind: pure.KickKind
  readonly leg: 'L' | 'R'
  /** The kicker and its whole pose at the contact, as its clip has it. */
  readonly skeleton: pure.Skeleton
  readonly contactPose: Float64Array
  readonly body: B
  /** The eye and the way it looks (world). */
  readonly eye: ArrayLike<number>
  readonly look: ArrayLike<number>
  /** Where the kicker stands and the way its body faces at the contact. */
  readonly stands: Frame
  /** The kick this one was turned from (a second press): it goes on to the same region, once that one had found its own. */
  readonly from: KickLock<B> | null
  /** A kick at a body on the floor: the part it goes for, and a point inside it with the way it is come at from (world, unit), read every frame; the foot lands on the skin met on that way. */
  readonly lying?: { readonly region: pure.AimRegion; /** It is getting up. */ readonly rising: boolean; read(point: Float64Array, from: Float64Array): void }
  /** The aim goes for the groin and the rule lets it (`pure.aimsAtGroin`, `pure.mayGroinKick`): the pelvis comes first, and the foot goes to that zone of it. */
  readonly groin?: boolean
  /** The joints of the body as its reaction to the kick will have them drawn this frame (`dt` s from the last), into the posed skeleton given; false when nothing says so and they go on as they went. */
  readonly answering?: (dt: number, into: pure.PosedSkeleton) => boolean
}

export type KickLock<B extends Standing> = {
  readonly body: B
  readonly kind: pure.KickKind
  readonly leg: 'L' | 'R'
  /** The region it goes to: the one under the aim, or the nearest to it the leg gets to once that is known (`settled`). */
  readonly region: pure.AimRegion
  readonly settled: boolean
  /** It goes to the groin (`KickThrow.groin`): false once the leg does not get there and it goes to another region. */
  readonly groin: boolean
  /** Metres between the skin of the foot (or the shin) and the body's, after the last `lay`: negative pressed in. */
  readonly gap: number
  /**
   * Takes the kick to its region on `pose` (the kicker at `stands`), at `weight` of the way from the clip (1 at the contact), `toContact` seconds from it (negative past it). Answers how far short of
   * the skin the foot stops, metres.
   */
  lay(pose: Float64Array, stand: boolean | 'airborne', stands: Laid, weight: number, toContact: number, dt: number): number
  /** The body steps before the kick, no posture looked for yet: a kick turned from another goes on from the pose it had. */
  wait(pose: Float64Array, dt: number): void
  /** Before the contact, brings the leg that kicks out of the body, from where the step of the feet left it (`BlowStride.lay`). */
  free(pose: Float64Array, stand: boolean | 'airborne', stands: Frame): void
  /**
   * Past the contact, takes the body whose feet were laid on the floor since (`BlowStride.lay`) out of the one that falls by it; false before it. The feet are laid again. `over` (seconds of the frame): the blow has ended,
   * and the body it felled is still on its way down, or lies there; `aside` (world, unit): the way the
   * kicker steps off it, never gone against.
   */
  clear(pose: Float64Array, stand: boolean | 'airborne', stands: Frame, over?: number | null, aside?: { readonly x: number; readonly z: number } | null): boolean
  /** How far the body it felled, posed for this frame, has to go to be off the kicker as it was drawn (world, x and z, into `out`): the legs it comes down on turn it aside. False when it is clear of it, with `spare` metres more between the two. */
  fallenOff(out: Float64Array, spare?: number): boolean
  /** The body it felled as it will be drawn this frame, once `clear` was asked with the blow over. */
  readonly fallen: pure.BodySkin
}

const smoothstep = (x: number): number => x * x * (3 - 2 * x)
/** The slots of the root, the pelvis, the legs and the trunk: what a kick is thrown with. */
const WHOLE = new WeakMap<pure.Skeleton, readonly number[]>()
const wholeBodyOf = (skeleton: pure.Skeleton): readonly number[] => {
  let slots = WHOLE.get(skeleton)
  if (!slots) {
    slots = [0, 1, 2, ...skeleton.defs.flatMap((def, i) => (/^(pelvis|hip|knee|ankle|toes|lumbar|thoracic)/.test(def.id) ? Array.from({ length: skeleton.slotCount[i]! }, (_, k) => skeleton.slot[i]! + k) : []))]
    WHOLE.set(skeleton, slots)
  }
  return slots
}
const isTrunk = (region: pure.AimRegion): boolean => !/^(thigh|shin)/.test(region)

export type KickAim<B extends Standing> = {
  lock(thrown: KickThrow<B>): KickLock<B> | null
  /** The leg of `body` under the aim, for a sweep: the leg that sweeps is the one on its side. */
  legUnder(body: B, eye: ArrayLike<number>, look: ArrayLike<number>): 'L' | 'R'
  /** How deep the leg stood on would be in `body` at the contact of a kick thrown from `stands`, as its clip has it (metres), 0 with `spare` metres between the two. */
  stoodIn(thrown: Pick<KickThrow<B>, 'kind' | 'leg' | 'skeleton' | 'contactPose' | 'body' | 'stands'>, spare?: number): number
}

export const createKickAim = <B extends Standing>(): KickAim<B> => {
  const aim = pure.createRegionAim()
  const skin = pure.createBodySkin()
  const kicks = new WeakMap<pure.Skeleton, Map<string, pure.PlantedKick>>()
  const kickOf = (skeleton: pure.Skeleton, leg: 'L' | 'R', kind: pure.KickKind): pure.PlantedKick => {
    let made = kicks.get(skeleton)
    if (!made) kicks.set(skeleton, (made = new Map()))
    let kick = made.get(`${leg}${kind}`)
    if (!kick) made.set(`${leg}${kind}`, (kick = pure.createPlantedKick(skeleton, leg, kind)))
    return kick
  }
  const LOOK = [0, 0, 1]
  const origin = new Float64Array(3)
  const point = new Float64Array(3)
  const normal = new Float64Array(3)
  const met = { point: new Float64Array(3), normal: new Float64Array(3) }

  return {
    legUnder({ skeleton, posed, place }, eye, look) {
      aim.reset()
      const frame = { x: place.x, y: 0, z: place.z, yaw: place.yaw }
      return aim.pick([{ skeleton, posed, frame }], { eye, look, origin: eye, yaw: 0, opening: EVERY_SIDE, max: Infinity, regions: pure.KICK_REGIONS.sweep })!.region.endsWith('L') ? 'L' : 'R'
    },
    stoodIn({ kind, leg, skeleton, contactPose, body, stands }, spare) {
      const { x, z, yaw } = body.place
      skin.read({ skeleton: body.skeleton, posed: body.posed, frame: { x, y: 0, z, yaw } })
      return kickOf(skeleton, leg, kind).stoodIn(contactPose, skin, stands, spare)
    },
    lock({ kind, leg, skeleton, contactPose, body, eye, look, stands, from, lying, groin = false, answering }) {
      const taken = lying ? [lying.region] : pure.KICK_REGIONS[kind]
      if (taken.length === 0) return null
      const kick = kickOf(skeleton, leg, kind)
      const posed = pure.createPosedSkeleton(skeleton)
      pure.poseSkeleton(skeleton, contactPose, posed)
      const h = skeleton.index.get(`hip${leg}`)! * 3
      /** The kicking hip at the contact, moved to its side for a kick that comes from there: the kicker's frame. */
      const hip = [posed.position[h]! + (pure.kickFromSide(kind) ? (leg === 'L' ? BESIDE : -BESIDE) : 0), posed.position[h + 1]!, posed.position[h + 2]!] as const
      const frame: Frame = { x: 0, y: 0, z: 0, yaw: 0 }
      const seen: pure.AimBody = { skeleton: body.skeleton, posed: body.posed, frame }
      /** The body as it will be drawn this frame: it is posed after who kicks it, and one that falls goes 5 cm in a frame. Its joints go on as they went, or as its reaction takes them: one that begins to give goes 5 cm in its first frames, from standing still. */
      const falling = pure.createPosedSkeleton(body.skeleton)
      const was = new Float64Array(falling.position.length)
      /** The body's place `was` was read from. */
      const wasAt: Frame = { x: 0, y: 0, z: 0, yaw: 0 }
      const keepWas = (): void => {
        was.set(body.posed.position)
        Object.assign(wasAt, frame)
      }
      /** `was` from the place the body has now. One struck as it gets up goes back down from another place, turned (`fellAgainOf`), and is drawn where it was: read across the two places, its joints went nowhere near where they go. */
      const rebaseWas = (): void => {
        if (!lying || (wasAt.x === frame.x && wasAt.z === frame.z && wasAt.yaw === frame.yaw)) return
        const c = Math.cos(wasAt.yaw - frame.yaw), s = Math.sin(wasAt.yaw - frame.yaw)
        const cn = Math.cos(frame.yaw), sn = Math.sin(frame.yaw)
        const dx = wasAt.x - frame.x, dz = wasAt.z - frame.z
        for (let k = 0; k < was.length; k += 3) {
          const x = was[k]!, z = was[k + 2]!
          was[k] = dx * cn - dz * sn + x * c + z * s
          was[k + 2] = dx * sn + dz * cn - x * s + z * c
        }
      }
      const soon: pure.AimBody = { skeleton: body.skeleton, posed: falling, frame }
      /** The shin hit gives this frame: its skin comes over the foot that hit it, the knee going to the kicker. */
      let gives = false
      const readSoon = (dt: number): void => {
        // a shin gives over the foot that hit it. Higher up the foot is on its way back by then, and leaving for a guess of the give jerked it (17 cm in a frame)
        gives = region.startsWith('shin') && answering?.(dt, falling) === true
        if (gives) return
        const { position, orientation } = body.posed
        rebaseWas()
        falling.orientation.set(orientation)
        for (let k = 0; k < was.length; k++) falling.position[k] = 2 * position[k]! - was[k]!
      }
      const readBody = (): void => {
        frame.x = body.place.x
        frame.z = body.place.z
        frame.yaw = body.place.yaw
      }
      const originOn = (at: Frame): void => {
        const c = Math.cos(at.yaw), s = Math.sin(at.yaw)
        origin[0] = at.x + hip[0] * c + hip[2] * s
        origin[1] = at.y + hip[1]
        origin[2] = at.z - hip[0] * s + hip[2] * c
      }
      /** The point of `region` that faces the kick and the normal out of it, in the kicker's frame at `at`. */
      const readPoint = (region: pure.AimRegion, at: Frame): void => {
        originOn(at)
        aim.reset()
        if (kind === 'sweep') {
          skin.read(seen)
          pure.sweptPointOf(seen, skin, region.endsWith('L') ? 'L' : 'R', origin, met.point, met.normal)
        }
        const atGroin = groin && region === 'pelvis'
        if (lying || atGroin) {
          skin.read(seen)
          const readPlace = (): void => (lying ? lying.read(met.point, met.normal) : pure.groinPointOf(seen, met.point, met.normal))
          readPlace()
          const from = lying?.rising ? FROM_NEAR : FROM_AFAR
          for (let c = 0; c < 3; c++) met.point[c] = met.point[c]! + met.normal[c]! * from
          let left = from + PASSED_BY
          for (let turn = 0; turn < TRACE_TURNS; turn++) {
            const d = skin.distance(met.point[0]!, met.point[1]!, met.point[2]!)
            if (d < (atGroin ? GROIN_GAP : 1e-3)) break
            // the region of a body getting up is not there yet, and nothing else of it is on the way: the place it will have (the way to the groin goes on between the legs)
            if (d > left) {
              readPlace()
              break
            }
            left -= d
            for (let c = 0; c < 3; c++) met.point[c] = met.point[c]! - met.normal[c]! * d
          }
        }
        const found = lying || atGroin || kind === 'sweep' ? met : aim.pick([seen], { eye: origin, look: LOOK, origin, yaw: 0, opening: EVERY_SIDE, max: Infinity, regions: [region] })!
        const c = Math.cos(at.yaw), s = Math.sin(at.yaw)
        const dx = found.point[0]! - at.x, dz = found.point[2]! - at.z
        point[0] = dx * c - dz * s
        point[1] = found.point[1]! - at.y
        point[2] = dx * s + dz * c
        normal[0] = found.normal[0]! * c - found.normal[2]! * s
        normal[1] = found.normal[1]!
        normal[2] = found.normal[0]! * s + found.normal[2]! * c
      }
      // the regions the kick takes, the nearest to the aim first
      readBody()
      originOn(stands)
      const regions: pure.AimRegion[] = []
      let left = [...taken]
      while (left.length > 0) {
        aim.reset()
        const { region } = aim.pick([seen], { eye, look, origin, yaw: stands.yaw, opening: EVERY_SIDE, max: Infinity, regions: left })!
        regions.push(region)
        left = left.filter((entry) => entry !== region)
      }
      if (kind === 'sweep') {
        // a leg sweeps in from its side: it meets the leg across from it, the other is behind that one
        const c = Math.cos(stands.yaw - frame.yaw), s = Math.sin(stands.yaw - frame.yaw)
        const outward = (region: pure.AimRegion): number => {
          const j = body.skeleton.index.get(region.endsWith('L') ? 'kneeL' : 'kneeR')! * 3
          return (body.posed.position[j]! * c - body.posed.position[j + 2]! * s) * (leg === 'L' ? 1 : -1)
        }
        regions.sort((a, b) => outward(b) - outward(a))
        regions.length = 1
      }
      if (groin) regions.sort((a, b) => Number(b === 'pelvis') - Number(a === 'pelvis'))
      if (from?.settled) regions.sort((a, b) => Number(b === from.region) - Number(a === from.region))

      let tried = 0
      let way = 0
      let missedTrunk = 0
      /** None of the regions was got to near the clip's posture: they are looked for farther from it too, as the one under the aim is. */
      let again = false
      let region = regions[0]!
      let settled = false
      /** The least bad try so far, of the region being tried and of all: what it costs, and the region it is of. */
      let bestHere = Infinity
      let fairHere = false
      let best = Infinity
      let bestRegion = region
      let gap = Infinity
      /** The weight of the moment the posture was found: the leg leaves the clip from there. */
      let since = 0
      let weightBefore = 0
      const plannedAt = new Float64Array(3)
      /** The point the leg goes to and its normal, the kicker's frame: the body's until the contact, left there after it. */
      const held = new Float64Array(3)
      const heldNormal = new Float64Array(3)
      const carried = from ? pure.createPose(skeleton) : null
      let carryFor = 0
      let carryAt = 0
      let carrying = false
      const lastPose = pure.createPose(skeleton)
      let laid = false
      let touched = false
      let passed = false

      const beginCarry = (pose: Float64Array, toContact: number): void => {
        if (!carried || !from || carrying) return
        carrying = true
        const before = lastPoseOf.get(from)
        carryFor = before ? Math.max(1e-3, Math.min(CARRY, toContact * 0.8)) : 0
        if (before) for (let k = 0; k < pose.length; k++) carried[k] = before[k]! - pose[k]!
      }
      const carryOn = (pose: Float64Array, dt: number): void => {
        if (!carried || carryAt >= carryFor) return
        carryAt += dt
        const share = 1 - smoothstep(Math.min(1, carryAt / carryFor))
        for (let k = 0; k < pose.length; k++) pose[k] = pose[k]! + carried[k]! * share
      }
      const settle = (chosen: pure.AimRegion, weight: number): void => {
        region = chosen
        settled = true
        since = weight
      }
      /** One try more; the posture kept is the best one of the region tried, or of all of them at the end. */
      const tryOne = (at: Laid, weight: number): void => {
        const candidate = regions[tried]!
        // as it will stand once turned to the body
        const turned = { ...at, yaw: kind === 'side' && at.facesFrom ? at.facesFrom(stands.yaw) : stands.yaw }
        readPoint(candidate, turned)
        const plan = kick.attempt(way, point, normal, skin, turned)
        const cost = plan.shortBy + plan.depth + plan.offBalance * 0.3
        const enough = tried === 0 ? AIMED_FAIR : FAIR
        const fits = (within: typeof GOOD | typeof FAIR | typeof AIMED_FAIR): boolean => plan.shortBy <= within.shortBy && plan.depth <= within.depth && plan.offBalance <= within.offBalance && plan.knee <= KNEE_MOST[kind]
        if (cost < bestHere && (!fairHere || fits(enough))) {
          bestHere = cost
          fairHere = fits(enough)
          if (fairHere || cost < best) {
            best = cost
            bestRegion = candidate
            kick.keep()
            plannedAt.set(point)
          }
        }
        if (fits(GOOD) && bestRegion === candidate) return settle(candidate, weight)
        // the region under the aim is looked for farther from the clip's posture too, before it gives way to the next one
        way++
        // the next part of the leg only when the one before it does not get there (`pure.KICK_SURFACES`)
        const surfaces = pure.KICK_SURFACES[kind].length
        const sameSurface = way % 2 === 1 || surfaces === 1
        if (way < (again || (tried === 0 && regions.length > 1) ? kick.farther : kick.attempts) && (sameSurface || !fairHere)) return
        if (fairHere) return settle(candidate, weight)
        way = again ? kick.attempts : 0
        bestHere = Infinity
        if (isTrunk(candidate)) missedTrunk++
        do tried++
        while (tried < regions.length && missedTrunk >= TRUNK_REGIONS && isTrunk(regions[tried]!))
        if (tried >= regions.length && kind === 'side' && !again && regions.length > 1 && weight < AGAIN_UNTIL) {
          again = true
          tried = 1
          way = kick.attempts
          missedTrunk = 0
          region = regions[1]!
          return
        }
        if (tried >= regions.length) settle(bestRegion, weight)
        else region = regions[tried]!
      }
      /** How far the skin hit has come along the normal of the contact since (metres): from the point struck out to where the skin is now. */
      const cameOver = (at: Frame): number => {
        const c = Math.cos(at.yaw), s = Math.sin(at.yaw)
        let out = 0
        for (let turn = 0; turn < CAME_TURNS && out < CAME_MOST; turn++) {
          const [x, y, z] = [0, 1, 2].map((k) => held[k]! + heldNormal[k]! * out) as [number, number, number]
          const d = skin.distance(at.x + x * c + z * s, at.y + y, at.z - x * s + z * c)
          if (d > -1e-3) break
          out -= d
        }
        return Math.min(CAME_MOST, out)
      }
      let landed = false
      const keepOut = (pose: Float64Array, stand: boolean | 'airborne', at: Frame, over = false, spare = 0): boolean => {
        const c = Math.cos(at.yaw), s = Math.sin(at.yaw)
        const dx = at.x - frame.x, dz = at.z - frame.z
        const far = Math.hypot(dx, dz) || 1
        return kick.keepTrunkOut(pose, stand, skin, at, (dx * c - dz * s) / far, (dx * s + dz * c) / far, over ? 'over' : landed, spare, made.groin)
      }
      /** The kicker as it was drawn since the contact: its pose, which the body goes on changing until then, and where it stood. */
      let drawn: { readonly pose: Float64Array; readonly stand: boolean | 'airborne'; readonly at: Frame } | null = null
      const drawnPose = pure.createPose(skeleton)
      const made: KickLock<B> = {
        body,
        kind,
        leg,
        fallen: skin,
        get region() {
          return region
        },
        get settled() {
          return settled
        },
        get groin() {
          return groin && region === 'pelvis'
        },
        get gap() {
          return gap
        },
        wait(pose, dt) {
          beginCarry(pose, CARRY / 0.8)
          carryOn(pose, dt)
        },
        free(pose, stand, at) {
          if (landed || touched) return
          if (!laid) {
            // the step that comes before the kick: the leg goes over the body with the feet, no posture laid yet
            readBody()
            skin.read(seen)
          }
          kick.stayOut(pose, stand, skin, at, kind === 'low' && !laid ? STEP_SPARE : 0)
        },
        clear(pose, stand, at, over = null, aside = null) {
          if (!landed) return false
          if (over !== null) {
            readBody()
            readSoon(over)
            keepWas()
            skin.read(soon)
          }
          const [x, z] = [pose[0]!, pose[2]!]
          // a leg the body came to rest against is off it by a hand's breadth, not by the way over the whole of it
          const near = aside !== null && keepOut(pose, stand, at, true) && Math.hypot(pose[0]! - x, pose[2]! - z) < OFF_NEAR
          if (aside && !near) {
            pose[0] = x
            pose[2] = z
            const c = Math.cos(at.yaw), s = Math.sin(at.yaw)
            kick.keepTrunkOut(pose, stand, skin, at, aside.x * c - aside.z * s, aside.x * s + aside.z * c, 'aside', 0, made.groin)
          } else if (!aside) keepOut(pose, stand, at, over !== null)
          drawn = { pose, stand, at }
          return true
        },
        fallenOff(out, spare = 0) {
          if (!drawn) return false
          const { pose, stand, at } = drawn
          readBody()
          skin.read(seen)
          drawnPose.set(pose)
          const c = Math.cos(at.yaw), s = Math.sin(at.yaw)
          const found = keepOut(drawnPose, stand, at, true, spare)
          const x = pose[0]! - drawnPose[0]!, z = pose[2]! - drawnPose[2]!
          out[0] = x * c + z * s
          out[1] = z * c - x * s
          if (!found) {
            // no way out within reach: it goes on away from who felled it. Turned back over the legs for one frame, it came down on them (4 cm in a knee)
            const ax = frame.x - at.x, az = frame.z - at.z
            const back = Math.min(0, (out[0]! * ax + out[1]! * az) / (ax * ax + az * az || 1))
            out[0] = out[0]! - 2 * back * ax
            out[1] = out[1]! - 2 * back * az
          }
          return x !== 0 || z !== 0
        },
        lay(pose, stand, at, weight, toContact, dt) {
          readBody()
          // the frame the contact falls in is drawn as the contact itself, not as the leg already on its way back
          if (toContact < 0 && !touched) {
            touched = true
            for (const slot of wholeBodyOf(skeleton)) pose[slot] = contactPose[slot]!
            weight = 1
          }
          if (!laid) kick.begin(contactPose)
          beginCarry(pose, toContact)
          laid = true
          // (at one getting up, the frame of the contact still goes to it: let go there, the leg's own way out of the body took the foot 10 cm off in that frame, and the blow was judged from there)
          const contact = lying?.rising === true && toContact < 0 && !passed
          if (toContact < 0) passed = true
          const landing = toContact >= 0 || contact
          // a body still turning to its target goes for the point as it will have it once it faces it
          const lands = landing && kind === 'side' && at.facesFrom ? { ...at, yaw: at.facesFrom(at.yaw) } : at
          if (!settled && landing) {
            skin.read(seen)
            for (let k = 0; k < TRIES && !settled; k++) tryOne(at, weight)
            if (!settled && toContact <= dt) settle(bestRegion, weight)
          }
          // rising from the weight it had when the posture was found, so the leg leaves its clip from there; back from the contact with the clip's own
          const rising = landing && weight >= weightBefore
          const w = !settled ? 0 : rising ? Math.max(0, Math.min(1, (weight - since) / Math.max(1e-6, 1 - since))) : weight
          if (!landing) readSoon(dt)
          keepWas()
          skin.read(landing ? seen : soon)
          if (settled && landing) {
            readPoint(region, lands)
            // a body that steps away is not run after (one getting up goes nowhere)
            const away = Math.hypot(point[0]!, point[2]!) - Math.hypot(plannedAt[0]!, plannedAt[2]!) - FOLLOWED
            if (away > 0 && !lying) {
              const flat = Math.hypot(point[0]!, point[2]!)
              point[0] = point[0]! * (1 - away / flat)
              point[2] = point[2]! * (1 - away / flat)
            }
            held.set(point)
            heldNormal.set(normal)
          }
          const out = !landing ? (gives ? cameOver(at) : 0) : kind === 'side' ? Math.min(THRUST_FROM, THRUST_SPEED * toContact) : 0
          const short = kick.lay(pose, stand, held, heldNormal, skin, at, w, landing, lands, out)
          weightBefore = weight
          carryOn(pose, dt)
          // no room behind to step back to: the kick is short, the trunk stays out
          landed = !landing
          if (landing) keepOut(pose, stand, at)
          const c = Math.cos(at.yaw), s = Math.sin(at.yaw)
          lastPose.set(pose)
          lastPoseOf.set(made, lastPose)
          // what is between the skins, wherever the foot is
          pure.poseSkeleton(skeleton, pose, posed, stand)
          kick.strikingAt(posed, point)
          gap = skin.distance(at.x + point[0]! * c + point[2]! * s, at.y + point[1]!, at.z - point[0]! * s + point[2]! * c) - kick.radius
          if (lying?.rising) {
            // one getting up moves under the foot, and its toes may be what gets there: they are the foot too
            const t = skeleton.index.get(`toes${leg}`)! * 3
            const [x, y, z] = [posed.position[t]!, posed.position[t + 1]!, posed.position[t + 2]!]
            gap = Math.min(gap, skin.distance(at.x + x * c + z * s, at.y + y, at.z - x * s + z * c) - skeleton.reference[t + 1]!)
          }
          return short
        },
      }
      return made
    },
  }
}
/** The pose each kick laid last: what a kick turned into another goes on from. */
const lastPoseOf = new WeakMap<object, Float64Array>()
