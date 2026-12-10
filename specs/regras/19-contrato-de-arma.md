# 19. Toda arma e ferramenta de mão nasce com contrato — **OBRIGATÓRIO**

Texto completo da seção 19 do `CLAUDE.md` da raiz (lá fica só o resumo). Regra em vigor: mudar aqui é mudar a regra.

Decidido pelo dono em 2026-12-08, durante a correção das armas brancas. A pegada, o lado do fio e os golpes estavam espalhados em números soltos no
desenho, e cada arma saía diferente: machado deitado, lâmina virada para o corpo, katana cortando com o lado errado, golpe que não chegava ao alvo,
mão fechada no ar. O dono pediu que cada tipo de arma diga, num contrato, o padrão de animação, os tipos de ataque com a animação de cada um e a
pegada, e que toda arma ou ferramenta nova desse tipo nasça respeitando isso, com espaço para acrescentar mais.

## A regra

- **Toda arma branca, ferramenta de golpe e arma de arremesso** (machado, katana, faca, taco, marreta, pé de cabra, frigideira, arco e as próximas)
  tem um **contrato tipado** no `game-weapons`. O desenho (`game-weapons-three`), o corpo (`game-player`, `game-characters-three`) e a sala leem só
  dele: nenhum número de pegada, golpe ou pose fica escondido no desenho de uma arma.
- **O contrato diz, para cada arma:**
  - **Família e padrão de animação:** a arma segue o padrão da família dela (corte em diagonal, golpe de cabo longo, estocada, pancada...). Arma
    nova reaproveita a família que existe; família nova só quando nenhuma serve, e ela nasce com as próprias animações.
  - **Pegada:** uma mão, duas mãos ou as duas (`either`); onde cada mão fecha e com a palma virada para onde; cabo redondo ou chato; a pose de
    descanso.
  - **Partes:** o lado do fio (medido no modelo, como o lado de fora da curva da katana), a ponta e a cabeça de pancada.
  - **Ataques:** cada ataque (corte, estocada, pancada...) com o botão, o caminho, o tipo de dano e a animação do corpo nas duas câmeras. Todo golpe
    passa pelo ponto da mira, até o alcance da arma, com a parte que bate na frente.
  - **Golpe carregado:** se tem, quanto tempo leva para encher, o ganho e a pose da armação.
  - **Guarda:** se defende, que parte bloqueia, quanto aguenta, a janela de aparar e a pose de guarda.
  - **Arremesso:** se pode ser arremessada, de que jeito (uma mão, duas mãos por cima, de ponta ou girando) e com qual animação e barra de carga.
- **Escudo e item de apoio:** o escudo (e todo item que se leva na outra mão para defender) tem o mesmo contrato, como item de mão de apoio:
  pegada (alça no antebraço ou punho no centro), a área que cobre, o material (madeira racha e lasca, metal amassa, o escudo de choque aguenta
  tiro de arma leve conforme o material), a pose de guarda, a pancada com o escudo e com que armas de uma mão ele combina. A arma da outra mão
  segue o contrato dela; nenhuma combinação de escudo e arma ganha código próprio. Os **escudos balísticos** são uma categoria própria
  desse contrato: nível de proteção, visor, peso, as poses de andar, ajoelhar apoiado e atirar pela borda com a arma curta, e o tiro que os atravessa
  ou não sai da balística do calibre contra o material, sem tabela à parte.
- **O choque entre armas é física, nos dois lados.** Quando um golpe bate numa guarda ou num escudo, o resultado sai do ponto de contato, da
  velocidade, da massa de cada arma com o braço que a segura, do ângulo e dos materiais do SDK: a arma do atacante quica, desliza ou morde
  (machado que crava na madeira prende e pode puxar o escudo), a de quem defende cede se o golpe for mais pesado, os dois materiais sofrem dano
  no ponto (lâmina dentada, cabo rachado, escudo lascado ou amassado) e os dois braços sentem o recuo. O contrato da arma declara as partes e as
  massas; o comportamento não tem número por par de armas.
- **A arma se gasta e quebra pelo material (pedido do dono em 2026-12-08).** O contrato declara o material de cada parte (aço da lâmina com a sua
  dureza, madeira ou polímero do cabo, fixação da cabeça), e o desgaste sai da física de cada golpe: o fio cega e lasca quando bate em algo mais
  duro que ele (pedra, concreto, metal, vidro), quase nada em carne e madeira, e o fio cego corta menos e esmaga mais; o cabo de madeira racha por
  flexão (golpe que pega no cabo, uso como alavanca), a cabeça afrouxa com o uso, a lâmina fina quebra quando é forçada de lado e o improvisado
  quebra cedo. A quebra solta pedaços reais (cabo partido, ponta lascada) pelo SDK de destruição, e afiar ou consertar é uma ação com animação
  (§18). Peça maciça de aço (marreta, pé de cabra) só entorta sob carga absurda. Nenhum contador fixo de golpes no lugar da física.
- **Os números vêm da física e dos dados da arma:** massa, comprimento, material, força do arco. Nada de número mágico por arma (§16).
- **O contrato é aberto para crescer.** Um ataque novo (um golpe de cabo, uma rasteira, um ataque de canhoto) entra como uma entrada nova na lista de
  ataques da arma ou da família, com a sua animação, sem mexer nos ataques que já existem nem no código das outras armas.
- **Arma nova sem contrato completo não entra.** A arma é validada como manda o §5 (primeira e terceira pessoa, destro e canhoto, uma e duas mãos, mira
  alta, reta e baixa), com print de cada câmera, e toda ação dela tem animação (§18).

## A verificação automática

Um teste do `game-weapons` no CI percorre o catálogo de armas e reprova:

- a arma de mão sem contrato, ou com algum campo obrigatório faltando;
- o ataque sem animação declarada nas duas câmeras;
- o lado do fio declarado que não bate com a geometria do modelo;
- a arma que diz que tem golpe carregado, guarda ou arremesso sem a pose e a animação deles.

O teste nasce no mesmo PR do contrato por arma. As armas que ainda não tiverem tudo ficam numa lista de pendentes que só diminui, como no §17 e no
§18.
