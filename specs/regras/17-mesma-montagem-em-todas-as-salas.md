# 17. Uma montagem por objeto: a correção vale em todas as salas — **OBRIGATÓRIO**

Texto completo da seção 17 do `CLAUDE.md` da raiz (lá fica só o resumo). Regra em vigor: mudar aqui é mudar a regra. A regra também está nas regras
globais de games do dono (repositório `ia`, `rules/games.md`), que valem para todo jogo.

Decidido pelo dono em 2026-11-30, durante as correções do poste de entrada: elas eram feitas e provadas numa sala só, e nada garantia que o mesmo
objeto, mostrado em outra sala, passasse pelo mesmo código. O levantamento feito com a regra achou esses caminhos de verdade: a sala de móveis monta os
interativos da casa ela mesma (`analyse` de `examples/interactables-test-area/src/area.js`: desenho do catálogo → peças, materiais, juntas, vergalhão),
enquanto a casa feita de uma planta monta os mesmos objetos pelo adaptador de `game-floorplan-interactables` e pelas peças de destruição de
`game-floorplan-three`; e 63 móveis da planta (geladeira, fogão, guarda-roupa, sofá...) têm dois construtores, um na casa e outro em `furnitureSpec`.
Uma correção feita num desses caminhos não chega ao outro.

## A regra

- **O mesmo objeto é montado pelo mesmo caminho do SDK em toda sala.** Montar é levar um objeto do catálogo até o mundo: desenho, peças, materiais,
  juntas, vergalhão, fios, partes que se movem. Isso mora numa função do pacote dono do catálogo (§1), e toda sala e todo construtor (a casa, o lote, a
  sala de móveis, a vitrine, a mesa de testes, o jogo) chama essa função. Nenhuma sala chama o construtor cru do catálogo para montar o objeto por
  conta própria, e nenhum objeto real tem dois construtores (um no catálogo dos móveis da planta e outro no dos interativos).
- **A correção vai na montagem do SDK**, nunca na sala onde o defeito foi visto (§16: a causa raiz está na montagem, e a sala é só onde ela aparece).
- **O teste da correção cobre todas as salas onde o objeto aparece.** O teste unitário fica na montagem do SDK; a prova no jogo (print, §6) é tirada
  em cada sala que mostra o objeto (a sala de móveis, a casa completa `?area=house_complete`, as casas da área `floorplan`, a mesa de testes...), não só
  na sala em que o defeito foi relatado. O PR lista as salas e o print de cada uma.
- **Achou dois caminhos?** Unifique antes de corrigir (a sala passa a chamar a montagem do SDK; o que só ela fazia sobe para o SDK). Se a unificação
  for grande demais para o PR, registre o caminho a mais em `tools/kit-audit/assembly.json` com a causa e corrija o defeito nos dois caminhos com o
  mesmo teste, até a unificação.

## A verificação automática

`node tools/kit-audit/assembly.mjs --check` (roda no CI, dentro de `audit.mjs --check`):

- **Construtor cru fora da montagem**: para cada catálogo de `tools/kit-audit/assembly.json` (os interativos da casa de
  `game-interactables-household`, os móveis da planta de `game-floorplan-three`), todo arquivo que chama o construtor cru do catálogo
  (`createHousehold(...).build`, `renderer.types[type]`, `K.buildItem`) e não é a montagem declarada do catálogo é um caminho a mais.
- **O mesmo objeto em dois catálogos**: todo tipo de móvel da planta que a casa troca por um objeto dos interativos (`TYPE_MAP` de
  `game-floorplan-interactables`) e que `furnitureSpec` ainda desenha com o construtor da planta (o catálogo residencial) tem dois construtores: a casa
  mostra um, a sala de teste (o tanque) e a casa completa (`furniture_<tipo>`) mostram o outro.
- **Muro, postes, rua e lote** (2026-12-13): os mesmos `catalogues` cobrem o muro do lote, os pilares de portão e o topo do muro; o padrão e o
  pontalete da casa, os postes soltos de primitivas, os postes e luminárias de catálogo e a promoção de poste; as redes da rua, a guia, as árvores, as
  vagas com carros e o piso da rua; e, no lote, as zonas de piso, a calçada da casa, as plantas e o carro parado.
- Os casos que já existiam quando cada catálogo entrou estão em `pending` de `assembly.json`, cada um com a causa. A lista só diminui: um caminho novo
  reprova, e uma entrada que não casa mais (o caminho foi unificado) também reprova até sair da lista.

## Como saber se a correção vale para todas as salas

| Pergunta | Falta fazer se a resposta for |
|---|---|
| A mudança está num arquivo de `examples/` ou numa área de teste, e não no pacote dono do objeto? | sim |
| `assembly.mjs` lista o objeto com mais de um caminho? | sim |
| O PR tem print do objeto em cada sala onde ele aparece? | não |
