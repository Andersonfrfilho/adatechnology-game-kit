# 029 — Plano: telhado único

## 1. Decisão de arquitetura

**Fonte única: o plano de telhado em `game-floorplan-structure` (`src/roof-plan/`), com a geometria que hoje o desenho usa.**

- O que a casa desenha (B + C da `spec.md`) é o que o dono vê e o que os goldens de malha gravam. A geometria da física (A) é uma
  aproximação que já precisou de ajuste posterior. Portar B + C para o SDK dono mantém o visual e apaga A.
- O SDK dono é a estrutura (§1, §17): o cálculo é geometria pura (retângulos maximais, alturas, águas, membros), sem three.js (§2).
  `game-floorplan-three` passa a só desenhar.

Alternativas descartadas:

| Opção | Por que não |
|---|---|
| Manter A e ajustar B/C a A | Muda todo o visual (inclinação, quatro águas somem, edícula/castelo sem cobertura na estrutura); o dono aprovou o desenho. |
| Manter os dois e reconciliar melhor (`onDrawnRoof` mais fino) | É o remendo atual; viola §16 e §17 e deixa dois madeiramentos na física. |
| Plano em `game-floorplan-three` | three.js não pode ser dono de geometria de estrutura (§2); a física ficaria dependendo do pacote de desenho. |

## 2. Forma do plano (detalhada na T1.1)

```
RoofPlan { covers: RoofCover[] }
RoofCover { id, kind: 'house'|'lower'|'outbuilding'|'tank', floor, walls: Rect, exterior: Rect, yb, pitch, overhang,
            form: 'gable'|'hip'|'slab', touches, slopes: RoofSlope[], members: RoofMember[], patches: RoofPatch[], gutters: RoofGutter[],
            eave: EaveBox[] /* faixa, forro, testeira */ }
RoofMember { id, kind: 'plate'|'rafter'|'purlin'|'ridge'|'hip'|'post'|'batten'|'fascia', top0, top1, width, height, rests: string[], mass }
RoofPatch  { id, slope, polygon: Vec3[], thickness, mass, units? }
RoofGutter { id, run: [Vec3, Vec3], rests: string[] }
```

Ids estáveis e iguais nos dois lados: o desenho escreve o id da peça do plano na faixa de vértices; a estrutura cria a peça com o mesmo
id. Os cortes em volta da caixa-d'água e das calhas (`clearStretches`) e o afastamento de milímetros das faces (`clearOfSolids`,
§13) passam a usar as caixas que a estrutura conhece (paredes, lajes, unidades de alvenaria do `wall-detail`); a T1.1 decide se algum
caso exige caixa só conhecida pelo desenho e, se exigir, como ela entra como entrada pura.

## 3. Sequência de PRs e rodadas de goldens

Cada PR cabe num agente curto (um pacote, poucos arquivos, um gate por comando). Onde um passo sozinho deixaria a `main` vermelha, os
PRs da fase entram numa **branch de integração** (`feat/telhado-unico-fN`) e só o PR de integração vai para a `main`, verde e com os
goldens regravados uma vez.

| PR | Tasks | Pacotes | Move goldens? | Destino |
|---|---|---|---|---|
| P0 | T0.1–T0.3 | `game-floorplan-structure`, testes de `-three` | **G0**: hashes gravados (`exact-golden`, `split-rebuild-identity`, `blast-presentation`) | `main` (sobre o #838) |
| P1 | T1.1 | doc | não | `main` |
| P2 | T1.2 | `game-floorplan-structure` | não (módulo novo + teste de paridade) | `main` |
| P3 | T1.3 | `game-floorplan-structure` | não | `main` |
| P4 | T1.4 | `game-floorplan-structure` | não | `main` |
| P5 | T2.1 | `game-floorplan-three` | **não**: desenho lê o plano e sai idêntico (prova: goldens de malha intactos) | `main` |
| P6 | T2.2 + T2.3 + T2.4 | estrutura + `-three` | **G1**: hashes de spec/explosão + visual das tipologias com inclinação própria (D1) | `feat/telhado-unico-f2` → `main` |
| P7 | T3.1–T3.4 | estrutura + `-three` | **G2** (uma vez, no fim) | `feat/telhado-unico-f3` → `main` |
| P8 | T4.1–T4.3 | estrutura + `-three` (+ `game-destruction` só se D4) | **G3** (uma vez, no fim) | `feat/telhado-unico-f4` → `main` |

Total: quatro rodadas de goldens (G0 forçada pela `main` vermelha; G1–G3 uma por fase de comportamento). Juntar G2 e G3 é possível
se o dono preferir menos rodadas e aceitar uma integração maior.

## 4. O que fazer com o #840 (e o #838)

- **#838** (typecheck do prisma + `giveAtCut` por lado do corte): independente do telhado e necessário. Entra primeiro; o P0 é
  empilhado nele (a `main` vermelha não deixa nenhum dos dois ficar verde sozinho).
- **#840**: **fechar sem merge e absorver**. Motivo: ele regrava goldens por caibros que a Fase 2 apaga (duas rodadas onde uma basta),
  e o revisor estrutural reprovou (caibro atravessa a cinta, cumeeira sem apoio). O que se aproveita:
  - o teste "um caibro é a madeira que é" vira o aceite A4 (T2.3), aplicado aos membros do plano;
  - o achado de caminho de carga (cumeeira apoiada nos caibros em vez de segurá-los) vira a T0.1 na geometria atual e requisito da T1.1;
  - o achado do entalhe (caibro 12,8 cm abaixo do topo da cinta) vira requisito R4: no plano, o caibro senta no frechal (o madeiramento C
    já desenha assim).

## 5. Riscos

| Risco | Mitigação |
|---|---|
| Paridade do T2.1 falha por milímetros (ordem de ponto flutuante) e mexe goldens fora da rodada | Teste de paridade nas T1.2–T1.4 compara com o desenho atual em 1e-6 m antes de trocar o consumidor. |
| Estrutura nova reprova no validador (`STRUCTURAL_VIOLATION`) ou no `load-path` | `engenheiro-estrutural` na T1.1 (desenho) e na T2.2; testes de construção das tipologias no gate. |
| Muitas peças novas (940 trechos de madeira já são peças hoje) pesam no mundo de destruição | Não cria peça nova em relação a hoje: os trechos de C já são peças; somem os caibros/tesouras de A. Medir `tBuild` e contagem de peças antes/depois no `evidence.md` (§15). |
| Branch de integração vive demais | Cada fase tem 3–4 PRs pequenos; rebase da integração a cada merge na `main`. |
| Castelo da caixa-d'água e anexos têm casos de borda (mansion, high_end) | A dívida do #835 (uma água por caixa do último pavimento) some na T2.2; os casos ficam no teste A1 por nome até zerar. |
