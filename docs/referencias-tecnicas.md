# Referências técnicas dos revisores

Fontes que os revisores especialistas (`.claude/agents/`) usam para julgar o kit. Regras de uso:

- **Número vem da fonte, nunca da memória.** Ao citar um limite (amplitude de junta, resistência de material, orçamento de quadro), o revisor dá a
  obra e o capítulo ou a tabela. Sem a fonte à mão, ele diz "não conferido" em vez de chutar.
- **Fonte não manda mais que regra do kit.** Se um livro e o `CLAUDE.md` divergem, vale o `CLAUDE.md`; o revisor aponta a divergência para o dono decidir.
- **Referência nova entra aqui**, na seção do time, com o que ela decide (uma linha). Link quebrado ou obra que ninguém usou sai.

## Anatomia e biomecânica (`revisor-anatomia`)

- Kapandji, A. I. *The Physiology of the Joints*, vols. 1–3 (membro superior, membro inferior, coluna): eixos e amplitudes de cada articulação.
- Neumann, D. A. *Kinesiology of the Musculoskeletal System*: músculos, alavancas, cadeia cinemática do ombro à mão.
- Norkin, C. C.; White, D. J. *Measurement of Joint Motion: A Guide to Goniometry*: tabelas de amplitude normal por junta (base do `BODY_JOINT_LIMITS` da A19).
- American Academy of Orthopaedic Surgeons. *Joint Motion: Method of Measuring and Recording* (1965): a tabela clássica de amplitudes (cotovelo 0–150° bate com `ARM_JOINT_LIMITS`).
- Perry, J.; Burnfield, J. M. *Gait Analysis: Normal and Pathological Function*: fases da marcha, apoio e balanço, marcha patológica.
- Winter, D. A. *Biomechanics and Motor Control of Human Movement*: centro de massa, momentos nas juntas, transferência de peso.
- Napier, J. R. "The prehensile movements of the human hand", *Journal of Bone and Joint Surgery* 38-B (1956): pegada de força × pegada de precisão.
- Feix, T. et al. "The GRASP Taxonomy of Human Grasp Types", *IEEE Transactions on Human-Machine Systems* (2016): o tipo de pegada de cada objeto.
- NASA-STD-3001 / *Man-Systems Integration Standards* (NASA-STD-3000), vol. I, cap. 3: antropometria e alcance.
- Fleisig, G. S. et al. "Kinetics of baseball pitching with implications about injury mechanisms", *American Journal of Sports Medicine* 23 (1995): as fases do arremesso por cima (preparação, armar, aceleração, soltura, seguimento) e as posições do ombro e do cotovelo em cada uma (TA.5.0).
- Mogale, N.; Sonenblum, S. E. et al. "A novel approach for quantitative imaging of the seated anatomy of the buttocks using ultrasound and MRI", *Frontiers in Physics* 11:1209538 (2023): espessura do tecido sob a tuberosidade isquiática sentado (5,39 ± 0,93 cm sem carga), o limite do glúteo pendurado sob a coxa flexionada (`mannequin-gluteal-flexion`).
- Posturas no chão (`game-characters`, `skeleton.ground`): Hemmerich, A. et al. "Hip, knee, and ankle kinematics of high range of motion activities of daily living", *J Orthop Res* 24(4):770-781 (2006), doi:10.1002/jor.20114 (agachar com calcanhar no chão e na ponta, ajoelhar, sentar de pernas cruzadas); Ganokroj, P. et al. *BMC Musculoskelet Disord* 22:618 (2021), doi:10.1186/s12891-021-04487-z, Tabela 3 (quadril sentado de pernas cruzadas: flexão 87,7°, abdução 28,9°, rotação externa 62°); Yamasaki, H. et al. *Rigakuryoho Kagaku* 25(2):209-212 (2010) e Kasuyama, T. et al. *J Phys Ther Sci* 21:195-199 (2009) (dorsiflexão do tornozelo e o agachamento profundo); Schwickert, L. et al. *Aging Clin Exp Res* 28(2):277-287 (2016) (deitado → em pé: mediana 3,7 s aos 20–50 anos, 5,7 s acima de 60); VanSant, A. F. *Phys Ther* 68(2):185-192 (1988) (padrões de levantar do chão).
- *Sensors* 21(23):7882 (2021), doi:10.3390/s21237882 (31 boxeadores, sensores de punho a 1000 Hz): fases do soco (golpe, contato, retração) por nível, em ms com DP; o giro do tronco começa 0,1–0,2 s antes do golpe (`strike-timing.json`).
- Dinu, D.; Louis, J. "Biomechanical analysis of the cross, hook, and uppercut in junior vs. elite boxers", *Frontiers in Sports and Active Living* 2:598861 (2020), doi:10.3389/fspor.2020.598861 (PMC7739747): ângulo do joelho no uppercut.
- Estudo de cinemática do soco no boxe e no sanda, PMC11466798 (2024): velocidades angulares de pico de quadril, tronco, ombro e cotovelo; ordem quadril, ombro, cotovelo, punho do direto.
- Dunn, E. C. et al., *PLoS One* 12(12):e0188675 (2017), doi:10.1371/journal.pone.0188675: tempo de quique do boxeador por round (guarda parada, `stances.json` `idle`).
- Farley, C. T. et al. "Hopping frequency in humans", *Journal of Applied Physiology* 71(6):2127 (1991), doi:10.1152/jappl.1991.71.6.2127: frequência preferida de quique (2,2 Hz).
- OpenStax, *Clinical Nursing Skills*, 15.6 Respiration: frequência respiratória do adulto em repouso, 12–20/min (respiração da guarda).
- Dueren, A. L.; Vafeiadou, A.; Edgar, C.; Banissy, M. J. "The influence of duration, arm crossing style, gender, and emotional closeness on hugging behaviour", *Acta Psychologica* 221:103441 (2021): os dois arranjos do abraço, cruzado (um braço por cima do ombro, o outro por baixo) e pescoço-cintura (um por cima dos ombros, o outro na cintura), base do `overUnder` das interações (S11 do catálogo).
- BodyParts3D 4.0, The Database Center for Life Science (DBCLS), CC BY 4.0 (`dbarchive.biosciencedbc.jp/data/bodyparts3d`): malhas de um homem adulto de 1,72 m; o conjunto IS-A tem deltoide, bíceps e tríceps, que o PART-OF não tem. A seção do braço e o centro glenoumeral sob o acrômio são medidos nele por `tools/anatomy-asset/src/arm-sections.ts` (`anthropometry.json` › `body.armSections`). É um corpo só, sem dispersão.
- Gray, H. *Anatomy of the Human Body* (1918), fig. 413, corte transversal no meio do braço (domínio público): conferência da parte medial da seção, medida a partir da diáfise.
- Tveter, A. T.; Dagfinrud, H.; Moseng, T.; Holm, I. Health-related physical fitness measures: reference values and reference equations for use in clinical practice. *Arch Phys Med Rehabil* 95 (2014) 1366-1373, tabela 3: o alcance dedos-chão (FTF) de 370 adultos saudáveis; abaixo de 50 anos não tem preditor (R² 0) e a referência é 1,78 cm além do chão, intervalo de predição de 95 % de 22,0 cm. É a norma de `touch_toes` (`game-characters/tests/skeleton-demo-sequences.test.ts`).
- Ludewig, P. M. et al. Motion of the shoulder complex during multiplanar humeral elevation. *J Bone Joint Surg Am* 91(2) (2009) 378-389 (PMC2657311), fig. 5-A: retração e elevação da clavícula no esternoclavicular ao longo da flexão do úmero; lida de 15° a 115° de elevação umerotorácica (retrai 10°, eleva 4,5°) para a cintura de `touch_toes`.
- Esola, M. A. et al. Analysis of lumbar spine and hip motion during forward bending in subjects with and without a history of low back pain. *Spine* 21(1) (1996) 71-78 (resumo): flexão total de 111° = quadril 69,4° + lombar 41,6°; conferência do tronco de `touch_toes` (o total confere, a divisão não).
- Kosinski, R. J. *A literature review on reaction time*, Clemson University (2013), após Welford, A. T. "Choice reaction time: basic concepts", em *Reaction Times*, Academic Press (1980) 73-128: tempo de reação visual simples de adultos jovens, 190 a 250 ms; base dos 220 ms do defensor sem treino no duelo (`clips/duel-timing.json`).
- Mori, S.; Ohtani, Y.; Imanaka, K. "Reaction times and anticipatory skills of karate athletes", *Human Movement Science* 21(2) (2002) 213-230; Ripoll, H. et al. "Analysis of information processing, decision making, and visual strategies in complex problem solving sport situations", *Human Movement Science* 14 (1995) 325-349: o lutador treinado antecipa pela preparação do golpe (os 150 ms do treinado são declarados).
- Smith, M. S.; Dyson, R. J.; Hale, T.; Janaway, L. "Development of a boxing dynamometer and its punch force discrimination efficacy", *Journal of Sports Sciences* 18(6) (2000) 445-450: o direto de trás bate mais forte que o de frente; base das energias dos golpes no duelo.
- Williams, R. *The Animator's Survival Kit*; Thomas, F.; Johnston, O. *The Illusion of Life*: peso, antecipação, arco e tempo do movimento.
- Repositórios e dados: OpenSim (`github.com/opensim-org/opensim-core`, modelos musculoesqueléticos); CMU Graphics Lab Motion Capture Database
  (`mocap.cs.cmu.edu`, captura real para comparar trajetórias).
- **Cabeça na espingarda:** cabeça nivelada (não tombada para o lado) e à frente do tronco, o rosto vai à frente até a coronha e a coronha sobe até o rosto: NRA Women, "Fixing
  Fundamentals: Head Position for Any Firearm Platform" (<https://www.nrawomen.com/content/fixing-fundamentals-head-position-for-any-firearm-platform>); cabeça quase ereta e tronco
  levemente à frente: guia de empunhadura da Savage Arms (<https://savagearms.com/blog/post/the-essential-guide-to-mounting-a-shotgun-perfecting-your-shooting-form>). Nenhuma dá
  graus: o limite de 15° de inclinação lateral dos testes é escolha do kit.
- **Espingarda no ombro:** bochecha na crista da coronha com o olho na linha de mira, coronha no encaixe do ombro, cotovelo de apoio dobrado e
  recolhido sob a arma, mão perto do meio da telha: NRA Family, "3 Shotgunning Tips for Beginners: Body Position"; Shooting Illustrated, "Shotgun
  Shooting: Why Is the Cheekweld Important?" (2020); Ammunition To Go, "Correct Way to Shoulder a Shotgun". Nenhuma dá ângulo do cotovelo: os 35 graus
  mínimos de `long-gun-hands.test.ts` são escolha do kit.
- **Medida da coronha do Remington 870** (`stock-870.ts`): da soleira ao gatilho, 14,0 pol. (355,6 mm) medidas pela Gun Tests num Wingmaster
  (<https://www.gun-tests.com/wp-content/uploads/2020/01/1108-Remington-870-Wingmaster.pdf>); as lojas anunciam de 14 a 14,25 pol. A página da fábrica não dá a medida. As quedas
  da crista variam entre as lojas (1,5 e 2,5 pol. é o mais comum): o perfil foi lido das fotos de lado.
- **Coronhada de arma longa:** pé de trás passa cerca de 50 cm (20 in) à frente com o outro de pivô, a coronha vem em arco horizontal em torno da mão da telha, o braço
  do punho quase esticado, passo, giro e golpe juntos; na estocada de coronha (*smash*) a arma fica sobre o ombro de apoio, paralela ao chão: *Marine Bayonet Training*, FMFM 1-1
  (USMC, 1965), parágrafos 303 a 305 (<https://gutenberg.org/cache/epub/75177/pg75177-images.html>). O manual não dá ângulos nem tempos: o giro do quadril e do tronco, a
  defasagem entre eles e a volta ao mesmo lugar (o manual segue à frente) são escolha do kit (`long-gun-lunge.ts`).

- Porta-placas vestido (`carry-wear.ts`, `VEST`): a placa balística média mede 9,5 x 12,5 pol. (241 x 318 mm), ou seja, ~12 cm para cada lado do meio
  ([Blue Force Gear, PLATEminus, ficha](https://blueforcegear.com/content/SpecSheets/MM-PLATE-4.pdf);
  [Navy SBIR N232-082, ESAPI](https://navysbir.com/n23_2/N232-082-Reference_Legacy_ESAPI_LWP.pdf)), com os cantos de cima cortados para o braço. No
  flanco há só o cummerbund, uma cinta fina que acompanha o contorno do tronco em cada altura; a espessura (6,5 mm) é escolhida, nenhuma fonte aberta a
  dá.

## Monstros, infectados, multidão e bichos (`revisor-monstros`)

- Perry & Burnfield (acima), parte de marcha patológica: como anda um corpo com perna quebrada, pé caído ou quadril travado (base do zumbi ferido).
- Kapandji e Norkin & White (acima): a amplitude normal, para declarar o que a lesão do monstro muda (nunca "sem limite").
- Thomas & Johnston, *The Illusion of Life*: exagero legível sem perder peso.
- Reynolds, C. W. "Flocks, Herds, and Schools: A Distributed Behavioral Model", SIGGRAPH 1987; Reynolds, "Steering Behaviors For Autonomous
  Characters", GDC 1999 (`red3d.com/cwr/steer/`): separação, alinhamento, perseguição, fuga.
- Corrida sem pensar e monte contra o muro (Corredor, `traits.heedless` e `traits.scales` do `game-crowd`): como a MPC fez a pirâmide de *World War Z* (2013), com agentes que em vez de
  desviar sobem uns nos outros e captura de gente subindo rampas e redes: https://www.creativebloq.com/3d/zombie-apocalypse-mpc-create-hordes-undead-10134766 e
  https://www.cgw.com/Publications/CGW/2013/Volume-36-Issue-5-July-August-2013-/Zombie-Tsunami.aspx. Referência de comportamento; as medidas (alturas, parcelas, tempos) são do projeto, sem fonte.
- Helbing, D.; Molnár, P. "Social force model for pedestrian dynamics", *Physical Review E* 51 (1995): pressão e empurrão na multidão.
- van den Berg, J. et al. "Reciprocal Velocity Obstacles for real-time multi-agent navigation", ICRA 2008; RVO2 (`github.com/snape/RVO2`).
- Recast & Detour (`github.com/recastnavigation/recastnavigation`): malha de navegação e busca de caminho.
- Kermack, W. O.; McKendrick, A. G. "A Contribution to the Mathematical Theory of Epidemics", *Proc. Royal Society A* 115 (1927): modelo SIR;
  Munz, P. et al. "When zombies attack!: Mathematical modelling of an outbreak of zombie infection" (2009): o SIR aplicado a zumbis.
- Muybridge, E. *Animals in Motion*; Hildebrand, M. "Symmetrical gaits of horses", *Science* 150 (1965): andaduras dos quadrúpedes.

## Destruição, materiais e efeitos (`revisor-destruicao-vfx`)

- Callister, W. D. *Materials Science and Engineering: An Introduction*; Ashby, M. F. *Materials Selection in Mechanical Design*: resistência,
  módulo, tenacidade e fratura frágil × dúctil por material (confere `game-destruction/src/data/materials.json`).
- ABNT NBR 6118 (concreto armado), já usada pelo `engenheiro-estrutural`.
- O'Brien, J. F.; Hodgins, J. K. "Graphical Modeling and Animation of Brittle Fracture", SIGGRAPH 1999.
- Müller, M.; Chentanez, N.; Kim, T.-Y. "Real Time Dynamic Fracture with Volumetric Approximate Convex Decompositions", SIGGRAPH 2013.
- Kinney, G. F.; Graham, K. J. *Explosive Shocks in Air*: onda de choque, sobrepressão pela distância (forma de Friedlander).
- U.S. DoD UFC 3-340-02 *Structures to Resist the Effects of Accidental Explosions*: carga de explosão em estrutura e distância escalada.
  Lascar e romper o concreto: UFC 3-340-02 (5 dez. 2008), §4-55 "Prediction of Concrete Spalling", Eq. 4-178 (limiar de lascar), 4-179 (limiar de romper),
  4-180a/b (parâmetro Ψ sem e com contato), 4-181a (carga ajustada, `Bf` 0,5 no ar livre e 1,0 no chão), Tabela 4-15a (faixas ensaiadas; Ψ de 0,5 a 14), páginas
  1231 a 1233 (`https://www.wbdg.org/FFC/DOD/UFC/ARCHIVES/ufc_3_340_02.pdf`). O Change 1 (2014) dessa seção foi revogado pelo Change 2 por erro de unidades SI;
  vale o texto de 2008. Usado em `concreteSpall` (`game-destruction/src/blast-wave.ts`). Os dados de origem da curva estão em McVay, M. K. *Spall Damage of
  Concrete Structures*, WES TR SL-88-22 (1988), não lido.
- Reeves, W. T. "Particle Systems — a Technique for Modeling a Class of Fuzzy Objects", SIGGRAPH 1983.
- Stam, J. "Stable Fluids", SIGGRAPH 1999; Bridson, R. *Fluid Simulation for Computer Graphics*: fumaça, fogo e líquido.
- Ericson, C. *Real-Time Collision Detection*; Millington, I. *Game Physics Engine Development*: colisão, contato, repouso.
- Jolt Physics (`github.com/jrouwe/JoltPhysics`, documentação em `jrouwe.github.io/JoltPhysics/`): o motor do kit.
- Akenine-Möller, T. et al. *Real-Time Rendering* (4ª ed.): partículas, transparência, ordenação.

## Histórias, roteiros e NPCs (`revisor-historias-npcs`)

- McKee, R. *Story: Substance, Structure, Style and the Principles of Screenwriting*: causa e efeito, virada, cena.
- Vogler, C. *The Writer's Journey*; Campbell, J. *The Hero with a Thousand Faces*: arcos e papéis recorrentes.
- Propp, V. *Morphology of the Folktale*: funções e papéis (base de história por papéis e batidas).
- Short, T. X.; Adams, T. (orgs.) *Procedural Generation in Game Design* (2017) e *Procedural Storytelling in Game Design* (2019).
- Sylvester, T. *Designing Games: A Guide to Engineering Experiences*: histórias que emergem da simulação.
- Ryan, J. *Curating Simulated Storyworlds*, tese de doutorado, UC Santa Cruz (2018): simulação de vida e a crônica que se conta dela.
- Millington, I. *AI for Games*: árvore de comportamento, máquina de estados, utilidade, planejamento.
- Orkin, J. "Three States and a Plan: The AI of F.E.A.R.", GDC 2006 (planejamento por objetivos); Isla, D. "Handling Complexity in the Halo 2 AI", GDC 2005 (árvore de comportamento).
- Ink (`github.com/inkle/ink`) e Yarn Spinner (`github.com/YarnSpinnerTool/YarnSpinner`): roteiro ramificado como dado.

## Desempenho (`perf-*`)

- **Medição confiável:** Georges, A.; Buytaert, D.; Eeckhout, L. "Statistically Rigorous Java Performance Evaluation", OOPSLA 2007;
  Kalibera, T.; Jones, R. "Rigorous Benchmarking in Reasonable Time", ISMM 2013: repetição, variância, intervalo de confiança, aquecimento.
  Gregg, B. *Systems Performance* (2ª ed.) e flame graphs (`brendangregg.com/flamegraphs.html`).
- **Laço e quadro:** Fiedler, G. "Fix Your Timestep!" (`gafferongames.com/post/fix_your_timestep/`): passo fixo, acumulador, interpolação;
  Nystrom, R. *Game Programming Patterns* (`gameprogrammingpatterns.com`): Game Loop, Update Method, Object Pool, Dirty Flag, Data Locality;
  Gregory, J. *Game Engine Architecture*: orçamento de quadro, subsistemas.
- **Dados e CPU:** Acton, M. "Data-Oriented Design and C++", CppCon 2014; Fabian, R. *Data-Oriented Design*.
- **JavaScript e navegador:** blog do V8 (`v8.dev/blog`): formas ocultas, cache inline, coletor de lixo; documentação de desempenho do Chrome DevTools
  (`developer.chrome.com/docs/devtools/performance`); MDN, Web Workers, `SharedArrayBuffer` e isolamento entre origens (COOP/COEP).
- **Desenho:** MDN, "WebGL best practices" (`developer.mozilla.org/en-US/docs/Web/API/WebGL_API/WebGL_best_practices`); manual do three.js,
  "How to dispose of objects" e instancing; Akenine-Möller et al., *Real-Time Rendering*: chamadas de desenho, overdraw, LOD.
- **Física:** documentação do Jolt (multithreading, corpos dormindo, fase larga).
- **Internas (mandam sobre as externas):** `specs/regras/08`, `14`, `15`; `docs/desempenho-explosoes.md`; specs 010, 017 e 018.
