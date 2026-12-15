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
- **Tamanho e massa.** A seção do membro já tem circunferência medida; o músculo é a parte dela que não é osso nem gordura. Massa total e por região: Janssen, Heymsfield, Wang e Ross (2000), "Skeletal muscle mass and distribution in 468 men and women aged 18-88 yr",
  *J Appl Physiol* 89(1):81-88, PMID 10904038 (https://pubmed.ncbi.nlm.nih.gov/10904038/), DOI 10.1152/jappl.2000.89.1.81: massa muscular esquelética por ressonância de corpo inteiro em 468 pessoas, por sexo, idade e região
  (o resumo confirma: homens com mais músculo que mulheres, diferença maior na parte superior; perda com a idade, sobretudo nas pernas depois dos 50; peso e altura explicam ~50% da variância; **não confirmado** que o artigo traga uma "curva por sexo" nem a razão tronco/membros: conferir no texto). Volume por músculo da perna:
  Handsfield, Meyer, Hart, Abel e Blemker (2014), "Relationships of 35 lower limb muscles to height and body mass quantified using MRI", *J Biomech* 47(3):631-638: volumes de 35 músculos em 24 indivíduos
  **de 12 a 51 anos, sem patologia** (não "adultos"; descrito por Noble et al. 2017, BMC Neurology 17:223, e usado por Rajagopal et al. 2016 para as forças máximas); o volume total do membro acompanha altura (R² 0,64), massa (R² 0,85) e altura x massa (R² 0,92). DOI e PMID **não confirmados** nesta checagem.
- **Forma e arquitetura.** Comprimento de fibra e área de seção fisiológica: Ward, Eng, Smallwood e Lieber (2009), "Are current measurements of lower extremity muscle architecture accurate?",
  *Clin Orthop Relat Res* 467(4):1074-1082, DOI 10.1007/s11999-008-0594-8, PMC2650051: 27 músculos dissecados de 21 membros inferiores de cadáver (perna; o ângulo de penação aparece no uso que Rajagopal 2016 faz desse dado, não conferido no resumo do artigo);
  Holzbaur, Murray e Delp (2005), "A model of the upper extremity for simulating musculoskeletal surgery and analyzing neuromuscular control", *Ann Biomed Eng* 33(6):829-840, DOI 10.1007/s10439-005-3320-7, PMID 16078622: membro superior inteiro
  (ombro ao dedo, 15 graus de liberdade, 50 compartimentos musculares), não só "braço". Origem e inserção: o modelo `gait2392` do OpenSim (criado por Thelen, Seth, Anderson e Delp; 92 atuadores de 76 músculos de perna e tronco, com base em
  Delp et al. 1990, https://opensimconfluence.atlassian.net/wiki/spaces/OpenSim/pages/53086215), Delp, Loan, Hoy, Zajac, Topp e Rosen (1990), "An interactive graphics-based model of the lower extremity to study orthopaedic surgical procedures",
  *IEEE Trans Biomed Eng* 37(8):757-767, DOI 10.1109/10.102791, e Rajagopal, Dembia, DeMers, Delp, Hicks e Delp (2016), "Full-body musculoskeletal model for muscle-driven simulation of human gait", *IEEE Trans Biomed Eng* 63(10):2068-2079,
  DOI 10.1109/TBME.2016.2586891, PMC5507211 (modelo em https://simtk.org/home/full_body). O programa OpenSim é Apache 2.0 (segundo artigo de 2018, não conferido no repositório); a **licença dos arquivos de modelo (gait2392, Rajagopal) não foi confirmada**:
  ler a licença de cada download antes de gravar números deles. OpenSim: https://opensim.stanford.edu.
- **Como escala.** Estatura: comprimento do músculo acompanha o do segmento onde ele se prende (já vem do esqueleto). Compleição (`build`): a massa muscular do corpo vai com `muscularity` (`weak`, `medium`, `strong`, que já
  existem em `measures.ts`) e o excesso de massa vai para gordura sobre o músculo, não para o músculo. Idade: sarcopenia (a massa muscular cai com a idade adulta; Janssen 2000 traz a curva por sexo) e, na criança, músculo
  proporcionalmente menor (ICRP 89, tabelas de massa por idade).

## O que os órgãos precisam

- **Quais (primeira rodada).** Cérebro, coração, pulmões (direito com 3 lobos, esquerdo com 2), fígado, estômago, baço, rins, pâncreas, intestino delgado e grosso, bexiga, útero e ovários (mulher adulta), próstata (homem
  adulto). Os que são de um só sexo só aparecem nele (como `chestFront.form` já faz com mama e peitoral).
- **Massa e volume por sexo e idade.** ICRP Publication 89 (2002), *Basic Anatomical and Physiological Data for Use in Radiological Protection: Reference Values*, *Ann ICRP* 32(3-4) (ed. J. Valentin; título e ano conferidos; ISBN 9780080442662): valores de referência
  para homem e mulher em seis idades (recém-nascido, 1, 5, 10, 15 anos e adulto); a existência de tabela de massa de órgão por idade e sexo (Tabela 2.8, citada por terceiros) foi confirmada só por fontes secundárias, o texto original não foi aberto. Forma e posição de referência: os fantasmas de referência da ICRP Publication 110 (2009), *Adult Reference Computational Phantoms*, *Ann ICRP* 39(2) (voxels; que sejam de tomografia e com órgãos ajustados à massa da 89 **não foi
  conferido** nesta checagem), e os da ICRP Publication 143 (2020), *Paediatric Reference Computational Phantoms*, *Ann ICRP* 49(1) (recém-nascido, 1, 5, 10 e 15 anos, mesma estrutura de voxels e identificadores de tecido da 110;
  https://icrpaedia.org/ICRP_Publication_143). Densidade do tecido (para passar de massa a volume): ICRU Report 46 (1992), *Photon, Electron, Proton and Neutron Interaction Data for Body Tissues* (traz composição elementar e densidades;
  https://www.icru.org/report/photon-electron-proton-and-neutron-interaction-data-for-body-tissues-report-46/); que a 89 também traga densidade de órgão **não foi confirmado**.
- **Posição e forma.** Duas fontes abertas de malhas, com a ressalva de licença abaixo:
  - **Visible Human Project** (National Library of Medicine, 1994 e 1995): cortes de dois cadáveres (homem, 1994, 1.871 cortes de 1 mm; mulher, 1995, 5.189 cortes de 0,33 mm) em fotografia de crio-corte, tomografia e ressonância; a NLM o chama de acervo de domínio público e, desde 2019, não exige mais
    contrato de licença (https://www.nlm.nih.gov/research/visible/visible_human.html; o catálogo data.gov lista outra licença, ODbL: conferir a página de termos da NLM antes de redistribuir); serve de verdade para conferir onde cada órgão está
    em relação ao esqueleto.
  - **BodyParts3D / Anatomography** (Mitsuhashi, Fujieda, Tamura, Kawamoto, Takagi e Okubo 2009, *Nucleic Acids Res* 37(Database issue):D782-D785, DOI 10.1093/nar/gkn613, PMID 18835852; DBCLS): modelo de corpo inteiro de um homem adulto (japonês, pelo modelo
    TARO em que se baseia; a **idade de 20 anos não foi confirmada**); o artigo de 2009 fala em 382 conceitos, e a Wikipedia em 1.523 peças na versão 3.0 (hoje versão 4.0, malhas OBJ). **Licença: a de 2009 era CC BY-SA 2.1 JP, mas o README
    atual (https://dbarchive.biosciencedbc.jp/data/bodyparts3d/LATEST/README_e.html, de 2025) diz CC BY 4.0** (a licença foi atualizada em 2011; a Wikipedia e o repositório do Z-Anatomy ainda citam CC BY-SA 2.1 JP). Confirmar por versão baixada.
  - **Z-Anatomy** (https://github.com/Z-Anatomy/Models-of-human-anatomy; feito sobre o BodyParts3D, definições vindas da Wikipedia em CC BY-SA 3.0; o repositório afirma CC BY-SA 4.0 para todo o conteúdo e o código, com
    exceções declaradas, como Rim em CC BY-NC 4.0 e Ouvido Interno em CC BY-NC-SA 4.0): licença **CC BY-SA 4.0**. Que use a nomenclatura da Terminologia Anatômica **não foi confirmado**.
- **Como escala.** Os órgãos não crescem com a estatura inteira: seguem a massa dada pela ICRP 89 para o sexo e a idade, e a posição vem do esqueleto (o fígado fica sob a cúpula do diafragma, preso às costelas
  inferiores; os rins à altura de T12-L3; o coração entre os pulmões atrás do esterno). Para a caixa torácica ficar de verdade (hoje não há costelas), o esqueleto precisa ganhar costelas e esterno antes dos órgãos.
  Compleição: o volume do órgão não muda com a gordura (só a seção da pele muda); o intestino e o fígado seriam exceção, com faixa para obesidade: **não confirmado** que a ICRP 89 dê essa faixa (ela dá valores de referência por sexo e idade); sem fonte, não entra.

## Decisões que o dono precisa tomar

1. **Licença.** Z-Anatomy é CC BY-SA 4.0 (e o BodyParts3D de 2009 era CC BY-SA 2.1 JP; o atual é CC BY 4.0, só com atribuição, ver acima): uma malha tirada de uma CC BY-SA e posta no kit (ou numa forma derivada dela) obriga o que sair com ela a levar a mesma licença e a citação. O caminho que não obriga: **usar as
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
