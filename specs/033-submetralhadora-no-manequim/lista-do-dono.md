# Submetralhadoras: lista

Marcar [x] só com medida **e** print olhado. P = o que a pistola e a 12 já têm; S = próprio da submetralhadora.

## P. Herdado da pistola e da calibre 12

- [ ] P1 Coronha no ombro, rosto na coronha, cabeça ereta, mão de apoio no lugar real, dedo no gatilho
- [ ] P2 Mira em 1ª pessoa na linha dos olhos, sem coronha nem mão tapando
- [ ] P3 Coice pelo peso e pelo calibre, com volta
- [ ] P4 Estojo sai pela janela, com som no chão; fogo na boca do cano
- [ ] P5 Recarga: solta o carregador (cai na física e fica), pega o novo no porta-carregador do corpo, encaixa; vazia, engatilha
- [ ] P6 Puxar a alavanca de manejo (F): feito na MP5A3, SD3, K e M4A1, por contrato; falta nas outras
- [ ] P7 Conferir (Z): câmara no ferrolho fechado (feito nas mesmas), carregador no aberto (falta)
- [ ] P8 Olhar a arma (N)
- [ ] P9 Trava e seletor (B e a tecla de modo)
- [ ] P10 Destravar pane (X): feito nas mesmas; falta nas outras
- [ ] P11 Bandoleira: guardar nas costas, pendurar na frente, trocar para a pistola (J)
- [ ] P12 Guarda alta e baixa, andando e correndo (O, H)
- [ ] P13 Coronhada por região, com marca e sangue (G)
- [ ] P14 Carregadores contados no corpo, no tamanho do carregador da arma
- [ ] P15 Agachado, joelho, deitado, rastejando
- [ ] P16 Destro e canhoto, homem e mulher, com colete, coldres e tiras; nada atravessa nada
- [ ] P17 Desarme pelo NPC, arma no chão, pegar de volta, mão ferida
- [ ] P18 Acessórios só onde a arma real aceita, com fonte e animação
- [ ] P19 Sons um a um
- [ ] P20 Desenho pela foto; ícone atualizado
- [ ] P21 Tecla sem ação naquela arma avisa na tela
- [ ] P22 Desempenho: piso de 30 fps na rajada mais rápida

## S. Próprio

- [ ] S1 Ferrolho aberto: anda para a frente no tiro; sem bala na câmara; sem +1
- [ ] S2 Ferrolho que fica aberto (ou não) no fim, e como se solta
- [ ] S3 Rajada: recuo que acumula e assenta, estojos na cadência, cabeça firme
- [ ] S4 Seletor com posições reais na ordem real; rajada curta onde existe
- [ ] S5 Coronha dobra ou recolhe com a mão; pegada sem coronha
- [ ] S6 Alavanca de manejo no lado certo, com a mão que o manual manda; na MP5, trava no entalhe e o tapa que solta (feito na MP5A3 e SD3)
- [ ] S7 Trava de punho (Uzi e outras com fonte)
- [ ] S8 P90: carregador em cima, ejeção para baixo; Vector e afins conforme a fonte
- [ ] S9 Uma mão só: só nas que a fonte ou o tamanho permitem; decidir com o dono

## Decisões do dono

- (2026-12-28) A régua de pronto é a das pistolas.
- (2026-12-28) Seguir a ordem; ver que submetralhadoras faltam no catálogo; nas que existem, conferir tudo: seletores, travas, acessórios, comportamentos, bandoleira.

## Auditoria do que existe (2026-12-28, medida no dado e no modelo; nenhum print olhado)

Base 636d075d4; 21 armas de catálogo (20 no menu e a SMT9) mais o arquétipo `smg_9mm`.

- [ ] X1 Modos: 20 das 21 têm `auto, semi` (a PS90 só `semi`), nenhuma com trava nem rajada declarada. É dado genérico, não lido arma por arma.
- [ ] X2 Seletor: nenhum modelo tem peça de seletor. Só 9 têm a alavanca que hoje se chama `safety`: MP5A3, MP5SD3, MP5K, UMP-45, UMP9, MP7A1, MPX, vz. 61 e SMT9.
- [ ] X3 Alavanca de manejo: nenhum modelo a tem como peça que se move (`boltHandle`).
- [ ] X4 Retém do carregador e do ferrolho: nenhum modelo tem a peça.
- [ ] X5 Coronha: 16 declaram que dobra ou recolhe, e em nenhuma ela é peça móvel.
- [ ] X6 Bandoleira: todas aceitam, nenhuma nasce com ela, e nenhum modelo diz onde ela prende (as quatro 12 já têm).
- [ ] X7 Luneta e ponto vermelho cabem no trilho lateral esquerdo (SMT9, Vector, Scorpion, MP7A1 e MPX; a regra é do acessório e vale para outras armas também).
- [ ] X8 Carregador estendido, tambor e acoplador duplo são oferecidos por formato, não por existir para aquela arma.
- [ ] X9 13 armas não têm trilho nenhum (mira, lanterna, laser): MP5A3, MP5SD3, MP5K, P90, PS90, Bizon, PPSh, Uzi, Mini Uzi, MAC-10, vz. 61, MP40 e Thompson. Esperado nas antigas; a conferir em fonte na família MP5, na P90 e na Bizon.
- [ ] X10 Regra do tiro igual para todas: sem ferrolho aberto, sem câmara, sem ferrolho que fica atrás.
- [ ] X11 Mãos: no manequim novo só são seguradas e atiram; nenhuma ação (recarga, F, Z, N, B, X, J, G).

## Submetralhadoras que faltam (proposta, de conhecimento geral; fatos a ler em fonte antes de entrar)

1. **Com história no Brasil:** Beretta PM12 (feita aqui como Taurus MT-12), INA M953 (.45, derivada da Madsen).
2. **Clássicas:** Sten Mk II, M3A1 "Grease Gun", Sterling L2A3, MAT-49, PPS-43.
3. **Atuais:** B&T APC9, PP-19-01 Vityaz, Micro Uzi.

Entram depois das que já existem, uma por família, já com contrato.

## Carregadores (pedido do dono, 2026-12-28)

"não esqueça de que temos várias opções para ter pentes": cada submetralhadora tem os seus carregadores reais, não um só. Para cada um: capacidade com fonte, desenho do tamanho certo, bolsa do cinto do tamanho
dele, recarga com ele na mão (o que sai é o que estava na arma, o que entra é o escolhido), troca de um tipo por outro e a contagem com a bala da câmara. Carregador que não existe para a arma não entra.
Já lido em fonte e ainda fora dos dados: 15 na MP5A3 e na SD3 (manual), 10 e 20 na Scorpion (CZ), 10 e 30 na PS90, 15 de fábrica na MP5K.

"e você deve numerá-las, pois quando formos para missões vamos ter de calcular o que levar" (2026-12-28). Entendido assim, a confirmar com o dono: cada carregador é um item contado, com número próprio, capacidade,
cartuchos dentro, massa vazio e cheio e espaço que ocupa. A recarga gasta um carregador, não uma reserva solta; o que sai com cartuchos dentro continua contado. A lista do que se leva soma carregadores,
cartuchos e quilos.

Decisão do dono (2026-12-28): "você pode deixar isso opcional para o jogador". O destino do carregador que sai com cartuchos é uma opção do jogador: guardar na bolsa ou largar no chão.
Escolhas nossas, a confirmar com ele: a opção vem em "guardar"; o vazio cai nos dois casos; o que está no chão continua com o seu número e os seus cartuchos e pode ser pego de volta; guardar leva mais tempo que largar.
A regra recebe a opção do jogo (nada fixo no pacote), e cada opção tem a sua animação.

"ter as duas animações tanto de pistolas também" (dono, 2026-12-28): guardar e largar valem também para as pistolas, com a mesma opção do jogador. Hoje a pistola só larga (`sidearm-actions.ts`: o carregador cai do
poço). Falta a de guardar: a mão de apoio recebe o carregador velho sob o cabo, leva-o à bolsa e só então pega o novo; destro e canhoto, em pé, agachado e deitado, uma e duas pistolas, 1ª e 3ª pessoa.
