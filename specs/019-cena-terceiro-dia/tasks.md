# Tasks — Spec 019, cena de referência: terceiro dia, rua residencial

Leia `spec.md` e `plan.md`, a tabela de regras do `CLAUDE.md` e as regras 1, 2, 3, 4, 5, 8, 9, 14 e 15 em `specs/regras/` antes de começar.
Uma task por vez, num worktree próprio. Antes de criar qualquer peça, `kit_owner` e `kit_origin` (MCP `game-kit`) dizem o pacote dono.

Cada task responde **Mecânica?** e **Aceite por comando?**; duas vezes "sim" → `haiku`. 🧠 = decisão herdada por outras tasks.
`<área>` e `<exemplo>` dependem da D0 (`street` / `examples/reference-street`, ou o cenário `?run=street` em `examples/reference-district`).

## Gates de toda task

1. `pnpm --filter <pacote> typecheck` e `test` de cada pacote tocado; goldens sem diff; `pnpm lint`; `pnpm check:layers`;
   `node tools/kit-audit/audit.mjs --check --strict-clocks` sem pendência nova.
2. Peça nova: testes do pacote dono (21 critérios §6, `coincidentFacesOf` §13, catálogo de quebrados §12, `leak.mjs` §8) e print na sala da
   área dela. Estrutura: agente `engenheiro-estrutural`. Geometria nova: agente `revisor-z-fighting`. Trabalho fora do quadro: regra 14.
3. Pose, arma, câmera: 3ª e 1ª pessoa (regra 5).
4. Medição só na máquina quieta: `flock ~/.cache/adatechnology-game-kit/perf-measure.lock`, carga de 1 minuto abaixo de 4 (1,5 para pares),
   modo de prazo, `pnpm build` e a página refeita antes. Nunca no CI (regra 9).
5. Commit isolado por task e uma linha no `evidence.md`. `wc -l packages/game-test-room/src/room.ts` ≤ 5.621.

## Fase 0 — Inventário, esqueleto e cena vazia medida
> 🤖 Modelo: `sonnet` (T0.2 é 🧠 — `opus`, validar com `architect`; T0.6 → `haiku`)

- **T0.1** Confirmar a tabela da `spec.md` §4.3 com `kit_owner`/`kit_origin` e corrigir o que divergir. Pacotes: nenhum (só a spec).
  Aceite: cada linha "existe" com caminho que `rg -n <símbolo> <caminho>` encontra; resultado no `evidence.md`.
- **T0.2 🧠** Desenho do diretor (G16) em `design-diretor.md`: formato do roteiro (entrada por tique, marcadores de trecho, semente), onde mora
  (`game-devtools`, por `kit_owner`), como se liga ao agendador do `game-runtime` e como grava e repete. Inclui o formato do JSON do traçado
  (ou adota o da T2.1 da 011, se D0 = a).
- **T0.3** Esqueleto da cena: `<exemplo>` com página, `build.mjs`, `src/game/` e `src/test/`, área `<área>` em `tools/check-area.mjs`, câmera por
  `?camera=first|third`. A rua, os lotes e os carros como caixas cinzas, sem comportamento. Aceite: `pnpm check:<área> --no-unit` abre e grava
  prints.
- **T0.4** Regra de camada no `.dependency-cruiser.cjs`: `<exemplo>` não importa `game-test-room`, `test-area` nem `bench`; `src/game/` não
  importa `src/test/`. Aceite: `pnpm check:layers` (A1).
- **T0.5** Script da régua da cena em `tools/gpu/` (§8 da spec): marcadores de trecho, métricas por trecho, `pageSha256` e `pageBuild` pelo
  `page-stamp.mjs`, `assertDistsAreFresh`, par de páginas por hash, trava, carga, modo de prazo. Heap e taxa de alocação por CDP e estatísticas
  dos workers (G19). O que for comum com `perf.mjs` e `room-explosion.mjs` sai para um módulo compartilhado. Aceite: teste sem GPU do módulo
  (formato do JSON, recusa de páginas iguais, recusa de `dist` velho).
- **T0.6** Primeira medição da cena vazia (esqueleto), RTX, 1x, uma rodada conferida à mão. Aceite: JSON em `medicoes/` e linha no
  `evidence.md`.

## Fase 1 — Cena estática completa, medida
> 🤖 Modelo: `sonnet` (T1.1 é 🧠 — `opus`, validar com `engenheiro-estrutural`; T1.4 → `haiku`)

- **T1.1 🧠** Lacuna G3: casas de planta ao longo da rua, com muro e portão, no pacote dono (provável `game-urban`). Desenho de uma página e
  implementação. Aceite: teste do pacote; `tests/construction.test.ts` das tipologias usadas.
- **T1.2** Lotes da cena pelo JSON: casas da D4 (2 com interior completo), estados `fortified`/`abandoned` por lote, farmácia e mercado
  (`game-floorplan-commercial`). Aceite: `pnpm check:<área>`, prints.
- **T1.3** Rua, postes, fios, plantas, terreno, carros parados (`PARKED_VEHICLE_IDS`) e o batido (`front_crash`). Aceite: `kit_audit` sem peça
  de origem desconhecida (A2).
- **T1.4** Interiores e achados das duas casas abertas (`createHousehold`, `createGoodsFindsProvider`). Aceite: teste sem GPU que conta os
  objetos e itens da montagem.
- **T1.5** Clima parado: `overcast`, fim de tarde, neblina. Infectados da rua parados (`undeadCrowdPack`) e o teste A8 (nenhum par igual em todos
  os eixos). Aceite: teste sem GPU A8.
- **T1.6** Régua do estático, RTX e integrada. Aceite: JSON e linha no `evidence.md`; os três maiores módulos registrados.

## Fase 2 — Trechos 1 a 4
> 🤖 Modelo: `sonnet` (T2.1 é 🧠 — `opus`; só começa com a G2 entregue pela Fase 1b da 011)

- **T2.1 🧠** Diretor implementado conforme a T0.2 (G16), com A5: mesma semente e roteiro dão o mesmo hash por tique a 60 e a 144 Hz. Aceite:
  teste sem GPU no pacote dono.
- **T2.2** Trecho `interior`: lacunas G6 (rádio com som) e G7 (chuva no vidro) nos pacotes donos, ou `skipped`. Aceite: prints nas duas câmeras.
- **T2.3** Trecho `loot`: gavetas, geladeira, inventário, botijão; lacuna G5 (falha de energia) sem mudar o número de luzes. Aceite: contador
  de programas criados = 0 depois da carga.
- **T2.4** Trecho `street`: portão, infectados vagando, lacuna G17 (corpo nas duas câmeras). Aceite: prints regra 5.
- **T2.5** Trecho `breach`: golpe na porta da loja (lacuna G4), vidro, `emitNoise`. Aceite: 21 critérios na sala da área da porta nova.
- **T2.6** Régua dos trechos 1 a 4. Aceite: JSON com 4 blocos; linha no `evidence.md`.

## Fase 3 — Horda e combate
> 🤖 Modelo: `sonnet`

- **T3.1** Lacuna G9: alarme que dispara por impacto ou toque e vira `emitNoise`, no pacote dono. Aceite: teste do pacote.
- **T3.2** Trecho `horde` com o tamanho da D3: horda da esquina indo ao alarme, infecção (`bindInfection`), mixagem sob carga. Aceite: régua do
  trecho com `crowd_ms_p99`.
- **T3.3** Trecho `blast`, parte 1: tiro e balística contra a horda. Aceite: prints regra 5 por família de arma usada.
- **T3.4** Régua dos trechos 1 a 5. Aceite: JSON e `evidence.md`.

## Fase 4 — Explosão, fogo e clima
> 🤖 Modelo: `sonnet` (T4.2 é 🧠 — `opus`)

- **T4.1** Trecho `blast`, parte 2: explosivo da D6 perto do muro e de um carro parado; dano por zona; efeitos. Aceite: pior quadro do trecho
  comparado com `f0Ms` da M67 na `room-explosion`, na mesma sessão.
- **T4.2 🧠** Lacunas G10 (fogo em escala de rua), G11 (chuva × fogo) e G13 (poça que queima): desenho curto de cada uma no pacote dono antes de
  implementar. Aceite: desenho no `evidence.md` validado pelo `architect`.
- **T4.3** Trecho `fire`: fogo até o botijão ou o carro, explosão secundária (`propane_p13` ou `car_fuel_tank`), chuva passando a `heavy_rain`;
  G12 ou `skipped`. Aceite: régua do trecho.
- **T4.4** Régua dos trechos 1 a 7 com taxa de alocação. Aceite: JSON e `evidence.md`.

## Fase 5 — Fuga de carro
> 🤖 Modelo: `sonnet`

- **T5.1** Trecho `escape`: ligar (`ignition`/`hotwire`), dirigir (`createArcadeDriver`), câmera de veículo. Aceite: prints.
- **T5.2** Lacuna G14 (carro contra corpo e destroço) no pacote dono, ou `skipped`. Aceite: teste do pacote.
- **T5.3** Lacuna G15: medir se a rua cabe inteira; se cabe, registrar e fechar como "não precisa nesta cena". Aceite: linha no `evidence.md`.
- **T5.4** Régua dos 8 trechos nas duas câmeras. Aceite: A4 e A6.

## Fase 6 — Régua na rodada diária
> 🤖 Modelo: `sonnet` (T6.1 → `haiku`; revisão final → `code-reviewer` `sonnet`)

- **T6.1** Régua da cena no `tools/gpu/nightly-gpu.mjs`, sob a trava e a espera de máquina quieta, com base por métrica que só melhora. Aceite:
  `rg` mostra a régua só no `nightly-gpu.mjs` e em nenhum workflow (A9).
- **T6.2** Base gravada na RTX com rodada conferida à mão; uma rodada na integrada. Aceite: A10.
- **T6.3** Metas da D7 aplicadas: cada trecho dentro da meta ou desvio registrado com task aberta. Aceite: A11.
- **T6.4** Tabela da `spec.md` §13 refeita com os números da cena, para o dono ordenar o trabalho de desempenho. AMD: pedir uma rodada a alguém
  com Radeon e anexar o JSON.

## Perguntas pendentes

Esta spec tem [NEEDS CLARIFICATION] abertos, então não há prompt de execução. Decisões em `spec.md` §11:

- **D0** relação com a spec 011 — recomendação: cenário roteirizado da cena 1 da 011.
- **D1** aparência do lugar — recomendação: rua brasileira.
- **D2** momento — recomendação: dia 3, com variante dia 0 de base.
- **D3** tamanho da horda — recomendação: 150, variante 300.
- **D4** casas e veículos — recomendação: 8 casas + farmácia + mercado, 10 carros.
- **D5** parte em 1ª × 3ª pessoa — recomendação: como na §5, com a outra câmera na rodada diária.
- **D6** explosivo — recomendação: M67, bomba de cano como variante.
- **D7** máquina e metas — recomendação: 60 Hz na RTX, piso de 30 Hz na integrada, metas só depois da Fase 1.
- **D8** duração — recomendação: 3 min.
- **D9** onde mora o conteúdo — recomendação: `examples/` do kit, sem ficção no código.
