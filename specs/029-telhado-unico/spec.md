# 029 — Telhado único: física e desenho da mesma geometria

> Aprovada pelo dono em 2026-12-13 ("Unificar agora"). Regras que mandam aqui: §1 (SDK primeiro), §11 (construção), §12 (objetos
> quebrados), §13 (z-fighting), §16 (causa raiz) e §17 (uma montagem por objeto).

## 1. Problema

Hoje o telhado de uma casa é montado **três vezes**, por três caminhos que não se conhecem:

| # | Quem monta | Onde | O que sai | Geometria que usa |
|---|---|---|---|---|
| A | Estrutura (física) | `game-floorplan-structure/src/structure/roof.ts` (`addRoof`, `addRafters`, `addTrusses`, `sliceOf`) | caibros, cumeeira, tesouras e placas de telha (`roof_{a,b}_{baia}_{linha}`) que entram no mundo de destruição | uma água por unidade (`roofUnits`: caixa do último pavimento + anexos), `construction.roof.pitch` (30° colonial no preset), beiral `roof.eave` (0,4 m), sobe da cinta (`plate.y1`), só oitão |
| B | Desenho das telhas | `game-floorplan-three/src/roof/roofs.ts` + `rect.ts` + `tiles.ts` | telhas, cumeeira e espigões de capa, beiral (faixa, forro, testeira), oitões | retângulos maximais por pavimento, `tp` 0,5 (26,6°) ou 0,2, beiral 0,45/0,3 m, `yb` = forro + 0,2, **quatro águas nas sementes ímpares**, edícula e castelo da caixa-d'água |
| C | Desenho do madeiramento | `game-floorplan-three/src/construction-stages/roof-framing-stage.ts` | ripas, caibros, terças, frechal, cumeeira, espigões e pontaletes; cada trecho vira peça `roof_timber:N`/`roof_batten:N` em `build/build.ts:266` (`pieceRecord`) | a do desenho B (`shared.ctx.roofRects`) |

Consequências medidas (diagnóstico `diag-telhado.md` de 2026-12-12, PRs #835, #838, #840):

- A física (A) e o desenho (B) não coincidem: o #835 já mediu erro de 0,2–0,4 m em telhado de oitão e até 2,5 m em quatro águas. O
  remendo atual é **ajustar cada placa ao desenho depois** (`onDrawnRoof`, mínimos quadrados em `destruction/pieces.ts:62`, e
  `onDrawnPlane` com `roofPortions`). Isso é reconciliar duas geometrias, não ter uma (§16).
- Existem **dois madeiramentos na física**: os caibros/cumeeira/tesouras de A e os `roof_timber` de C. O de A é invisível (§12:
  nada invisível colide); o de C é o que se vê. O #840 consertou o formato dos caibros de A, mas o revisor estrutural reprovou (o caibro
  atravessa a cinta, a cumeeira não tem apoio, nada amarra o pé dos caibros) e a explosão ainda derruba baias a 5,35 m.
- **Edícula**: o desenho põe as telhas sem peça (`noPiece`, `roofs.ts:55`); a estrutura não tem telhado nem paredes da edícula. Só o
  madeiramento C (que é peça) quebra; as telhas nunca.
- **Calhas e testeira**: desenhadas com `cursor.pc = null` (calha) ou presas à placa mais próxima (`pieceOfPane`, testeira e forro);
  nenhuma é peça própria: a calha não quebra nem cai quando o que a segura quebra.
- **Quebra por baia**: um buraco é sempre união de retângulos de 1,2 × 0,6 m; capas de cumeeira e espigão ficam numa placa só
  (`roof_a_4_9` cobre o telhado inteiro na semente 1).
- `main` está vermelha desde o #835 (typecheck, hashes gravados, `roof-tiles` baias distantes, `roof-blast` furo da granada).

## 2. Objetivo

**Um telhado = um modelo.** O SDK dono (`game-floorplan-structure`) calcula uma vez a geometria completa do telhado — águas,
madeiramento, placas de telha, beiral, calhas — num **plano de telhado** puro (sem three.js, §2). Dele saem:

1. as peças da estrutura (física, `house.structure`, `toDestructibleSpec`), e
2. o desenho (telhas, capas, beiral, madeiramento, calhas), em `game-floorplan-three`, que só desenha o que o plano manda e marca cada
   faixa de vértices com o id da peça do plano.

Nenhum ajuste posterior de uma geometria à outra; nenhuma peça física sem desenho; nenhum desenho de telhado sem peça.

## 3. Requisitos

- **R1** — Um módulo `roof-plan` em `game-floorplan-structure` produz, para cada casa, a lista de **coberturas** (casa, pavimentos de
  baixo, edícula, castelo da caixa-d'água), cada uma com suas **águas** (plano, polígono, oitão ou quatro águas), **membros** de madeira
  (frechal, caibros, terças, cumeeira, espigões, pontaletes, ripas, testeira), **placas** de telha (polígono sobre a água) e **calhas**.
- **R2** — `addRoof` monta as peças da estrutura a partir do plano: placas como prisma fino sobre sua água (forma que hoje
  `onDrawnPlane` calcula), membros como peças de madeira inclinadas com sua seção real, cada um apoiado no que o plano diz
  (`RESTS_ON`: ripa→caibro/espigão, caibro→terça/frechal/cumeeira, terça/cumeeira→pontalete, pontalete→laje, frechal→cinta/parede).
- **R3** — O desenho lê o mesmo plano: telhas por placa (`cursor.pc` = id da placa, sem busca da mais próxima), madeiramento por membro
  (o id do trecho é o id da peça da estrutura), calha e testeira com peça própria. Somem `onDrawnRoof`, `pieceOfPane`/`panesUnder`
  para telhado, `roofPortions`/`finishRoofPortions`, `noPiece` da edícula e o `pieceRecord` de `roof_timber` em `build.ts`.
- **R4** — Caminho de carga real (§11): caibro sobre o frechal com entalhe de no máximo 1/3 da altura, cumeeira e terças em pontaletes
  sobre a laje (ou oitão), pé dos caibros amarrado. Revisão do agente `engenheiro-estrutural` em toda task que mexe em membro.
- **R5** — Configurável (§2): inclinação, beiral, cobertura e forma (oitão/quatro águas) vêm de `construction.roof`; o padrão de cada
  preset é escolhido para o desenho atual não mudar onde o preset não pede outra coisa (ver decisão D1).
- **R6** — Edícula e anexos com o mesmo caminho (§17): a edícula ganha paredes e cinta na estrutura e a cobertura sai do plano igual à
  da casa.
- **R7** — Calha por trecho, apoiada nas pontas dos caibros/testeira; cai quando todos os apoios quebram (§12).
- **R8** — Quebra telha a telha (fase posterior): a placa declara `units` (tamanho da telha do registro de coberturas) e o desenho liga
  cada telha (ou fileira) a uma unidade, como a parede liga tijolos; capas de cumeeira/espigão divididas por placa.

## 4. Critérios de aceite (invariantes do "telhado único")

Testes no CI de `game-floorplan-three` (catálogo inteiro abaixo de 5 pavimentos, sementes 1 e 2 — uma de oitão e uma de quatro águas):

- **A1** — todo vértice desenhado no grupo `roof` e em `stage:7:roof_framing` pertence a uma peça da estrutura. Dívida contada, só
  diminui; zero ao fim da Fase 3.
- **A2** — toda peça de telhado da estrutura (placa, membro, calha) tem vértices desenhados (nada invisível colide).
- **A3** — para cada peça de telhado, a caixa da forma no spec e a caixa dos seus vértices desenhados coincidem em 2 cm; um raio de
  cima encontra a placa a até 0,02 m das telhas desenhadas (hoje a tolerância do #835 é 0,1 m mais a dobra do espigão).
- **A4** — o teste do #840 "um caibro é a madeira que é" (inclinado na água, seção ≤ 20 cm, comprimento = vão / cos, massa da madeira)
  vale para todo membro inclinado do plano.
- **A5** — `roof-tiles` (baias distantes não quebram), `roof-blast` (PG-7V e granada) e `validate-structure`/`load-path` verdes.
- **A6** — `coincidentFacesOf` sem faces novas no telhado (§13); `tools/kit-audit/assembly.mjs` sem caminho novo (§17).

## 5. Fora de escopo

- Regras da laje de forro sob explosão (o diagnóstico mostra que uma carga no telhado não abre a laje; mudar isso é decisão D3).
- Caminho de falha de placa para `role: 'roof'` em `game-destruction/src/world.ts` (decisão D4).
- Prédios com laje plana (`shape: 'slab'`): continuam como estão, mas passam pelo mesmo plano (cobertura plana) para não ter dois
  caminhos.

## 6. Decisões do dono (padrão adotado se não houver resposta)

- **D1 — Inclinação e beiral.** O desenho ignora `construction.roof.pitch` (sempre 26,6° colonial) e o preset diz 30°. Padrão: o plano
  lê `construction.roof`, e o preset de alvenaria passa a dizer o que se desenha hoje (26,6°, beiral 0,45 m colonial; 11,3°, 0,3 m
  fibrocimento). Tipologias com inclinação própria (A-frame 52°, rural 32°, madeira 28°, zinco 12°) passam a desenhar a sua — muda o
  visual delas, na rodada de goldens G1.
- **D2 — Goldens.** A aprovação desta spec autoriza regravar hashes e goldens só nas rodadas G0–G3 do `plan.md`, cada PR listando os
  testes regravados e o porquê.
- **D3 — Laje sob explosão no telhado** e **D4 — falha de placa para `role: 'roof'`**: ficam como estão; perguntas abertas no PR.
- **D5 — Ripas de beiral que ficam de pé** quando a parede cai (diagnóstico, sintoma 6): tratadas como certas enquanto a laje e o
  madeiramento estão de pé; o dono confirma na sala.
