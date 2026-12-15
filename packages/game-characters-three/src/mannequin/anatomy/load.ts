import type { LoadedAnatomy } from './build'

/** Bytes of a base64 string (once per page: the asset's data is shared by every body). */
const decodeBase64 = (text: string): Uint8Array => {
  const binary = atob(text)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return bytes
}

let loading: Promise<LoadedAnatomy> | undefined
let loaded: LoadedAnatomy | undefined

/**
 * The anatomy asset, loaded the first time a level needs it (a separate chunk for a bundler that splits: nothing of it is fetched, parsed or decoded before a body shows its
 * anatomy) and kept for the page: it is data, the same for every body; each body's pieces are its own and go with the body.
 */
export const loadAnatomy = (): Promise<LoadedAnatomy> => {
  loading ??= import('./asset.generated').then(({ ANATOMY_ASSET, ANATOMY_DATA }) => {
    loaded = { asset: ANATOMY_ASSET, data: decodeBase64(ANATOMY_DATA) }
    return loaded
  })
  return loading
}

/** The asset if it has already loaded (a level shown after `preloadAnatomy` is built at once). */
export const loadedAnatomy = (): LoadedAnatomy | undefined => loaded

/** Loads the anatomy asset now (a loading screen, a bench), so a body that shows a level of it builds it at once instead of after the load. */
export const preloadAnatomy = async (): Promise<void> => {
  await loadAnatomy()
}

let organsLoading: Promise<LoadedAnatomy> | undefined

/** Organ geometry uses the same reference groups as the skeleton asset. */
export const loadOrgans = (): Promise<LoadedAnatomy> => {
  organsLoading ??= Promise.all([loadAnatomy(), import('./organs.generated')]).then(([skeleton, organs]) => ({
    asset: { ...organs.ANATOMY_ASSET, groups: skeleton.asset.groups },
    data: decodeBase64(organs.ANATOMY_DATA),
  }))
  return organsLoading
}
