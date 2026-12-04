import { afterEach, describe, it } from 'vitest'
import { airPartIds, checkAirProxy } from './helpers/air-proxy'

afterEach(() => new Promise((resolve) => setImmediate(resolve)))

describe('smoke against the proxy of a burnt vehicle, on the whole fleet', () => {
  it.each(airPartIds(2))('%s: the proxy holds what is drawn; smoke stops outside it, never reads the drawn surface; sparks pass', (id) => checkAirProxy(id), 120000)
})
