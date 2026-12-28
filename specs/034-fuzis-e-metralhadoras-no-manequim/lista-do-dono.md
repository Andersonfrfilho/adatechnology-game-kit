# Fuzis e metralhadoras: lista

Marcar [x] só com medida **e** print olhado (nas ações), ou com teste que percorre o catálogo (nos dados).

## C. Contrato, categorias e acessórios

- [x] C1 Contrato das 34 armas, com fonte por fato; o que falta ler está em `PENDING_FACTS` do teste, que só diminui
- [x] C2 Categorias no menu (teste nas duas línguas; print da sala ainda não)
- [ ] C3 Acessórios por arma: tabela `TAKES` no teste percorre as 34. Corrigido: GP-25 fora da AK-47; AG36 no G36, G36K e L85A2; carregador longo e tambor só onde existem, com a capacidade real. Falta a lista A abaixo
- [ ] C4 Dados do arsenal iguais à fonte: coronha do G36 dobra para a direita; massa da AK-47 e da AK-74 sem carregador. Falta a lista D abaixo

## A. Acessórios que a arma real tem e o kit ainda não (precisam de desenho ou de encaixe novo)

- [ ] G3A3: garra de luneta na caixa, bipé destacável, HK79. - [ ] FAMAS: bipé próprio. - [ ] MG 42: bipé (o encaixe da fita já entrou).
- [ ] M249, Minimi Para, MAG: trilho na tampa. - [ ] Tripé para M249, M60, MAG, M240B, PKM, MG3, MG 42. - [ ] AUG: M203. - [ ] IA2: trilhos do guarda-mão. - [ ] SCAR: FN40GL.
- [ ] AK-47 e AKM com trilho lateral: a fonte só o dá às versões N e L; a entrega do time (Arsenal §06 e §17) diz que aceitam. Mantido; decisão do dono.
- [ ] Carregador longo e tambor das armas de carregador STANAG e do G36: capacidade ainda sem fonte. - [ ] Bandoleira montada de fábrica, como na calibre 12.

## D. Dados que a fonte desmente e que mudam golden de regra (esperam o dono)

- [ ] Fuzil de ferrolho fechado mantém o cartucho na câmara na troca (+1): ligar `automaticGunOf` em `magazine-gun-of.ts`; mudam os 23 fuzis de carregador que têm golden.
- [ ] AK-12: rajada de 2 no seletor. - [ ] IA2: cano 0,35 m (está 0,33) e 780 m/s com SS109 (está 860).
- [ ] M4A1 906 m/s (está 880); HK416 790 m/s (está 880); SCAR-H 710 m/s (está 770).
- [ ] SCAR-L e SCAR-H têm recuo, dispersão e alcance de fuzil de ferrolho (`rifle_bolt_308`).

## P. Herdado da pistola e da calibre 12

A tabela P (P1 a P22) de `specs/033-submetralhadora-no-manequim/lista-do-dono.md`, igual, para cada arma daqui.

## F. Próprio do fuzil

- [ ] F1 Alavanca de manejo no lugar real: em T atrás (AR), à direita e andando no tiro (Kalashnikov), à esquerda (FAL, G3), em cima (G36, FAMAS)
- [ ] F2 Ferrolho que fica ou não aberto no fim; o retém solta com a mão certa; na Kalashnikov e no G3 a recarga vazia passa pela alavanca
- [ ] F3 Carregador reto que entra direto (AR) e o que engancha na frente e gira (Kalashnikov, FAL, G3)
- [ ] F4 Seletor na ordem real das posições, com o dedo que alcança
- [ ] F5 Bullpup: carregador atrás do punho, a mão de apoio vem buscar atrás, coronha no ombro o tempo todo
- [ ] F6 Coronha que recolhe ou dobra, para o lado real
- [ ] F7 Lança-granadas embaixo: a mão de apoio muda de lugar e a baioneta e o punho saem

## M. Próprio da metralhadora

- [ ] M1 Ferrolho aberto: anda para a frente no tiro; sem bala na câmara; sem +1
- [ ] M2 Recarga da fita: puxa a alavanca, trava, abre a tampa, põe a fita, fecha a tampa
- [ ] M3 Fita que anda a cada tiro; estojo e elo saem cada um pelo seu lado
- [ ] M4 Bipé: abre com a mão, deitado e apoiado; tripé na M2
- [ ] M5 Troca de cano nas que trocam
- [ ] M6 M2 e M134 não se levam na mão como fuzil

## Decisões do dono

(nenhuma ainda)
