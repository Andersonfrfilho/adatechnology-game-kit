import type { GunnerGun, GunnerGuns } from './mannequin-gunner'

export type GunRequest = Parameters<GunnerGuns['create']>[0]
/** Guns made before they are put on the body, one a frame: a body dressed with two or three of them does not make them all in the frame it is dressed in. */
export type GunsAhead = GunnerGuns & {
  /** Has these made, one a `step`, does each of `also` in a step of its own, and then does `then`; asked again before that, the new ones take the place of the old. */
  ahead(requests: readonly GunRequest[], then: () => void, also?: readonly (() => void)[]): void
  /** One frame of it. */
  step(): void
  /** What was made and never asked for is given back. */
  drop(): void
}

const keyOf = ({ THREE: _, ...request }: GunRequest): string => JSON.stringify(Object.entries(request).filter(([, value]) => value !== undefined).sort(([a], [b]) => (a < b ? -1 : 1)))

export const createGunsAhead = (guns: GunnerGuns): GunsAhead => {
  const made = new Map<string, GunnerGun>()
  let waits: { readonly left: GunRequest[]; readonly also: (() => void)[]; readonly then: () => void } | null = null
  const drop = (): void => {
    waits = null
    for (const gun of made.values()) gun.dispose()
    made.clear()
  }
  return {
    ...guns,
    create(request) {
      const key = keyOf(request), ready = made.get(key)
      if (!ready) return guns.create(request)
      made.delete(key)
      return ready
    },
    ahead(requests, then, also = []) {
      drop()
      waits = { left: [...requests], also: [...also], then }
    },
    step() {
      if (!waits) return
      const request = waits.left.shift()
      if (request) {
        const gun = guns.create(request)
        if (gun) made.set(keyOf(request), gun)
        return
      }
      const more = waits.also.shift()
      if (more) return more()
      const { then } = waits
      waits = null
      then()
      drop()
    },
    drop,
  }
}
