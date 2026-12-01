# cleanup-check

CI check of the kit's memory rule (CLAUDE.md §8, `specs/regras/08-memoria.md`): every catalogue item of every testing module of the SDK leaves nothing behind.

`pnpm --filter @adatechnology/cleanup-check-tool test` reads `packages/*/package.json`, imports the `./testing` entry of each package that has one (its built
`dist`, so run `pnpm build` first), calls every `create…TestModule` with no options, loads the module into a test room (Jolt physics, stub renderer: no GPU) and,
for every item of `module.items()`, spawns it, runs 30 frames and clears the room twice. What the second cycle leaves fails the test: a geometry, material
or texture it brought that is not disposed and not drawn by the scene, a body left in the physics world, a node left in the scene. The first cycle is free
to make what is made once and kept (a cache, a pool, the module's bench).

A factory that cannot be built or loaded with no options is listed in `NEEDS_OPTIONS` (a list that only shrinks); any other that throws fails the test.

## Frame cost at rest (`tests/frame-cost.test.ts`)

The same modules and items, each spawned alone in the room and left to settle, then measured (CLAUDE.md §15: no allocation per frame, a frame loop walks only
what is awake): the heap bytes the item adds to the empty room's frame, and the work it asks for, counted, not timed: rays into three.js meshes
(`Mesh.raycast`), triangles a ray tested (`Ray.intersectTriangle`), queries to the physics world (rays, casts, overlaps, contacts) and rays of the
destruction world. The clock the frame's budgets read and `Math.random` are fixed, and the bytes are the middle frame of the cheapest of three windows, so
the numbers move with the code and not with the machine.

An item never measured must rest for free: no ray, no triangle, no query, under 4 KB a frame (an item moved by up to 1.5 KB over 4 runs of the whole
catalogue). The items that cost something now are in `tests/frame-cost.json` with what they cost (the KB per Node major, the work for all): a list whose
numbers only go down. The counts are judged on any Node and in CI. The KB are logged in every run but judged only when `FRAME_COST_KB=1` asks (the daily run or by hand), and only on a Node they were recorded on (22): the same item moved from 3 to 30 KB between runs of the whole catalogue, so in CI they would fail on what ran before, not on the code. Costing more fails with the item's
name; costing less is logged so the number is lowered. `FRAME_COST_RECORD=1 pnpm --filter @adatechnology/cleanup-check-tool test` writes the file from the run.
