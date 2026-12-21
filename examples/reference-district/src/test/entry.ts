import * as THREE from 'three'

import scriptsJson from '../../data/recorte-1.scripts.json'
import stressJson from '../../data/recorte-1.stress.json'
import { startDistrictSession } from '../game/session'
import { startBattle } from './battle'
import type { BattleRun } from './battle'
import { BATTLE_PLAN, battleOptionsOf } from './battle-plan'
import { createProbe } from './probe'
import type { DistrictProbe } from './probe'
import { districtOptionsOf, parsePageChoice } from './scenario'
import { parseScripts } from './scripts'
import { parseStressPlan, stressOptionsOf } from './stress'

declare global {
  interface Window {
    /** Set when the district is up: the hook the browser checks read. */
    __district?: DistrictProbe
    /** Set when it could not come up: the message. */
    __districtError?: string
    /** The battle running on `?cena=batalha` (it starts by itself with the page: played, or scripted with `&roteiro=1`). */
    __battle?: BattleRun
  }
}

/** The id of the static loading screen build.mjs writes into the page. */
const BOOT_SCREEN_ID = 'boot'

const container = document.getElementById('app')
if (!container) throw new Error('the page has no #app')
const choice = parsePageChoice(location.search)
const scripts = parseScripts(scriptsJson)
const stressPlan = choice.isStress ? parseStressPlan(stressJson, choice.stressCase) : undefined
const sceneOptions = stressPlan ? stressOptionsOf(stressPlan) : choice.isBattle ? battleOptionsOf(BATTLE_PLAN) : undefined
const started = startDistrictSession(THREE, districtOptionsOf({ scripts, choice, container, ...(sceneOptions ? { stress: sceneOptions } : {}) }), {
  onStart: (district) => {
    window.__district = createProbe(district, choice, scripts, stressPlan)
    // the battle starts with the page, no console needed; the stress scene starts it with its measure (`startStress`), so the measure sees it from its first second
    window.__battle?.dispose()
    // `?cena=batalha` is played; `&roteiro=1` runs the scripted player and camera (the prints)
    window.__battle = choice.isBattle && !choice.isStress ? startBattle(district, BATTLE_PLAN, { scripted: choice.isScripted }) : undefined
  },
})
// the page's first screen is static markup (build.mjs) drawn before this bundle ran; startDistrict has drawn the live card in its first line, so the markup goes
document.getElementById(BOOT_SCREEN_ID)?.remove()
started
  .catch((error: unknown) => {
    window.__districtError = error instanceof Error ? `${error.message}\n${error.stack ?? ''}` : String(error)
    console.error(window.__districtError)
  })
