# 21. Movimento se desenha em tiras, com números, antes da página — **OBRIGATÓRIO**

Texto completo da seção 21 do `CLAUDE.md` da raiz (lá fica só o resumo). Regra em vigor: mudar aqui é mudar a regra.

Decidido pelo dono em 2026-12-27, ao ver o levantar, o andar e a cabeça dos zumbis refeitos assim ("gostei dessa forma de fazer os movimentos, podemos
utilizar isso para outras animações"). Antes disso os movimentos eram ajustados por print solto do jogo: cada volta custava minutos de build, o print não
mostra o tempo, e saíram "robotizados" (corpo parado sem um quadro mudar, todas as juntas trocando no mesmo instante, os dois braços iguais).

## A ordem

1. **Referência antes da pose.** O que move este corpo e por quê: pessoa, bicho ou morto não caem nem levantam igual. A fonte vai em
   `docs/referencias-tecnicas.md`; o que não tiver fonte é dito como valor de projeto, no código.
2. **Tira de bonecos de linha**, de lado e de frente, do começo ao fim do movimento: `node tools/body-clips/strip.mjs --clips <ids>` (segundos, sem build e sem
   navegador, lê o código-fonte). Quem faz o movimento **abre a imagem e a lê** quadro a quadro, corrige e redesenha até a sequência contar o que se quer.
3. **Os números da mesma ferramenta**, porque o olho não vê tudo (tabela abaixo).
4. **Só então a página**, com o corpo vestido: a sequência inteira fotografada no jogo, com a altura do agente no registro, nas câmeras do §5.

Movimento feito por código (e não por clipe do catálogo) entra na ferramenta também: some a função dele em `strip-entry.ts`, como `undeadClips`.

## Todo membro, um por um, contra o anterior — **OBRIGATÓRIO**

Acrescentado pelo dono em 2026-12-27, quando os braços do zumbi atravessaram a mureta: a queda tinha sido conferida pelas pernas, e o teste dela nem olhava os
braços. Em toda animação nova ou mexida, **cabeça, tronco, cada braço, cada mão, cada perna e cada pé** são olhados em separado, do começo ao fim, nas duas
comparações:

1. **Com o quadro anterior.** Nenhum membro salta, desliza, entra no corpo, no chão, num objeto ou em outra pessoa, nem fica para trás do que o corpo faz. A
   ferramenta imprime a tabela por membro: o momento mais rápido e quando, e `WALL` onde ele entra na parede do clipe.
2. **Com a versão anterior do movimento.** Mexer num membro não estraga outro. Antes de mudar, rode a tira e guarde o `.json` que ela grava ao lado da imagem;
   depois rode com `--before <esse arquivo>`: a versão de antes sai em cinza atrás da nova, e a tabela diz quanto e quando cada membro mudou. Membro que mudou sem
   querer é defeito; clipe que não devia mudar tem de aparecer entre os iguais.

O teste do movimento cobre todos os membros que podem tocar no que está em volta, nunca só os do defeito relatado. No PR vai a tabela das duas comparações.

## O que conferir

| O que | Como se vê | Referência |
|---|---|---|
| Chão | `floorMaxCm`, e a sombra encostada no corpo no jogo | 0 fora de voo, nos dois pés ou nas partes que apoiam |
| Tranco | `jolt` e `fastest`, com a junta e o segundo | sem pico isolado; explicar o que passar de 700°/s fora de golpe |
| Estátua | `stillPercent` | nenhum corpo de pé fica sem se mexer |
| Joelhos | `kneesMin`, e a linha da perna de frente | ninguém trava os joelhos parado; de frente a coxa e a canela não são uma reta |
| Braços | `armsTogether` | abaixo de 0,9: o que um lado faz o outro não repete no mesmo instante |
| Trocas | os quadros da mudança | pelve e pernas antes, tronco, cabeça e braços depois, com pelo menos 40 ms entre as partes |
| Variedade | dois corpos e duas repetições lado a lado | por identidade e por vez, com semente (determinístico) |

Os números são sinais, não nota de aprovação: um valor bom com a tira feia é movimento feio, e a tira decide. Um valor fora da referência é corrigido ou
explicado no PR.

## No PR

A tira (antes e depois), a tabela e os prints do jogo. O `revisor-naturalidade` e o `revisor-anatomia` recebem a tira junto. Um defeito achado vira teste no
pacote dono (o chão, o joelho, a troca), que falha no código antigo.
