import { describe, expect, it } from 'vitest'
import * as THREE from 'three'

import { createTestRoom } from '../src'
import { demoItems } from './fixtures/demo-items'
import { stubRenderer } from './helpers'
import { roomPhysics } from './support/room-physics'

/**
 * A name cut with `overflow: hidden` (a scroller of its own) or a sign that stands out of its button over the masked picture beside it each take a layer of the browser's: 251 of them over a
 * full screen canvas took a shot from 60 to 2 frames a second (2026-12-23). With every button cut by `clip` there are 16.
 */
describe('the catalogue over the picture', () => {
  it('keeps every button and name inside its own box without making a scroller of it', () => {
    const container = document.createElement('div')
    document.body.appendChild(container)
    const room = createTestRoom({ physics: roomPhysics(), THREE, container, locale: 'en', catalog: demoItems('en'), renderer: stubRenderer(), ui: true })
    const css = [...document.querySelectorAll('style')].map((style) => style.textContent).join('\n')
    const rules = [...css.matchAll(/([^{}]*)\{([^{}]*)\}/g)].filter(([, selector]) => /\.tr-item\b/.test(selector!)).map(([rule]) => rule.trim())
    expect(rules.some((rule) => rule.includes('overflow:clip'))).toBe(true)
    expect(css).toMatch(/\.tr-btn,[^{]*\{[^}]*overflow:clip/)
    expect(rules.filter((rule) => /overflow(-[xy])?:\s*(hidden|auto|scroll)/.test(rule))).toEqual([])
    room.dispose()
  })
})
