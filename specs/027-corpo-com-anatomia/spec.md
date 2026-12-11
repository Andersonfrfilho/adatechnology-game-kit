# 027 — Corpo com anatomia

Pedido do dono (2026-12-11; "porque é dela que outras animações de movimento saem"): "faz a anatomia direito de todo o corpo do personagem", "a anatomia é prioridade", "deve ter sala de teste", "deve ficar no SDK". Na mesma conversa:
escudo na outra mão, destro e canhoto, armas de duas mãos, defesa com o item da mão, golpes de mão (ataque e defesa), chute e defesa com a perna, levar golpe dependendo de onde
pegar, olhos que piscam, respiração do corpo.

## Por que
A spec 026 (golpe) mostrou que animar em cima de um modelo que não sustenta o movimento não fecha: seis tentativas falharam até se medir que o zero do antebraço estava trocado.
O braço hoje é a única parte do corpo com cadeia de juntas, limites e velocidade (`game-characters/src/arm/arm-chain.ts`). O resto foi auditado em 2026-12-11 (só leitura):

| Parte | Hoje | Lacuna |
|---|---|---|
| Cabeça, pescoço | um pivô, sem limite | pescoço sem junta |
| Coluna | um nó (`lean`, `twist`, `side`), pivô na linha do quadril | sem segmentos, sem limite |
| Escápula, clavícula | não existem no corpo (só um deslize dentro do braço) | — |
| Ombro | x e z | sem rotação do úmero |
| Cotovelo, antebraço, punho | cadeia com limites | spec 026 |
| Mão, dedos | curvatura num eixo | sem limite |
| Bacia | fixa | não gira separada do tronco |
| Quadril | só x | sem abdução nem rotação, sem limite |
| Joelho | sem limite | dobra para trás |
| Tornozelo, pé | não existem; o pé é rígido com a canela | — |

Mais: o corpo desenhado é 0,908 do modelo puro (`RICH_HEIGHT_NORM`), e as cápsulas de acerto vêm do puro (ombro 1,34 m desenhado contra 1,475 m); proporções fora do padrão
(canela −22%, braço −16%, coxa −13% no desenhado; ombros 0,61 m contra 0,47 m da tabela do próprio kit); massa por segmento existe, centro de massa e apoio não; ragdoll só para
cadáver; o jogador apanha sem zona e o golpe dele nunca pega perna; mão dominante é opção da arma, não do personagem; três convenções de esquerda/direita. Respiração é uma
escala do tronco. Auditoria inteira: `evidence.md`. **Os números de referência da auditoria vieram sem fonte conferida: a fase 0 confere antes de qualquer um virar régua.**

## O que entrega
Um corpo único no SDK, para jogador, pessoas, fardados e zumbis (a multidão instanciada lê os mesmos limites e proporções, com menos ossos), em que:
1. **Um esqueleto, um tamanho.** Modelo puro e desenho medem o mesmo; a cápsula de acerto cobre o que se vê. Proporções de tabela antropométrica com fonte, por altura, sexo e
   idade (criança não é adulto em escala), com a estilização escrita como desvio declarado.
2. **Toda junta tem graus de liberdade e limites** (dado, com fonte): pescoço, coluna em segmentos, escápula, ombro com rotação, bacia, quadril de três eixos, joelho, tornozelo,
   pé, dedos. Nenhuma pose, clipe ou camada procedural grava ângulo cru: tudo passa pelos limites.
3. **Uma cadeia genérica de juntas** (o núcleo do braço generalizado): braço, perna, coluna e pescoço resolvidos pelo mesmo núcleo puro, com limite de amplitude e de velocidade.
4. **Equilíbrio**: centro de massa por segmento (fração padrão), polígono de apoio, e o corpo que se ajusta para ficar em pé (um pé só no chute, recuo ao apanhar).
5. **Esquerda e direita com uma convenção só**, e mão dominante como propriedade do personagem.
6. **Vida**: respiração de caixa torácica e ombros ligada ao fôlego; olhos que piscam e olham dentro do limite de olho e pescoço. Dado por tipo (zumbi não respira igual).
7. **Reação a golpe por zona, lado e força**, para jogador e personagens, em 1ª e 3ª pessoa.
10. **Órgãos** (dono, 2026-12-11): cérebro, olhos, coração, pulmões, fígado, estômago, intestinos, rins, grandes vasos e medula como volumes dentro dos segmentos, na posição
   e no tamanho da tabela anatômica (fonte na fase 0), presos ao esqueleto (acompanham a pose). O acerto (tiro, lâmina, golpe) é resolvido pelo caminho dentro do corpo: o que
   atravessa, em que ordem, com osso na frente ou não (costela, crânio). Cada órgão tem a sua consequência como dado (sangramento, fôlego, consciência, perna que não responde),
   lida pelo `game-player`/`game-infection`/zumbis (no zumbi só o cérebro para). Levantar antes o que `game-characters/src/damage` e as feridas já têm (§1). Guardas: todo órgão
   dentro do seu segmento em todo corpo do catálogo e em toda pose; trajetórias de referência (frente, lado, costas) acertam os órgãos esperados.
8. **Sala de teste** `examples/characters-test-area` (`?area=`), regra §4: cada junta varrida de limite a limite, cada corpo do catálogo (altura × sexo × idade × tipo), cada
   reação, com print por câmera (§5), e os contratos genéricos em `game-test-room`/`game-contracts`.
9. **Guardas de catálogo** (specs 024/025): todo corpo e todo clipe do catálogo passam pelas guardas de limite, proporção, cápsula = desenho, equilíbrio e simetria; corpo, clipe
   ou junta novos caem nelas sozinhos (guarda de entrada).

Em cima deste corpo, em spec seguinte (combate corpo a corpo): defesa com o item, escudo, golpes de mão, chute e defesa com a perna. Os clipes que já existem
(`game-characters-people/data/attack-clips.json`: soco, jab, gancho, uppercut, guarda de luta, empurrão, chute frontal, recuos) são portados, não refeitos (§1).

## Princípio: a skin não toca no movimento (dono, 2026-12-11)
"Quando botarmos uma skin não mudamos nada para recriar os movimentos." Três camadas, com dependência num sentido só:
1. **Esqueleto e medidas** (puro): juntas, limites, massa. Não sabe que existe aparência.
2. **Movimento** (puro): animações como alvos anatômicos resolvidos sobre o esqueleto. Só lê a camada 1.
3. **Skin** (`*-three` e pacotes de conteúdo): pele, rosto, cabelo, roupa, armadura, o zumbi apodrecido, um personagem novo inteiro. Só **lê** juntas e medidas, por um contrato
   (`BodySkin`: a que junta cada peça se prende, que volume ocupa em volta do segmento). Nenhuma skin escreve pose, cria osso ou traz animação própria.
Consequências: trocar de skin é trocar um dado; todo movimento existente roda na skin nova sem mudar uma linha; movimento novo roda em todas as skins. O que a skin pode
declarar é **volume** (uma armadura grossa, uma mochila): o movimento lê esse volume como parte do corpo para não atravessar (o braço afasta da armadura como afasta da barriga),
sem regravar nada. Skin que precise de osso a mais (rabo, capa, cabelo comprido) declara uma cadeia **secundária** simulada, pendurada numa junta, que nunca realimenta o corpo.
Guarda: toda skin do catálogo roda a matriz de animações inteira sem arquivo de animação próprio, e um teste de arquitetura proíbe a camada 3 de ser importada pelas 1 e 2.

## Princípio: um personagem só, em toda sala (dono, 2026-12-11)
Toda sala de teste (`examples/*-test-area`, `game-test-room`, o app de desktop) e todo pacote que põe uma pessoa em cena (armas, veículos, móveis, casas, multidão, histórias)
usa o personagem do SDK, pelo mesmo ponto de entrada; nenhum tem boneco, pose ou clipe próprios. As animações ficam num **catálogo único** em `game-characters` (registro por
nome, como o catálogo de itens): animação adicionada ali aparece sozinha em todo lugar que lista ou toca animações (a grade da sala de personagens, a sala de armas, o avatar do
jogador, a multidão no corpo reduzido) e entra sozinha na matriz de guardas. Um pacote que precise de um movimento novo (recarregar, abrir porta, dirigir) **registra no catálogo
do SDK**, no pacote dono do movimento, nunca localmente.
Guardas: `kit-audit` ganha a regra "pessoa só do SDK" (nenhum pacote ou exemplo fora dos donos constrói corpo, pose ou clipe: o levantamento de hoje vira a lista de pendentes,
que só diminui); teste que percorre as salas e confere que a lista de animações de cada uma é a do catálogo.

## O boneco anatômico (dono, 2026-12-11)
"Em vez da cápsula, algo como um boneco anatômico para vermos os movimentos: dedos, braços, mãos, cotovelo, pernas, alongamentos, viradas de quadril, corrida."
A primeira skin do corpo novo, e a skin padrão da sala de teste, é um **boneco anatômico articulado**: cada segmento do esqueleto é uma peça rígida separada, com a junta à
mostra (esfera no ombro e no quadril, dobradiça no cotovelo, joelho e falanges), dedo por dedo, coluna em vértebras agrupadas, bacia e caixa torácica distintas, pé com
calcanhar e ponta. Gerado só das medidas e das juntas do corpo puro (nenhum número próprio), então mostra exatamente o que o esqueleto faz, em qualquer das anatomias.
- **Com rosto, mas boneco** (dono): olhos (globo que gira, pálpebras que piscam), nariz, boca (mandíbula e lábios que abrem e fecham), sobrancelhas e orelhas, em formas
  simples, sem pele nem traço de pessoa; e **cabelo** (dono): penteados de teste trocáveis (curto, médio, comprido, preso), em mechas simples, para validar a cadeia simulada
  do cabelo (balanço, vento, ombro e chapéu) no próprio boneco. É no boneco que se validam olhar, piscar, expressões e fala; o rosto de cada personagem é skin por cima dos mesmos canais.
- É a prova do princípio da skin: todo movimento é desenhado e validado no boneco; a pele, a roupa e o zumbi vêm depois e não mudam nada.
- Camadas de leitura ligáveis na sala: eixos e arco de limite de cada junta (verde dentro, vermelho no limite), centro de massa e polígono de apoio, pontos de contato de pés
  e mãos, rastro da mão e do pé, e raio-x com órgãos e ossos (fase 4).
- Substitui as cápsulas e cilindros que hoje fazem papel de pessoa (o caminhante da área de vegetação, os braços da 1ª pessoa em cilindros).
- Fica no SDK como skin de verdade (`game-characters-three`), utilizável por qualquer jogo como manequim, boneco de treino ou alvo.

## Ordem (dono, 2026-12-11)
Primeiro o personagem base do SDK inteiro: esqueleto, anatomia, órgãos, limites, equilíbrio, reação. **Depois o zumbi vira uma variante dele**, com os ajustes que precisar, como
dado: postura e marcha, o que cada órgão faz (só o cérebro para), respiração, dor e reação a golpe, juntas quebradas ou soltas, força. Nenhum esqueleto, limite ou tabela próprios
do zumbi; o que ele muda é um desvio declarado sobre o corpo base, e cai nas mesmas guardas. Fardados e profissões seguem o mesmo molde. Bichos ficam fora desta spec.
Medido em 2026-12-11 (`evidence.md`, medição 1): toda junta desenhada está a 0,908 da junta que o acerto usa (ombro 12–17 cm fora), a cápsula cobre 10% da cabeça e da mão
desenhadas, o jogador não tem corpo de acerto, e braços e pernas do avatar usam convenções de lado opostas.

## Onde mora (§1, §2, §3)
- `game-characters` (puro): esqueleto, tabela antropométrica, juntas e limites (JSON em `src/data/`), cadeia genérica, centro de massa, equilíbrio, zonas.
- `game-characters-three`: rig desenhado lendo o esqueleto puro, respiração, olhos, pose com limites.
- `game-characters-people`/`-uniformed`/`-undead`: só dados (desvios por tipo). `game-crowd`: lê limites e proporções.
- `game-player`: fôlego → respiração; ferida por zona. `game-weapons*`: nada muda de dono; o braço da 026 passa a ser um caso da cadeia genérica.
- Nada no jogo. three.js só em `*-three`.

## Fora
Dedos independentes por tendão, roupa com simulação, ragdoll ativo completo (fica o equilíbrio por centro de massa; ragdoll de vivo é decisão depois da fase 4).

## Riscos ditos antes
- Mudar proporção e tamanho redesenha todo personagem: goldens de pessoas, zumbis, roupas, armas na mão, assentos de veículo e móveis mudam. É a fase mais cara; vai com tabela
  antes/depois e print, e as roupas e acessórios têm de seguir o esqueleto novo.
- A cabeça grande é estilo: decidir com o dono se fica (desvio declarado) ou vai ao padrão.
- A cadeia genérica toca o braço que a 026 acabou de consertar: as guardas da 026 são a rede; nenhuma pode piorar.
- Custo de quadro com horda: limites e cadeias no corpo inteiro por zumbi; orçar por faixa e medir na sala (multidão usa o corpo reduzido).

## Decisões do dono (2026-12-11)
1. **Tamanho e proporção por medida, não por escala.** A altura declarada é a altura real, e cada altura (e sexo, idade) tem as suas medidas de segmento tiradas da tabela
   antropométrica; desenho e modelo de acerto são feitos das mesmas medidas. Some a escala uniforme e o `RICH_HEIGHT_NORM`. (Leitura da sessão da resposta "cada altura vai
   ter medidas variadas e você ajusta conforme a medida".) Onde a tabela não tem a faixa (crianças por idade), o valor entra como estimativa declarada até haver fonte.
2. **Cabeça na proporção real** (0,13 da altura no adulto; criança com a proporção da idade). Chapéus, capacetes, cabelos e rostos seguem.
3. **Ragdoll para vivo entra nesta spec**: quem leva golpe forte ou perde o apoio cai por física, com os limites de junta da tabela (os de hoje, do cadáver, estão curtos), e
   levanta. Custo de quadro com horda medido por faixa; a multidão usa o corpo reduzido.
