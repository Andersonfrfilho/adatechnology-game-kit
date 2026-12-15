# 027 — Níveis do corpo: ossos, músculos e órgãos

Pedido do dono (2026-12-14), para a sala do boneco anatômico (`mannequin_area`): "testes de níveis do corpo, como mostrar esqueleto (ossos) e órgãos, não existe; seria um range de níveis".
Em 2026-12-15 o dono decidiu: anatomia real, não "parecida" (§1), com as malhas do **BodyParts3D** (DBCLS), em três PRs: ossos, músculos, órgãos.

**Estado: os níveis de ossos (PR 1), músculos (PR 2) e órgãos (PR 3) estão feitos.** Este arquivo deixou de ser rascunho: é o registro do que foi feito.

## O que foi feito (PR 1: ossos de verdade)

- **Licença conferida**: o README oficial (https://dbarchive.biosciencedbc.jp/data/bodyparts3d/LATEST/README_e.html, licença atualizada em 2025-02-25) diz **CC BY 4.0**, só atribuição.
  Atribuição, com as palavras do licenciante: "BodyParts3D, © The Database Center for Life Science licensed under CC Attribution 4.0 International". Ela está no asset
  (`source.attribution`), em `ANATOMY_CREDITS`, em `packages/game-characters-three/CREDITS.md` (que vai no pacote) e na sala (métrica "Créditos da anatomia"); um teste confere
  as quatro. O Z-Anatomy não foi usado (tem modelos NC).
- **Ferramenta offline** `tools/anatomy-asset` (README lá): lê os OBJ da release 4.0 (árvore PART-OF, redução de 99 %) como dados não confiáveis (só `v` e `f`, limite de tamanho,
  índices conferidos), escolhe as peças, mede os marcos, reduz (meshoptimizer) e grava `src/mannequin/anatomy/asset.generated.ts`: 148 peças (as do lado direito são o espelho
  das do esquerdo), 20.192 triângulos, 30.920 desenhados, 182.862 bytes binários (posições em 16 bits na caixa de cada peça, índices em 16 bits).
- **Peças**: crânio (frontal, parietais, occipital, temporais, esfenoide, etmoide, vômer, maxilas, zigomáticos, nasais, lacrimais, palatinos, conchas) e mandíbula, hioide; coluna
  de C1 a L5 com os discos intervertebrais e o sacro (o cóccix e os dentes não existem no BodyParts3D 4.0); 12 pares de costelas, cartilagens costais 1 a 7, manúbrio, corpo do
  esterno e xifoide; clavícula, escápula, osso do quadril; úmero, ulna, rádio, os 8 ossos do carpo, metacarpos e falanges; fêmur, patela, tíbia, fíbula, os 7 ossos do tarso,
  metatarsos e falanges dos artelhos.
- **Registro em cada corpo** (`anatomy/register.ts`): cada grupo de peças tem um referencial medido no BodyParts3D a partir dos mesmos marcos que o esqueleto puro tem (centro da
  cabeça do fêmur e do úmero por esfera, epicôndilos, maléolos, estiloides, discos L5-S1, T12-L1 e C7-T1, côndilos occipitais, incisura jugular, articulação esternoclavicular).
  No corpo, o mesmo referencial sai das juntas da pose de referência; ao longo, a razão dos comprimentos; através dos ossos longos, a razão da largura das pontas
  (`sections.joints`), **nunca maior que a razão da pele do membro** (`sections.<membro>` sobre o perfil da pele do BodyParts3D na mesma fração): o corpo magro guarda os ossos
  dentro dele; no tronco, a razão da pele em cada nível (`sections.torso`), **nunca maior que a do comprimento** (a gordura fica por fora das costelas); o dorso do pé pela altura
  dos anéis da sola; a cabeça pela largura, altura e comprimento, e a face pela face do corpo (`faceLandmarksOf`: profundidade do gnátio, do subnasal e do násio; larguras bizigomática e bigoníaca, K16S), cada uma na altura do ponto medido na pele do BodyParts3D. Estatura, sexo, idade e compleição entram por essas medidas do corpo. Cada osso é filho rígido do nó da sua
  junta (peso 1: custo zero por quadro); o rádio gira em torno do seu eixo de pronação com o ângulo do antebraço.
- **Carga sob demanda**: o asset é um chunk separado (`import()`), carregado na primeira vez que um nível o mostra, e cada corpo monta as peças uma vez; `dispose` libera tudo
  (§8). `preloadAnatomy()` carrega antes (tela de carregamento, banco de custo).
- **Custo** (shapes-bench, gravado; o banco passou a não contar material desligado, que não é desenhado): corpo médio, nível `skin` 118 chamadas; nível `skeleton`
  62 chamadas e 32.668 triângulos (58 malhas de osso e cartilagem, uma por junta e camada, 30.924 triângulos, e o que resta visível); nível `skin_translucent` 126 chamadas e
  ~71.600 triângulos (a pele translúcida sobre os ossos). Não há custo de CPU por quadro além dos dois pivôs do rádio. É um nível de visualização da sala: para muitos corpos no
  jogo (raio-X), juntar os ossos num `SkinnedMesh` rígido (peso 1 por vértice) cortaria as 58 chamadas a 1 ou 2.
- **Sem z-fighting** (§13, no modo de profundidade do jogo): as peças `sided` param a 1 mm da linha média (o parietal do BodyParts3D passava 7 mm e brigava com o seu espelho)
  e os discos intervertebrais ficam 3 mm para dentro da borda dos corpos vertebrais.
- **Olhos**: são tecido mole; somem no nível de ossos (órbitas vazias).

### Simplificações do kit achadas (não são do registro; ficam registradas, não remendadas)

`tests/fixtures/anatomy-skin-ledger.json` guarda, peça por peça, quanto o osso sai da pele além da tolerância declarada (3 mm), com o porquê; o teste reprova se passar e se a
entrada ficar maior que o necessário (a lista só diminui).

- **Ombro**: a junta do ombro do kit fica na altura do acrômio (`shoulderHeight`), ~3,5 cm acima do centro glenoumeral anatômico, e a pele fecha 2 a 3 cm acima dela:
  acrômio e ponta da clavícula saem até 19 mm (escápula até 25 mm com o braço em movimento).
- **Cabeça**: a pele da cabeça é um crânio lofado com nariz de elipsoides. Até o rosto por sexo e idade (#888) a face era escalada pelas razões do crânio e, na criança, saía
  até 17 mm (mandíbula; maxila 16, nasal 14). Com a face registrada pelos pontos da face do corpo, maxila, nasal, mandíbula, vômer, lacrimal, concha e frontal ficam dentro da
  tolerância; sobram o arco zigomático e o zigomático (5,5 mm), o occipital (4 mm) e o parietal, porque a altura da cabeça segue uma razão só do vértice ao queixo e esses pontos
  caem alguns milímetros fora das alturas onde a cabeça do kit estreita. No BodyParts3D o occipício fica a 0,40 do comprimento da cabeça atrás dos côndilos; o kit estima 0,58 (`behindJoint`) e o desenho centra a cabeça na junta.
  A junta da cabeça do kit fica ~1,65 cm mais alta que os côndilos em relação ao queixo.
- **Pescoço**: a base do pescoço do kit desce 7,9 cm de C7 à incisura; no BodyParts3D, 4,5 cm. A articulação esternoclavicular do kit fica ~4,4 cm acima da incisura.
- **Pé**: o calcanhar lofado arredonda abaixo de `heelHeight`, onde a tuberosidade do calcâneo ainda está (sai até 11 mm); o tornozelo do corpo magro é fino em volta do tálus.
- **Antebraço**: o kit gira o antebraço em torno da linha do centro do cotovelo ao centro do punho (meio dos estiloides); no corpo real o rádio e o carpo giram em torno
  da cabeça da ulna. O rádio vai com a mão e a ulna fica: o semilunar se afasta da cabeça da ulna 3 mm com o antebraço neutro, 16 mm a 75° de pronação e 21 mm a 80° de
  supinação (`ulnaCarpusGapMm` no livro, só diminui). A causa é o eixo da junta `forearm` do esqueleto puro (`game-characters/src/skeleton`), não o registro.
- **Clavícula**: o pivô `clavicle` do esqueleto puro fica ~4,4 cm acima da articulação esternoclavicular onde a clavícula é posta: uma elevação da clavícula (os clipes de
  ataque a usam; as sequências de demonstração não) desloca a ponta medial (~6 mm a 7,7°, ~2,3 cm a 30°). A causa é o pivô no esqueleto puro, que deveria ficar na
  esternoclavicular.
- **Membros**: as peles são elipses; os pontos ósseos subcutâneos (maléolo lateral, patela, crista ilíaca, estiloide do rádio, pisiforme) saem 5 a 8 mm.

### Testes (CI, `packages/game-characters-three/tests/anatomy-skeleton.test.ts`)

Os níveis e as peças obrigatórias existem; nada é montado antes do nível; os ossos ficam dentro da pele em todas as sequências de demonstração (seis corpos, tolerância e
livro acima); cada osso longo vai de uma junta à outra em todas as poses; os ossos das duas pernas, e dos braços com o tronco, não se atravessam (mais de 4 mm); sem z-fighting;
`dispose` libera cada geometria; a atribuição CC BY está no asset, no pacote e no `CREDITS.md`; o `follow` por quadro não usa `Math.hypot`, `set` nem `applyQuaternion`.
`mannequin-alloc` e `mannequin-alloc-inlined` rodam com o nível ligado e montado. Prints: `examples/characters-test-area/anatomy-levels.mjs` (frente, lado e costas, parado e
andando, por nível e corpo).

## O que foi feito (PR 2: músculos de verdade)

- **Malhas.** 74 músculos do lado esquerdo (o direito é o espelho), da árvore IS-A da release 4.0 do BodyParts3D. Quatro que a 4.0 não tem (grande dorsal FMA13357,
  reto do abdome FMA9628, masseter FMA48996, temporal FMA48993; nem na IS-A nem na PART-OF) estão na **release 3.0** (2011-09-15, mesma base, mesma licença CC BY 4.0
  pela página de licença do dbarchive): grande dorsal esquerdo FMA13359, reto do abdome esquerdo FMA13378, partes superficial FMA49002 e profunda FMA49005 do masseter,
  temporal esquerdo FMA49008. Nenhum ficou de fora; nada inventado. A 3.0 é outra malha do mesmo corpo e entra alinhada à 4.0 por semelhança nos ossos que as duas têm
  (`tools/anatomy-asset/src/align.ts`: cabeça 0,1 mm, tronco 5,1 mm de erro).
- **Como seguem o esqueleto.** Cada músculo tem uma cadeia de grupos (o bíceps: cintura escapular, úmero, rádio; o gastrocnêmio: fêmur, perna, pé; os flexores dos
  dedos: até as falanges de cada dedo). Cada vértice se move entre dois grupos dela, com peso: o osso mais próximo e o seguinte (a origem fica no osso de onde nasce,
  mesmo passando da junta ao longo do músculo), ou, nos músculos só do tronco, o nível da coluna ao longo do músculo. No quadro o vértice vai para
  `posição + R (p0 − referência)` de cada junta, com a posição e a orientação posadas da junta: é o mesmo movimento que o nó dá aos ossos, sem deslocamento fixo. O
  ombro que descer no esqueleto leva os músculos junto. Uma malha para o corpo todo (uma chamada de desenho), CPU, buffers feitos uma vez (`anatomy/muscles.ts`).
- **Espessura.** Nos membros, a seção do músculo em volta do osso é a do osso vezes o fator de músculo do corpo (`muscleScaleOf` em `game-characters`, dados em
  `muscle-mass.json`), limitada pela pele do membro: sexo por Janssen et al. 2000 (33,0 contra 21,0 kg; 38,4 % contra 30,6 % da massa; a mulher com 40 % a menos em cima e 33 % a menos
  embaixo, o que fecha os 21,0 kg), idade pela taxa de Mitchell et al. 2012 (PMC3429036: "The median of values of rate of loss reported across studies is 0.47% per year in men and 0.37%
  per year in women", e 0,80–0,98 %/ano nos homens e 0,64–0,70 %/ano nas mulheres aos 75) a partir do fim da quinta década (Janssen), e musculatura pelas
  circunferências de força já gravadas no kit. O fator multiplica o raio (raiz da massa: a massa é seção vezes comprimento).

### Testes (CI, `anatomy-muscles.test.ts`)

O nível só monta quando aparece, sobre os ossos; os músculos de cada região estão nos corpos da grade; o membro forte tem músculo mais grosso que o fraco e o velho mais
fino que o jovem; os músculos ficam dentro da pele nas poses de demonstração nos 23 corpos da grade, à tolerância de 3 mm e ao livro
(`tests/fixtures/anatomy-muscle-ledger.json`, que só desce, com o porquê de cada grupo: ombro e escápula como nos ossos, quadril e coxa, antebraço, perna e pé, cabeça);
no repouso ficam onde o registro pôs; cada músculo fica nos seus ossos quando as juntas se movem (reprova o código que dividia o músculo pelo eixo: a origem do adutor magno
ia 5 cm com o fêmur); nenhum rasga (aresta mais de 8 vezes o repouso); faces rentes contra o livro do z-fighting (dívida aberta, ver abaixo); `dispose` libera tudo;
crédito da 3.0. `mannequin-alloc` roda com o nível de músculos ligado. O custo de desenho do nível está em `tools/shapes-bench/cost-baseline.json`.

### Dívidas abertas

- **Z-fighting residual.** A passada de `separate.ts` levou as faces rentes de 34, 28 e 26 para 14, 14 e 2 (homem médio, criança, mulher cheia, em repouso). O resto são
  lascas de 5 a 40 mm², a menos de 1 mm, que o registro de cada corpo faz onde uma lâmina fina passa entre dois mapas de grupo. O §13 pede zero para peça nova: está no
  livro como dívida, não como tolerância.
- **Músculos fora da pele.** Os maiores ficam no ombro e na escápula (até 34 mm), pela mesma simplificação do ombro dos ossos. Devem descer com o PR do ombro.

## O que foi feito (PR 3: órgãos de verdade)

- **Malhas.** Do BodyParts3D, escolhidos pelo id FMA (`tools/anatomy-asset/src/parts.ts`, `ORGANS`): encéfalo (giros, cerebelo, ponte, bulbo e mesencéfalo da PART-OF 4.0), coração (parede, FMA7274),
  os cinco lobos dos pulmões (dois à esquerda, três à direita), traqueia e brônquios principais, esôfago, diafragma, fígado, estômago, baço (IS-A), pâncreas, rins, duodeno, jejuno, íleo,
  cólons ascendente, transverso e descendente, reto, bexiga e próstata. A 4.0 não tem superfície fechada dos lobos dos pulmões, do fígado, da parede do coração, do jejuno e do íleo:
  vêm da **3.0**, alinhada à 4.0 por uma semelhança ajustada só nos ossos axiais (5,2 mm de erro, escala 0,981).
- **Falta: útero e ovários.** O BodyParts3D é um corpo masculino; nem a 4.0 (PART-OF e IS-A) nem a 3.0 têm útero ou ovários. A massa deles está em `organ-mass.json` (ICRP 89), mas não
  há malha de fonte aberta compatível: a mulher fica sem órgão reprodutor desenhado (a próstata só aparece no homem). Não foi inventado.
- **Massa.** `organMassOf` (`game-characters`, dados em `organ-mass.json`): ICRP 89, Tabela 2.8, por sexo e nas idades da tabela (recém-nascido, 1, 5, 10, 15 anos e adulto), lida em
  Lee et al. 2010, *Phys Med Biol* 55(2):339, Tabela 5 (PMC2800036), que dá a massa do fantasma e a diferença para a ICRP: a ICRP é massa / (1 + diferença). O PDF da ICRP não abriu.
  Cada órgão é escalado em volta do próprio centro, depois do registro, até o volume da massa na densidade do tecido (a parte desenhada sobre a parte pesada, quando o BodyParts3D
  desenha só a superfície). Diafragma, traqueia e brônquios não são pesados.
- **Como seguem o corpo.** Como os músculos (`anatomy/muscles.ts`, agora `buildSkinned` para as duas camadas): cada vértice entre dois níveis da coluna (crânio, pescoço, tórax,
  lombar, pelve). Uma malha e uma chamada de desenho para todos os órgãos; cor por tecido no vértice sob um `MeshPhysicalMaterial` (rugosidade 0,5, verniz e brilho de veludo de leve
  no lugar da subsuperfície).
- **Respiração.** `setBreath(0..1)`: o domo do diafragma desce e as bases dos pulmões com ele, sem animar. Excursão no limite inferior do normal da respiração calma, 1,0 cm no homem
  e 0,9 cm na mulher (Boussuges et al. 2009, *Chest* 135(2):391, PMID 19017880, resumo); a média do artigo não foi lida.
- **Raiz achada no registro do tórax.** O perfil da pele do tronco do BodyParts3D contava os braços encostados como largura do tronco (escala de 0,677 no tórax): os órgãos do peito
  entravam com dois terços do volume e a escala da ICRP os empurrava para fora. `armFree` (`tools/anatomy-asset/src/landmarks.ts`) mede a largura onde o braço encosta pela caixa
  torácica mais as partes moles; os livros dos ossos e dos músculos desceram com isso (escápula 25,5 → 24,5 mm, deltoide, trapézio, romboides), menos o grande dorsal (+1 mm na
  adolescente) e uma lasca a mais no z-fighting do homem andando, registrados com o porquê.
- **Ordem da redução.** O simplificador do meshoptimizer 0.18 (WebAssembly) dá à mesma peça um resultado diferente conforme as chamadas feitas antes: reduzir os órgãos primeiro
  mexia 0,15 mm no crânio. Os órgãos são reduzidos depois dos ossos e dos músculos, que ficam iguais aos de antes.

### Testes (CI, `anatomy-organs.test.ts`)

Monta só quando o nível aparece; todos os órgãos nos corpos da grade, a próstata só no homem, uma chamada de desenho; a massa de cada órgão bate com a ICRP 89 a 1 % em nove corpos
(homem, mulher, criança, idosos, magra, cheio, forte, adolescente); o fígado e o coração da criança e da mulher menores que os do homem; dentro da pele, sem atravessar osso e sem
entrar em outro órgão além da tolerância de 3 mm e do quanto o próprio BodyParts3D sobrepõe (no asset, `organOverlapsMm`), com o livro `anatomy-organ-ledger.json`, que só desce e diz
o porquê; seguem o tronco curvado; respiração; z-fighting contra o livro; `dispose`; crédito da 3.0.

### Dívidas abertas

- **Órgãos que crescem uns nos outros.** Escalado sozinho à massa da ICRP, um órgão entra no vizinho (rins no fígado e no baço até 20 mm, ponta do coração no fígado pela cúpula do
  diafragma). Falta empacotar os órgãos crescidos uns contra os outros.
- **Cabeça da criança.** O encéfalo da criança de 6 anos na massa da ICRP sai até 14 mm pela coroa: o crânio do kit para essa idade tem 86 a 88 % do comprimento do adulto, e a
  cabeça real perto de 89 % de circunferência. A correção é a proporção da cabeça da criança no corpo, não o encéfalo.
- **Útero e ovários**, sem malha (acima).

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

## Decisões (tomadas pelo dono em 2026-12-15)

O texto abaixo era a proposta; a decisão foi carregar as malhas do BodyParts3D (CC BY 4.0, só atribuição, sem obrigação de licença no resto do repositório), não o Z-Anatomy.


1. **Licença.** Z-Anatomy é CC BY-SA 4.0 (e o BodyParts3D de 2009 era CC BY-SA 2.1 JP; o atual é CC BY 4.0, só com atribuição, ver acima): uma malha tirada de uma CC BY-SA e posta no kit (ou numa forma derivada dela) obriga o que sair com ela a levar a mesma licença e a citação. O caminho que não obriga: **usar as
   malhas só como régua** (medir posição, razão de eixos e volume delas, gravar os números com a fonte em JSON) e desenhar as formas no kit por ajuste a esses números, como já se faz com as seções de pele. Recomendo esse.
   Se o dono preferir carregar as malhas, é decisão de licença do repositório inteiro, e vai para ele antes de qualquer arquivo entrar.
2. **Quanto vale.** Músculos e órgãos entram para quê no jogo? Se for só a sala de teste e o ensino da anatomia, o custo (pesquisa de dados, ~100 peças por corpo, esqueleto com caixa torácica antes) é alto para a
   utilidade. Se for dano por região (feridas que atingem órgão; o pedido original da spec fala de "levar golpe dependendo de onde pegar"), os órgãos têm uso direto e os músculos não. **Sem esse destino, não recomendo começar.**
3. **Ordem.** Esqueleto de verdade (costelas, esterno, escápula, pelve, vértebras, carpo, tarso) primeiro: é o que sustenta os outros dois níveis e fecha os pontos fracos dos ossos de hoje.

## Como se testa (músculos e órgãos, PRs 2 e 3)

- O slider tem um passo por nível, na ordem acima (`mannequin-levels.test.ts` já confere a ordem e que a opacidade da pele só diminui).
- Cada peça de músculo e órgão tem massa que bate com a da ICRP 89 do sexo e da idade do corpo (tolerância declarada), fica dentro da pele no repouso (o teste de `anatomy-skeleton.test.ts`, que vale para
  qualquer peça nova) e não atravessa osso nem outra peça.
- Zero alocação por quadro (`mannequin-alloc.test.ts` já roda com o nível dos ossos ligado) e descarte de tudo (`mannequin-dispose.test.ts`).
- Peça por peça com print do corpo do palco em cada nível, de frente e de lado, parado e em passada.
