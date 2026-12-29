# Fuzis e metralhadoras: lista

Marcar [x] só com medida **e** print olhado (nas ações), ou com teste que percorre o catálogo (nos dados).

## C. Contrato, categorias e acessórios

- [x] C1 Contrato das 34 armas, com fonte por fato; o que falta ler está em `PENDING_FACTS` do teste, que só diminui
- [x] C2 Categorias no menu (teste nas duas línguas; print da sala ainda não)
- [ ] C3 Acessórios por arma: tabela `TAKES` no teste percorre as 34. Corrigido: GP-25 fora da AK-47; AG36 no G36, G36K e L85A2; carregador longo e tambor só onde existem, com a capacidade real. Falta a lista A abaixo
- [ ] C4 Dados do arsenal iguais à fonte: coronha do G36 dobra para a direita; massa da AK-47 e da AK-74 sem carregador. Falta a lista D abaixo

## M4A1 (primeira da frente)

- [x] Desenho próprio, traçado de foto de domínio público; 840 mm aberta, 757 recolhida; 20 mil triângulos. - [x] Troca de carregador com as mãos, destro e canhoto, com a palma no retém.
- [ ] Dedo da mão de apoio atravessa o guarda-mão (também nas MP5): raio fixo em `firearm-in-hand.ts`; passado à sessão da spec 033.
- Dono, 2026-12-28, ao ver os prints: "boa, tem dedos atravessando a m4; perto de onde sai o cartucho vazio tem uma tampa que fica abrindo; tem como colocar bem mais acessórios; não vi ele puxando o ferrolho ao terminar de carregar".
  - [x] Tampa da janela de ejeção como peça que se move: fechada em repouso, abre sozinha quando o ferrolho anda (tiro ou alavanca) e fica aberta até alguém fechar.
  - [x] Terminar a recarga da arma vazia puxando a alavanca em T e soltando (era: palma no retém; agora é o fato `closes: 'handle'` do contrato). As duas formas são reais; o dono quer ver a puxada.
  - [ ] Mais acessórios reais da M4 (17 levantados com fonte em `acessorios-m4a1.json`):
    - [x] Lote 1: punho vertical com pernas de bipé (tecla `;` abre e fecha; só apoia com elas abertas), punho angulado, mira 1x/4x, laser militar.
    - [ ] A alavanca da mira troca entre 1x e 4x (hoje mira no menor aumento).
    - [ ] Lote 2, com regra nova: lança-granadas M320, escopeta M26, baionetas M9 e M7.
    - [ ] Lote 3: ampliador atrás da mira 1x, mira traseira que levanta, alça de transporte, visão noturna atrás da mira, coronhas, carregador de 60.
    - [x] Corpo com mais detalhe (`prints/m4a1-corpo-detalhado.png`): seletor com SAFE, SEMI e AUTO, batentes, botão do carregador do lado esquerdo, trava do ferrolho redonda, nervura do poço, marcação.
    - [x] A alavanca do seletor para no modo escolhido (SAFE à frente, SEMI embaixo, AUTO atrás) na arma do `viewmodel`; vale também para a MP5A3 (`selectorAngle`, `tests/selector-lever.test.ts`).
    - [ ] O mesmo na arma que o manequim segura (`firearm-in-hand.ts`, da sessão da spec 033).
    - [x] Pernas do punho: fechadas por padrão, abrem por botão e só com `supported` (deitado ou algo para apoiar); fecham sozinhas quando o apoio acaba.
    - [ ] O jogo descobrir sozinho o apoio (muro, mesa, chão) e a posição deitada; hoje quem usa o SDK informa `supported`, e na bancada é um controle.
    - [x] A mesma regra no `bipod` comum e nas armas que saem de fábrica com ele (`prints/bipe-fechado-e-aberto.png`, `tests/bipod-legs.test.ts` no catálogo inteiro). As pernas abertas se cruzavam em X; corrigido. A MG42 ganhou o bipé que faltava nos dados.
    - [ ] **Defeito visto no print** (`prints/m4a1-mao-ignora-punho.png`): com punho montado, a mão de apoio continua no guarda-mão. Vale para os três punhos, o vertical antigo também. A pose da mão de apoio é da sessão da spec 033.
- [ ] `launcher-shot-wall` (sala): 4 tiros de calibre 12 no mesmo ponto abrem a parede e a granada passa. Vem do cone do chumbo com fonte (3° para 0,8°) da branch da calibre 12, não da M4A1. Decidir: o rombo é real e o teste muda, ou a parede aguenta mais.
- [ ] Ferrolho preso atrás assim que a munição acaba (hoje só aparece durante a troca). - [ ] Mira traseira levanta sem o ACOG. - [ ] Indicador do canhoto no retém.
- [ ] Prints na sala (o de agora usou a cena dos testes, com o mesmo manequim).

## W. Andar com a arma longa (pedido do dono, 2026-12-28)

O passo já é do `game-characters/src/gait`; aqui entram só tronco, braços e arma por cima dele, em todas as câmeras (regra 05).

- [ ] W1 Porte: pronto baixo, pronto alto, mirando, pendurada na bandoleira. - [ ] W2 Andar mirando: passo curto, joelho dobrado, boca da arma estável.
- [ ] W3 De lado e de costas com a arma apontada. - [ ] W4 Agachado. - [ ] W5 Correr: arma junto ao corpo, sem mirar.
- [ ] W6 Metralhadora de fita: porte próprio pelo peso; as pesadas não andam em posição de tiro (`support` do contrato).
- [ ] W7 Boca da arma nunca aponta para um aliado (liga com a spec 035).

## A. Acessórios que a arma real tem e o kit ainda não (precisam de desenho ou de encaixe novo)

- [ ] G3A3: garra de luneta na caixa, bipé destacável, HK79. - [ ] FAMAS: bipé próprio. - [ ] MG 42: bipé (o encaixe da fita já entrou).
- [ ] M249, Minimi Para, MAG: trilho na tampa. - [ ] Tripé para M249, M60, MAG, M240B, PKM, MG3, MG 42. - [ ] AUG: M203. - [ ] IA2: trilhos do guarda-mão. - [ ] SCAR: FN40GL.
- [x] AK-47 e AKM sem trilho lateral: só as versões N e L o têm; o dono mandou tirar (2026-12-28).
- [ ] Carregador longo e tambor das armas de carregador STANAG e do G36: capacidade ainda sem fonte. - [ ] Bandoleira montada de fábrica, como na calibre 12.

## D. Dados que a fonte desmentia (goldens regravados com o aval do dono, 2026-12-28)

- [x] Fuzil de ferrolho fechado mantém o cartucho na câmara na troca (+1). - [x] AK-12: rajada de 2. - [x] IA2: cano 0,35 m e 780 m/s. - [x] M4A1: 906 m/s.
- [x] SCAR-L e SCAR-H: categoria `rifle`; recuo, dispersão e alcance dos fuzis do mesmo cartucho, não do de ferrolho.
- Não mudado: HK416 790 m/s (a página não diz de que cano); SCAR-H 710 m/s (só a Wikipédia, incoerente com o 7,62×51 de cano de 16 pol).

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

- 2026-12-28: regravar golden por mudança com fonte não precisa de pergunta.
- 2026-12-28: acessório que a arma real não aceita sai (trilho lateral da AK-47 e da AKM).

## Desenho das metralhadoras (o dono, vendo o print do bipé: "estão horríveis")

- [x] M249 refeita sobre foto real (`prints/m249-desenho.png`, `src/models/mg-m249.ts`): coronha, tampa com trilho, miras, alça, fita, caixa, porta com o ferrolho, bipé próprio.
- [x] MG42 (`prints/mg42-desenho.png`, `src/models/mg-mg42.ts`) e M24 (`prints/m24-desenho.png`, `src/models/rifle-m24.ts`), as outras duas do print. As larguras e o tambor da MG42 são estimados: nenhuma foto mostra a arma de cima.
- [x] MG3 (`prints/mg3-desenho.png`): variante do desenho da MG42.
- [x] Minimi (a mesma arma da foto da M249) e Minimi Para (`prints/minimi-para-desenho.png`): coronha de correr que entra na arma e cano curto.
- [x] MAG (`prints/mag-desenho.png`) e M240B (`prints/m240b-desenho.png`): a mesma arma, a M240B com guarda-mão, escudo do cano e trilhos.
- [x] PKM (`prints/pkm-desenho.png`): fita pela direita, estojo pela esquerda, caixa de 100, coronha vazada de madeira.
- [x] M60 (`prints/m60-desenho.png`): guarda-mão com capa fendida, placa da bandoleira, alça de mira erguida.
- [x] RPK (`prints/rpk-desenho.png`): coronha de pé de porco, janela com o ferrolho, seletor comprido na direita. Nenhuma metralhadora leve usa mais o desenho genérico.
- [ ] RPK: carregador de 40 tiros. O da foto traçada não é mais comprido que um de 30; falta achar a medida ou uma foto de perfil do de 40.
- [ ] Browning M2 e M134 continuam no desenho antigo, próprio delas.
- [ ] Mãos nas metralhadoras: em 1ª pessoa a mão esquerda não pega no guarda-mão da M249 nem na camisa da MG42.
