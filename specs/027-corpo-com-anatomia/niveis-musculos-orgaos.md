# 027 — Níveis do corpo: músculos e órgãos (rascunho)

Pedido do dono (2026-12-14), para a sala do boneco anatômico (`mannequin_area`): "testes de níveis do corpo, como mostrar esqueleto (ossos) e órgãos, não existe; seria um range de níveis".

**Estado: rascunho para decisão do dono. Nada daqui está implementado.** O que existe hoje são três níveis, em `packages/game-characters-three/src/mannequin/bones.ts` (`BODY_LEVELS`):
`skin` (pele opaca), `skin_translucent` (pele a 30%, ossos por baixo) e `skeleton` (só os ossos). Músculos e órgãos **não existem no modelo** e não foram fingidos: o corpo puro
(`packages/game-characters/src/skeleton`) não tem um número de músculo nem de órgão, e desenhar uma elipse com a cor de um fígado seria exatamente o "parecido" que o §1 proíbe.

## O que os níveis de hoje fazem (e o que não fazem)

- Cada osso é um segmento do esqueleto puro (junta até o fim do que ela carrega; os elos que não são filho principal: barra da bacia, raiz da clavícula, carpo) mais o crânio. Tamanho da ponta do osso: `sections.joints`
  (cabeça do úmero, epicôndilos, estiloides, cabeça do fêmur, maléolos, cabeça do metacarpo), nunca maior que a menor seção do membro ao lado. Dois números são de desenho, não de anatomia: `BONE_FIT` (0,6: o osso ocupa
  esse tanto do espaço da ponta; o resto é pele e tecido mole) e `TIP_TAPER` (0,5: a ponta de um osso que acaba em ponta é metade da base).
- **Pontos fracos que o rascunho abaixo existe para fechar:** não há caixa torácica nem costelas, nem escápula, nem pelve com forma (é uma barra entre os quadris), nem coluna com vértebras (é um cilindro por trecho), nem
  mandíbula com forma (um cilindro da dobradiça ao queixo), nem ossos do carpo e do tarso. A espessura da coluna, do pescoço, da mandíbula, da clavícula, dos dedos e dos artelhos usa o tamanho de osso mais próximo da tabela
  (`SIZE_OF` em `bones.ts`), porque a tabela `sections.joints` não tem linha para eles. Isso é um substituto declarado, não um dado.

## Níveis como dado (já pronto no slider)

`BODY_LEVELS` é um array de `{ id, skin, bones, hardware, hair }`; o slider do banco (`level`, número de 0 a `BODY_LEVELS.length - 1`) e o texto de cada nível (`TEXT.levels` em `mannequin-module.ts`) leem dele.
Acrescentar um nível é uma entrada nova no array, mais o que ele desenha: nada mais muda. Ordem proposta, de fora para dentro:

| # | id | Mostra |
|---|---|---|
| 0 | `skin` | pele opaca (hoje) |
| 1 | `skin_translucent` | pele translúcida sobre os ossos (hoje) |
| 2 | `muscles` | **novo**: músculos superficiais e profundos, sem pele |
| 3 | `organs` | **novo**: órgãos do tronco e da cabeça, com a caixa torácica e a pelve do esqueleto |
| 4 | `skeleton` | só os ossos (hoje, passa para o fim) |

Cada nível novo precisa de um campo a mais em `BodyLevel` por camada que ele liga (`muscles: boolean`, `organs: boolean`), e de um construtor irmão de `createBones` (`createMuscles`, `createOrgans`), criado no primeiro
uso (como os ossos: nada é construído enquanto o nível não aparece) e descartado no `dispose` (§8). Tudo em `game-characters-three` (§2); os dados em `game-characters`, em JSON com fonte, como `estimates.json`.

## O que os músculos precisam

- **Quais.** Os grandes grupos do corpo todo, com origem e inserção em marcos ósseos: deltoide, peitoral maior, grande dorsal, trapézio, reto do abdome e oblíquos, eretores da espinha, glúteo máximo, quadríceps, isquiotibiais,
  adutores, tríceps sural, bíceps e tríceps braquiais, flexores e extensores do antebraço, esternocleidomastóideo, masseter. Cada um é um corpo fusiforme entre dois marcos do esqueleto puro (origem e inserção seguem a pose
  porque cada ponta é filha de uma junta: o mesmo mecanismo dos ossos), com o ventre inchando como a seção do membro (`sections.*`) deixa.
- **Tamanho e massa.** A seção do membro já tem circunferência medida; o músculo é a parte dela que não é osso nem gordura. Massa total e por região: Janssen et al. 2000 (*J Appl Physiol* 89:81-88), massa muscular
  esquelética por ressonância em 468 pessoas, por sexo, idade e região (a massa total e a razão tronco/membros fecham a escala). Volume por músculo da perna: Handsfield et al. 2014 (*J Biomech* 47:631-638), volumes de
  35 músculos em 24 adultos, com a escala por altura e massa que o kit já usa para as seções.
- **Forma e arquitetura.** Comprimento de fibra e ângulo de penação: Ward et al. 2009 (*Clin Orthop Relat Res* 467:1074-1082), perna; Holzbaur et al. 2005 (*Ann Biomed Eng* 33:829-840), braço; origem e inserção: o modelo
  `gait2392` do OpenSim (Delp et al. 1990, *IEEE Trans Biomed Eng* 37:757-767) e o de Rajagopal et al. 2016 (*IEEE Trans Biomed Eng* 63:2068-2079), ambos de código aberto.
- **Como escala.** Estatura: comprimento do músculo acompanha o do segmento onde ele se prende (já vem do esqueleto). Compleição (`build`): a massa muscular do corpo vai com `muscularity` (`weak`, `medium`, `strong`, que já
  existem em `measures.ts`) e o excesso de massa vai para gordura sobre o músculo, não para o músculo. Idade: sarcopenia (a massa muscular cai com a idade adulta; Janssen 2000 traz a curva por sexo) e, na criança, músculo
  proporcionalmente menor (ICRP 89, tabelas de massa por idade).

## O que os órgãos precisam

- **Quais (primeira rodada).** Cérebro, coração, pulmões (direito com 3 lobos, esquerdo com 2), fígado, estômago, baço, rins, pâncreas, intestino delgado e grosso, bexiga, útero e ovários (mulher adulta), próstata (homem
  adulto). Os que são de um só sexo só aparecem nele (como `chestFront.form` já faz com mama e peitoral).
- **Massa e volume por sexo e idade.** ICRP Publication 89 (2002), *Basic Anatomical and Physiological Data for Use in Radiological Protection: Reference Values*: massa de cada órgão para recém-nascido, 1, 5, 10, 15 anos e
  adulto, por sexo. Forma e posição de referência: os fantasmas de referência da ICRP Publication 110 (2009), *Adult Reference Computational Phantoms* (voxels segmentados de tomografia, volume de cada órgão ajustado aos
  valores da 89), e os da ICRP 143 (2020) para as crianças. Densidade do tecido (para passar de massa a volume): a própria 89 e a ICRU 46.
- **Posição e forma.** Duas fontes abertas de malhas, com a ressalva de licença abaixo:
  - **Visible Human Project** (National Library of Medicine, 1994 e 1995): cortes de dois cadáveres (homem e mulher) em fotografia e tomografia, domínio público dos EUA; serve de verdade para conferir onde cada órgão está
    em relação ao esqueleto.
  - **BodyParts3D / Anatomography** (Mitsuhashi et al. 2009, *Nucleic Acids Res* 37:D782-D785; DBCLS, Universidade de Tóquio): ~1500 peças anatômicas em malha, de um homem japonês de 20 anos; licença **CC BY-SA 2.1 JP**.
  - **Z-Anatomy** (código aberto, feito sobre o BodyParts3D, com a nomenclatura da Terminologia Anatômica): licença **CC BY-SA 4.0**.
- **Como escala.** Os órgãos não crescem com a estatura inteira: seguem a massa dada pela ICRP 89 para o sexo e a idade, e a posição vem do esqueleto (o fígado fica sob a cúpula do diafragma, preso às costelas
  inferiores; os rins à altura de T12-L3; o coração entre os pulmões atrás do esterno). Para a caixa torácica ficar de verdade (hoje não há costelas), o esqueleto precisa ganhar costelas e esterno antes dos órgãos.
  Compleição: o volume do órgão não muda com a gordura (só a seção da pele muda); o intestino e o fígado são exceção e ganham até a faixa que a ICRP 89 dá para obesidade.

## Decisões que o dono precisa tomar

1. **Licença.** BodyParts3D e Z-Anatomy são CC BY-SA: uma malha tirada delas e posta no kit (ou numa forma derivada dela) obriga o que sair com ela a levar a mesma licença e a citação. O caminho que não obriga: **usar as
   malhas só como régua** (medir posição, razão de eixos e volume delas, gravar os números com a fonte em JSON) e desenhar as formas no kit por ajuste a esses números, como já se faz com as seções de pele. Recomendo esse.
   Se o dono preferir carregar as malhas, é decisão de licença do repositório inteiro, e vai para ele antes de qualquer arquivo entrar.
2. **Quanto vale.** Músculos e órgãos entram para quê no jogo? Se for só a sala de teste e o ensino da anatomia, o custo (pesquisa de dados, ~100 peças por corpo, esqueleto com caixa torácica antes) é alto para a
   utilidade. Se for dano por região (feridas que atingem órgão; o pedido original da spec fala de "levar golpe dependendo de onde pegar"), os órgãos têm uso direto e os músculos não. **Sem esse destino, não recomendo começar.**
3. **Ordem.** Esqueleto de verdade (costelas, esterno, escápula, pelve, vértebras, carpo, tarso) primeiro: é o que sustenta os outros dois níveis e fecha os pontos fracos dos ossos de hoje.

## Como se testa quando existir

- O slider tem um passo por nível, na ordem acima (`mannequin-levels.test.ts` já confere a ordem e que a opacidade da pele só diminui).
- Cada peça de músculo e órgão tem massa que bate com a da ICRP 89 do sexo e da idade do corpo (tolerância declarada), fica dentro da pele no repouso (o teste de raio de `mannequin-levels.test.ts`, que vale para
  qualquer peça nova) e não atravessa osso nem outra peça.
- Zero alocação por quadro (`mannequin-alloc.test.ts` já roda com o nível dos ossos ligado) e descarte de tudo (`mannequin-dispose.test.ts`).
- Peça por peça com print do corpo do palco em cada nível, de frente e de lado, parado e em passada.
