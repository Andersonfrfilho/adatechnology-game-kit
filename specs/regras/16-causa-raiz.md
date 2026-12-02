# 16. Causa raiz, nunca remendo — **OBRIGATÓRIO**

Decidido pelo dono em 2026-11-29, durante a correção do visual da destruição dos móveis (sofá, pias, lixeira, churrasqueira): os mesmos
"retângulos maciços" voltavam peça por peça porque cada correção anterior mexia no objeto da vez (a casinha do cachorro ganhou um caso no plano de
compensado, os armários da planta ganharam carcaça própria), e a causa comum (a peça chegava ao mundo de destruição como a caixa envolvente dos
desenhos, maciça e cheia de ar) ficava onde estava.

## A regra

- **Toda correção atinge a causa raiz.** Antes de mexer em código, escreva a cadeia: o que o dono vê → o que o código faz para isso acontecer →
  por que faz (a decisão ou o dado errado). A correção vai no último elo, no pacote dono dele (§1), e vale para todo objeto que passa por ali.
- **Proibido remendo**: ajuste por objeto ou por tipo quando a falha é de uma classe (tabela de exceções, `if (type === ...)`), flag que desliga
  o sintoma, número mágico calibrado para o caso que se viu, esconder o defeito (sumir com a peça, encurtar a vida, mudar a câmera do print),
  afrouxar ou pular o teste que reprovava.
- **Prove que a correção está na causa**: um teste que reprova no código anterior e passa no novo, escrito sobre a classe (um caso que não é o
  relatado também passa por ele), e o print no jogo real (sala de teste) do caso relatado.
- **Registre** no PR, por item relatado: a causa raiz encontrada, onde ela estava (arquivo e decisão) e por que a correção está nela.
- **Não deu para chegar à causa** (não reproduziu, depende de decisão do dono, a causa está em outro pacote fora do escopo)? Diga isso no
  relatório com a medida que se tem; nada de remendo "por enquanto".

## Como saber se é remendo

| Pergunta | Remendo se a resposta for |
|---|---|
| A correção cita o objeto relatado pelo nome (tipo, id, material de um móvel só)? | sim, e a falha é de uma classe |
| Um objeto novo com a mesma característica teria o mesmo defeito? | sim |
| A correção some com o sintoma sem mudar o que o produz (esconde, apaga, afasta, limita)? | sim |
| O número novo vem de uma medida ou norma, ou de "ficou bom no print"? | do print |
| O teste novo reprova no código antigo? | não |

## Exemplo (2026-11-29)

- **Sintoma:** sofá, pias, lixeira soltavam retângulos maciços do tamanho das peças.
- **Causa:** a sala juntava os desenhos de cada móvel em poucas peças e mandava ao mundo de destruição só a caixa envolvente de cada grupo; o
  plano de fragmentos cortava essa caixa (maciça, com o ar de dentro) pelo orçamento de fragmentos.
- **Correção na causa:** `PartSpec.solids` no contrato; o plano de fragmentos corta cada sólido desenhado (`game-destruction`); a sala passa os
  sólidos de cada peça. Teste: a carcaça de um armário nunca solta fragmento no ar de dentro dela (`tests/fracture-solids.test.ts`).
