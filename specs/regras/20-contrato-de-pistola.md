# 20. Toda pistola e revólver nasce com contrato e passa na bancada — **OBRIGATÓRIO**

Texto completo da seção 20 do `CLAUDE.md` da raiz (lá fica só o resumo). Regra em vigor: mudar aqui é mudar a regra. Detalha a §19 para a arma curta.

Pedido do dono em dezembro de 2026, na frente das pistolas nos manequins ("deve conferir todas as pistolas [...] e add regras e contratos das nossas
pistolas, para não termos mais problemas se caso add alguma, e testes para identificar problemas"). Antes, cada pistola saía com um defeito próprio: dedo
dentro do cabo, cão que não mexia, ferrolho que não abria, boca do cano tapada, mira coberta, coldre menor que a arma.

## A regra

- **O contrato** é uma entrada em `HANDGUNS` (`packages/game-weapons/src/handguns.ts`): cão, tipo de gatilho, como fica pronta, trava (onde, para que lado,
  nos dois lados ou não), desarmador do cão, seletor de rajada, tamanho, material da armação e **a fonte onde foi lido**. O desenho, as mãos, o som e a
  sala leem só dele: nenhum `if` por nome de arma.
- **A fonte é o manual ou a página do fabricante;** na falta, uma publicação da área. O que foi escrito de memória fica na lista `FROM_MEMORY` do teste, que
  só diminui. Nunca se escreve uma fonte que não foi lida.
- **Medida é medida, não número por arma.** Onde a mão fecha, onde o polegar encosta, o tamanho do coldre e do porta-carregador, o furo do cano e a linha
  de mira saem do modelo desenhado. Um ajuste fino por arma (`handgun-regrips.json`) só existe para as alavancas e o cão, onde a curva do dedo não alcança.
- **O desenho sai de foto ou esquema com licença anotada** e passa pela silhueta; nada de marca do fabricante no modelo. Ferrolho, cano, cão, gatilho,
  carregador e alavancas são peças separadas: o cano fica com a armação quando o ferrolho recua, e a boca é um furo de verdade.
- **Toda ação tem animação e som** (§18): sacar, guardar, atirar, puxar o ferrolho, conferir a câmara, olhar a arma, recarregar (com e sem bala na câmara),
  destravar pane, trava, seletor, cão, encaixar e tirar acessório, agachado e deitado, com uma e com duas mãos, destro e canhoto, em par e com escudo.
- **Acessório só onde a arma real aceita**, declarado em `mounts` com a fonte.
- **Desligar não é remover:** a pistola fora do menu leva `offMenu: true` e continua passando nos testes.

## Como entra uma pistola nova

1. A entrada em `firearms.json` (calibre, medidas, massa com o carregador vazio, `mounts` com fonte) e a do contrato em `HANDGUNS`.
2. O modelo, com a foto e a licença no comentário do traço, e as cores de fábrica em `finishes.ts`.
3. `node tools/weapon-thumbnails` (Node 22) e `node tools/shapes-bench/dist/cli.js --cost-update` só para a peça nova.
4. Os testes abaixo, que percorrem `HANDGUNS`: nenhum precisa ser editado para a pistola nova ser medida.
5. A folha de prints da arma, lida por quem fez: primeira pessoa no quadril e na mira, terceira pessoa dos dois lados, por cima e por baixo.

## A verificação automática (CI)

| O que reprova | Teste |
|---|---|
| Sem contrato, contrato que se contradiz ou não bate com o arsenal, sem fonte | `game-weapons/tests/handgun-contract-complete.test.ts` |
| Cão desenhado diferente do contrato, mira coberta, peça no ar, ferrolho curto, cano que anda com o ferrolho, cano tapado | `game-weapons-three/tests/handgun-contract.test.ts`, `handgun-port.test.ts` |
| Dedo dentro da arma, nas duas pegadas e nas duas vistas | `handgun-fingers-clear.test.ts` |
| Palma longe do cabo, polegar no ar ou do lado errado | `handgun-palm-on-grip.test.ts`, `handgun-thumbs.test.ts` |
| Alavanca, cão ou ferrolho que a mão não alcança | `handgun-levers.test.ts`, `handgun-hammer.test.ts`, `handgun-slide.test.ts` |
| Trava que entra quando a real não entra, ferrolho que abre com a trava que o prende, marca vermelha à vista com a arma travada | `handgun-safety-rules.test.ts` |
| Mão fora da arma na guarda alta ou baixa, parado, andando ou correndo | `handgun-guard.test.ts` |
| Coronhada que não acerta a região, mão fora da arma no golpe, arma ou mão dentro de quem apanha na volta | `handgun-whip.test.ts` |
| Coldre que não cobre a arma ou deixa acessório atravessar | `holster-with-accessories.test.ts`, `holstered.test.ts` |
| Acessório sem lugar, sem fonte ou sem animação | `handgun-accessories.test.ts` (nos dois pacotes) |
| Silhueta longe da referência, faces coincidentes, desenho caro | `handgun-silhouette.test.ts`, `z-fighting.test.ts`, `shapes-bench --cost-check` |

O que os testes não veem (jeito da pose, leitura do desenho) fica com os prints e com o `revisor-anatomia`.
