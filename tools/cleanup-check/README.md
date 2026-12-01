# cleanup-check

CI check of the kit's memory rule (CLAUDE.md §8, `specs/regras/08-memoria.md`): every catalogue item of every testing module of the SDK leaves nothing behind.

`pnpm --filter @adatechnology/cleanup-check-tool test` reads `packages/*/package.json`, imports the `./testing` entry of each package that has one (its built
`dist`, so run `pnpm build` first), calls every `create…TestModule` with no options, loads the module into a test room (Jolt physics, stub renderer: no GPU) and,
for every item of `module.items()`, spawns it, runs 30 frames and clears the room twice. What the second cycle leaves fails the test: a geometry, material
or texture it brought that is not disposed and not drawn by the scene, a body left in the physics world, a node left in the scene. The first cycle is free
to make what is made once and kept (a cache, a pool, the module's bench).

A factory that cannot be built or loaded with no options is listed in `NEEDS_OPTIONS` (a list that only shrinks); any other that throws fails the test.
