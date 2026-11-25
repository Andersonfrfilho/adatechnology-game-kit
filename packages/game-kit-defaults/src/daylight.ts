import type * as THREE_NS from 'three'

/** The light of an overcast sky and of the night, as a share of the clear day's (the host's lights are the clear day's). */
export const MIN_SUN_SHARE = 0.08

/** The lights of a scene that follow the daylight a host reports (a 0..1 share of the clear day's): for a page whose weather lives elsewhere (the test room's weather module writes the environment bus, not the sun). */
export function followDaylight({ sun, ambient, daylight }: { readonly sun: THREE_NS.DirectionalLight; readonly ambient: THREE_NS.HemisphereLight; readonly daylight: () => number }): { update(): void } {
  const [sunDay, ambientDay] = [sun.intensity, ambient.intensity]
  return {
    update() {
      const share = Math.max(MIN_SUN_SHARE, Math.min(1, daylight()))
      sun.intensity = sunDay * share
      ambient.intensity = ambientDay * share
    },
  }
}
