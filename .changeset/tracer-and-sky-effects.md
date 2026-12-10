---
'@adatechnology/game-vfx': minor
'@adatechnology/game-vfx-three': patch
'@adatechnology/game-test-room': patch
---

`tracer` emitter: a burning tracer is a hot point with a steady light riding on its round for `values.life` seconds, never under 0.01 rad of the view (`Glow.minAngle`).
`smoke_trail` puffs grow with the spacing so the trail stays a line down a long flight. The effect shaders hold what lies past the far plane on it, so a burst or a
tracer in the sky is drawn past the view distance. The test room lights the AT4 round's tracer from the launch.
