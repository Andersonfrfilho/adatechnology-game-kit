# 028 — Evidências de Execução

Branch: `Andersonfrfilho/feat-sdk-postes-iluminacao`
Worktree: `/home/miyazaki/orca/workspaces/adatechnology-game-kit/driftfish`
Regra de concorrência: Fases 0–2 não alteram `packages/game-destruction*` nem `packages/game-interactables-household` até o merge do Bloco 1 (`butterflyray`).

---

## Registro por Task

| Task | Modelo | Status | Resumo | Gates |
|---|---|---|---|---|
| T0.1 | `pro` | Concluída | `pole-port.ts` criado e exportado em `game-contracts` (`PoleDestructionPort`, `PoleAssemblySpec`, `PowerGridControl`) + `tests/pole-port.test.ts` | `build`, `typecheck`, `test` (27/27, 161 testes), `check:layers` verdes |
| T0.2 | `pro` | Concluída | Solver `solveSpan`/`hangTail`/`spanStrength` unificado em `game-shapes/src/span.ts` (com vetores `forceFrom`/`forceTo`); `game-interactables/src/span.ts` re-exporta de `@adatechnology/game-shapes` | `game-shapes` (9/9, 206), `game-interactables` (19/19, 233), `check:layers` verdes |
