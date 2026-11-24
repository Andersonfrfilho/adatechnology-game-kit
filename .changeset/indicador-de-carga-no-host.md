---
'@adatechnology/game-kit-defaults': minor
'@adatechnology/game-test-room': patch
---

The loading indicator (`createLoading`, `KitLoading`, `loadingMarkup`, `LOADING_CSS`, `nextPaint`) moves to `@adatechnology/game-kit-defaults/world`, next to `createKitWorld`: a game shows the same card as the test room while it assembles its world. While a task is open the covered container has `aria-busy="true"`. The test room uses it from there and re-exports it under its old names (`RoomLoading`), with no change in behaviour.
