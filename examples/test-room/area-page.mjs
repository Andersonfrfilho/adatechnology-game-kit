// @ts-check
// The bare room page (base/test-room.html) and the area pages built over it (examples/<lib>-test-area/dist/sala-*.html).
//
// The room's physics is Jolt (`window.__roomPhysics`, made by the Jolt boot of build.mjs), and Jolt's wasm loads asynchronously: the room cannot be made
// in the first synchronous script of the page anymore. So the bare room carries its bundle as inert text, and its boot script loads Jolt, runs the room
// bundle (which sets `window.__testRoom`) and then runs, in document order, every area script appended with `withArea` (inert text as well). An area's
// boot expression still reads `window.__testRoom` as a room that exists. `window.__testRoomReady` is the promise of that room once its shaders are
// warm (`window.__testRoomWarm`), for a page that drives its own loading screen (the floorplan area) and for the checks that photograph it.

/** The attribute that marks an area script of the bare room: the boot runs these after the room exists. */
export const AREA_SCRIPT_ATTRIBUTE = 'data-room-area'
/** The loading screen of an area page, and the inert markup of it the bare room carries (`build.mjs`), which `withArea` puts on the page. */
export const AREA_SCREEN_ID = 'area-boot'
const SCREEN_OPEN = '<template id="area-screen">'
const SCREEN_CLOSE = '</template>'
/** The bare room's copy of the loading screen (`loadingMarkup` of game-kit-defaults): drawn only by a page that has an area. */
export const areaScreen = (/** @type {string} */ markup) => `${SCREEN_OPEN}${markup}${SCREEN_CLOSE}`

/**
 * The boot script of the bare room: waits for the document (the area scripts come after this one), loads Jolt, runs the room bundle, then the area scripts.
 * An area page starts with the kit's loading screen over it (`withArea`): the page paints between the steps and says which one runs, and the screen goes only when the room draws: its shaders
 * linked, what the area still makes done (`window.__areaReady`, a promise an area may set) and a frame of it painted (owner, 2026-12-23: the page stood black for seconds and looked stuck).
 * A failure is thrown into `window.__testRoomError`, the screen and the console, so a check that waits for its report sees why it never came.
 */
export const BARE_ROOM_BOOT = `(function () {
  var english = /[?&]lang=en(&|$)/.test(location.search)
  var parsed = document.readyState === 'loading' ? new Promise(function (resolve) { document.addEventListener('DOMContentLoaded', resolve, { once: true }) }) : Promise.resolve()
  var run = function (source) {
    var script = document.createElement('script')
    script.textContent = source
    document.body.appendChild(script)
  }
  var screen = function () { return document.getElementById('${AREA_SCREEN_ID}') }
  var say = function (portuguese, inEnglish) {
    var step = screen() && screen().querySelector('.tr-loading-step')
    if (step) step.textContent = english ? inEnglish : portuguese
    return step
  }
  // a page with no loading screen boots as it always did, with no wait between the steps
  var paint = function () {
    return screen() ? new Promise(function (resolve) {
      var done = false
      var finish = function () { if (!done) { done = true; resolve() } }
      requestAnimationFrame(function () { setTimeout(finish, 0) })
      setTimeout(finish, 100)
    }) : undefined
  }
  window.__testRoomReady = parsed.then(function () {
    if (english && screen()) screen().querySelector('.tr-loading-label').textContent = 'Loading the room…'
    say('Carregando a física…', 'Loading the physics…')
    return paint()
  }).then(function () {
    return window.__joltBoot()
  }).then(function () {
    say('Montando a sala…', 'Building the room…')
    return paint()
  }).then(function () {
    run(document.getElementById('room-bundle').textContent)
    if (!window.__testRoom) throw new Error('the room bundle did not make window.__testRoom')
    say('Montando o conteúdo da sala…', 'Building what is in the room…')
    return paint()
  }).then(function () {
    var areas = document.querySelectorAll('script[type="text/plain"][${AREA_SCRIPT_ATTRIBUTE}]')
    for (var i = 0; i < areas.length; i++) run(areas[i].textContent)
    say('Preparando a imagem…', 'Preparing the picture…')
    return paint()
  }).then(function () {
    // the shaders of the room and of the areas are linked over several tasks, and nothing is drawn meanwhile (game-kit-defaults' render): a check that
    // photographs the room waits for __testRoomWarm, or its first picture is the last frame drawn before the warm-up (an empty floor)
    var room = window.__testRoom
    return Promise.resolve(typeof room.warmUpAsync === 'function' ? room.warmUpAsync() : undefined).then(function () {
      window.__testRoomWarm = true
      if (screen()) Promise.resolve(window.__areaReady).then(paint).then(paint).then(function () { screen().remove() }, failed)
      return room
    })
  }).catch(failed)
  function failed(error) {
    window.__testRoomError = String(error && error.message ? error.message : error)
    var step = say('Falha ao carregar: ' + window.__testRoomError, 'Loading failed: ' + window.__testRoomError)
    if (step) step.style.color = '#ff8a80'
    console.error('test room: ' + window.__testRoomError)
    throw error
  }
})()`

/** Script text inlined in a page: no `</script>` inside it. */
const safe = (/** @type {string} */ s) => s.replace(/<\/(script)/gi, '<\\/$1')

/**
 * The bare room page with an area loaded: `bundle` (the area's IIFE) and `boot` (the expression that loads it into `window.__testRoom`) ride as an
 * area script, which the bare room's boot runs once the room exists.
 * @param {string} roomPage the bare room page (base/test-room.html)
 * @param {string} bundle the area's bundle
 * @param {string} boot the expression that loads the area into the room
 * @returns {string} the area page
 */
export function withArea(roomPage, bundle, boot) {
  if (!roomPage.includes('id="room-bundle"') || !roomPage.includes('__testRoomReady')) throw new Error('the room page is not the bare room of examples/test-room (base/test-room.html): build examples/test-room again')
  const at = roomPage.lastIndexOf('</body>')
  if (at < 0) throw new Error('the room page has no </body>')
  const from = roomPage.indexOf(SCREEN_OPEN)
  const to = roomPage.indexOf(SCREEN_CLOSE, from)
  if (from < 0 || to < 0) throw new Error('the room page has no loading screen (area-screen): build examples/test-room again')
  const head = `${roomPage.slice(0, from)}${roomPage.slice(from + SCREEN_OPEN.length, to)}${roomPage.slice(to + SCREEN_CLOSE.length, at)}`
  return `${head}<script type="text/plain" ${AREA_SCRIPT_ATTRIBUTE}>${safe(bundle)}\n${boot}</script>\n${roomPage.slice(at)}`
}
