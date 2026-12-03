---
'@adatechnology/game-floorplan-three': minor
'@adatechnology/game-test-room': patch
---

The hole a blast knocks in a wall is painted once per wall, before the next frame is drawn, instead of once per event inside the world's `explode`. An RPG-7 round at the room's target wall used to repaint the wall about forty times in the blast's own call (110 to 130 ms on CPU, measured without GPU); now the wall is painted once at the next flush, and the paint itself is about three times cheaper (18 to 30 ms for that hole, 5 to 9 ms for an M79 grenade's).

- New `BreachViewOptions.holePaint` (and `breachHolePaint` on the house options), type `BreachHolePaint`: `'flush'` (default) paints each changed wall once at the next `flush`, the paint queue's `run`, or a read of the view (`standing`, `statistics`, a decal's `cutAt`/`behind`); `'event'` paints on every event, as before, and is the reference the tests compare against.
- Until it is painted the wall is drawn as it was, and its collision (`standing`, the follower's `blocks`) is that drawing: nothing is drawn open that stops a body, and nothing stops a body that is drawn open.
- The paint draws the same bricks, cut and lumps byte for byte: the faster paint skips texels already cut, reads the ragged-edge noise only on the rim, and finds the holes near each brick through a grid instead of testing every hole.
- In a frame budget the walls whose hole changed go first, one wall per unit.
- game-test-room: the followers are also updated in the `present` phase, so a blast fired after their update in the simulation (from a module's frame) is painted before the frame is drawn.
