# 033 — Zumbis no manequim

Proposta de integração e direção de animação · 26/12/2026 · base `8944f9a77`

**Primeira cena de aceite.** Um Lento estende a mão direita. O jogador corta esse braço durante a preparação. O corpo gira com o impacto, a mão solta o alvo e o ataque falha. Na tentativa seguinte ele avança com a esquerda. Ao perder o apoio da perna, cai e tenta alcançar o tornozelo. Repetir com a 12, inclusive errando pelo espaço deixado pelo braço. Essa cena prova se desenho, colisão e decisão concordam.

## O Lento na sala de teste (revisto em 2026-12-29)

- **Velocidade.** Vaga a 0,42 m/s e persegue a 0,66 m/s; nunca corre. Acima disso o passo curto e desigual parecia brinquedo de corda ou escorregava.
- **Morte.** Só a cabeça acaba com ele. Tiro no peito, corte, atropelo e quem pisa nele gastam o corpo, sem matar.
- **Bote.** De perto e de frente, com o caminho livre e ao menos um braço que serve, ele às vezes se joga. Numa horda um de cada vez se joga em cada presa, com um intervalo entre dois, e nunca através de quem está na frente. Errou, cai e levanta.
- **Olhos.** Sem os dois, ele não escolhe presa pela vista: vai pelo som e pelo cheiro. Quem fica quieto fora do alcance do cheiro não é notado.
- **Braços.** Cortado o braço que segura, a presa é solta na hora, também no meio da mordida. Sem os dois, chega até onde a boca alcança e morde; sem a mandíbula também, não faz mal a ninguém.
- **Queda.** Cair cancela o golpe que ele dava; ao levantar, começa outro.

## Primeira implementação do Lento

O [distrito](../../examples/reference-district/src/game/assemble/horde.ts) ativa `undeadCrowdPack({ limbCombat: true })`. A opção vale só para o Lento. A [batalha](../../examples/reference-district/src/test/battle.ts) em `?cena=batalha` fornece a pose do manequim ao tiro do jogador e dos sobreviventes. Sem a opção, o pacote preserva o comportamento original de referência.

![Da esquerda para a direita, marcha, perna esquerda ferida, braço esquerdo perdido e rastejo com perda da perna direita](lento.png)

Captura de bancada no Chromium com quatro aparências da semente 84 para comparar as poses. Aplicamos dano diretamente nas regiões com idade de fator 1 e sem proteção. A captura mostra o estado após a reação. O [teste de tiro](../../packages/game-characters-three/tests/walker-volumes.test.ts) verifica separadamente o acerto nos dois lados, o espaço deixado pelo braço e o capacete seguido de acerto fatal.

**Variação visual.** O distrito sorteia dez combinações com `drawUndeadLooks(site.seed)`. Cada sexo tem cinco adultos com variação de altura, porte, musculatura, idade, cor da pele, corte e cor do cabelo, roupa e tensão das mãos. A identidade escolhe a combinação e a conserva no cadáver. A mesma semente reproduz o grupo. Em hordas grandes, combinações se repetem para manter o compartilhamento de geometria na GPU. A variação de porte é visual e não altera vida ou força.

**[Mãos](dedos.png) e [coxa](coxa.png).** Na marcha e no repouso, os dedos fecham progressivamente do indicador ao mínimo. Golpes e apoios de chão usam as poses próprias. Ao separar a perna, a extremidade da coxa afunila e ganha uma borda irregular. A articulação do quadril conduz o movimento durante o rastejo. O trecho visível continua recebendo tiros.

**Limites da primeira implementação.** Os volumes aproximam segmentos da última pose desenhada. Quando a pose não está disponível, o tiro usa a colisão geral da multidão. A parte decepada é ocultada no corpo e no cadáver. Gerar o fragmento solto, detalhar o interior das feridas, validar a mordida por contato da boca e integrar cortes físicos de armas brancas continuam na sequência. Os critérios abaixo descrevem o objetivo completo.

## O que encontrei

- O [manequim](../../packages/game-characters-undead/src/mannequin-look.ts) já tem dez aparências adultas, com variação de altura, porte, cabelo e roupa pintada por região. A [árvore corporal](../../packages/game-characters/src/body/segment-tree.ts) distingue partes menores que as regiões da horda. Preservar o mesmo corpo, identidade e lado ferido do primeiro avistamento até o cadáver.
- Nos [golpes](../026-golpe-tabela-por-familia/spec.md), a orientação do fio e a continuidade do cotovelo são problemas concretos. A [cadeia do braço](../../packages/game-characters/src/arm/strike-arm-spec.ts) já limita juntas e usa referência da trajetória. Reaproveitar essa solução para alcançar e soltar. O contrato da arma define a parte ativa e o caminho. A pose final sozinha não descreve onde passou o fio.
- A [pistola](../031-pistola-no-manequim/spec.md) é a referência de integração nesta árvore. Na sessão local paralela `calibre-12-no-manequim` (base `b0937c12c`, alterações abertas), a 032 da Remington 870 já tem arquivos de contrato e ação (`long-guns.ts`, `long-gun-actions.ts`). A lista de aceite ainda está aberta para apoio no ombro, mão na telha, ciclo, ejeção, recarga interrompível, tranco e equipamento. Tratar como integração pendente. Só o disparo emite projéteis. Bombear, ejetar e carregar não repetem o impacto.
- A [simulação](../../packages/game-crowd/src/crowd.ts) já persegue, limita vagas de ataque, resolve agarrão, dano, queda e reações. A pose de ataque entra a 1,6 m e sai a 2,2 m. O ataque comum pode aplicar dano pelo temporizador. O [tiro](../../packages/game-crowd/src/shots.ts) estima região por altura e lateral numa cápsula de raio 0,28 m. Isso permite divergência com um braço estendido ou ausente. Prioridade de implementação abaixo.

## Números atuais para a horda

Fonte de execução escolhida para esta proposta: [crowd.json](../../packages/game-characters-undead/src/data/crowd.json), via undeadCrowdPack(). O [bestiário](../../packages/game-characters-undead/src/data/types.json) orienta a intenção. Há diferenças nas perseguições de blind, charred, drowned e devourer, no peso do drowned e na recarga do grito (45 s na horda, 20 s no texto). Manter os valores da horda nos testes de integração.

Peso relativo de sorteio, vida base, velocidades em m/s, dano base, fator de tentativa de agarrão em %, visão/audição/olfato em metros, força de avanço em N, estabilidade relativa e olhos em hexadecimal. Idade, roupa, postura e contexto alteram o resultado. O fator de agarrão não mede chance de infecção.

| Tipo | Peso | Vida | Vaga / persegue | Dano | Agarra | V/A/O | N | Estab. | Olhos |
|---|---:|---:|---:|---:|---:|---|---:|---:|---|
| walker | 48 | 100 | 0.42 / 0.66 | 10 | 15 | 15/40/10 | 250 | 1 | #e3c341 |
| runner | 14 | 70 | 1.2 / 5.5 | 8 | 25 | 30/50/0 | 320 | 0.8 | #e5392b |
| crawler | 9 | 60 | 0.4 / 0.4 | 6 | 35 | 5/20/0 | 150 | no chão | #a9d14a |
| brute | 5 | 220 | 0.8 / 2 | 30 | 10 | 20/30/0 | 600 | 2.5 | #ef8a2a |
| sniffer | 5 | 80 | 1 / 3.5 | 9 | 20 | 10/0/60 | 260 | 1 | #4fc6d6 |
| leaper | 4 | 75 | 1 / 4.5 | 14 | 30 | 25/40/0 | 300 | 0.9 | #e04aa8 |
| bloater | 3 | 120 | 0.5 / 1 | 12 | 15 | 10/0/25 | 200 | 0.7 | #5fe08a |
| stalker | 3 | 90 | 1 / 4 | 10 | 40 | 12/35/0 | 280 | 1.1 | #9b5ce0 |
| blind | 3 | 110 | 0.8 / 3 | 12 | 35 | 0/80/0 | 260 | 0.8 | #d9d4c8 |
| screamer | 2 | 50 | 1 / 3 | 4 | 5 | 25/60/0 | 220 | 0.9 | #f2f2ea |
| charred | 2 | 90 | 0.9 / 2.2 | 10 | 15 | 15/40/0 | 230 | 0.8 | #ff6a1a |
| drowned | 0 | 130 | 0.6 / 2.5 | 10 | 25 | 10/30/0 | 240 | 0.9 | #3d8bff |
| devourer | 1 | 120 | 0.9 / 3 | 16 | 30 | 20/40/20 | 300 | 1.2 | #b0122a |

Os pesos somam 99. Para sorteio simples, dividir pela soma dos elegíveis. Reservar o Afogado para encontros na água. O valor 35 do Rastejante fica bloqueado pela condição de rastejo no agarrão comum. Nos [padrões](../../packages/game-crowd/src/data/defaults.json), são seis vagas, alcance de 1,15 m, intervalo base de 1,5 s dividido pela agressividade e dano rastejando ×0,6. Assim, o Rastejante causa 3,6 antes de outras modificações, e um Lento ferido no chão causa 6. Preservar a identidade ao cair.

## Direção por tipo

Os números de habilidades abaixo vêm dos traços da horda. Gestos, sinais de aviso e formas de evitar o ataque são propostas para a animação e o combate.

| Tipo | Como reconhecer e como reage | Ataque e oportunidade de defesa |
|---|---|---|
| Lento · walker | Quadril atrasado, pé arrasta, cabeça procura antes do peito. Fecha a passagem em grupo. | Abre a mão, transfere peso, segura e aproxima a boca. Empurrar durante o avanço. |
| Corredor · runner | Tronco à frente, braços alternados, transpõe obstáculos baixos. | Baixa o ombro, compromete a direção e dá dois passos para frear se errar. Esquiva lateral. |
| Rastejante · crawler | Cotovelo ancora e puxa o peito, pernas seguem pelo chão. | Eleva o queixo e morde o tornozelo em contato direto. Recuar ou bloquear a aproximação. |
| Bruto · brute | Base larga e passos pesados. Dano triplo em portas. | Em 35% das tentativas prepara arco por 0,8 s, alcance de 2,2 m. Sair pelo lado oposto ao ombro armado. |
| Farejador · sniffer | Nariz baixo, zigue-zague no último rastro. Guia até 8 Lentos em 12 m. | Ergue a cabeça antes de investir. Interromper o guia deixa os seguidores investigando a última pista. |
| Saltador · leaper | Agacha, finca os pés e mira a aterrissagem. | Inicia entre 2,5 e 7 m, voo de 1 s, recarga de 5 s. Sair do raio de chegada de 1,4 m. Teto interrompe o arco. |
| Inchado · bloater | Abdômen pesado, braços afastados. | A 1,8 m incha por 0,5 s. Nuvem de 4 m, cegueira de 5 s. Recuar cedo. Resolver a explosão uma vez mesmo se morrer no preparo. |
| Espreitador · stalker | Pode começar imóvel (70%). Dedos contraem antes do bote. | Desperta a 3 m ou até 10 m por trás. Avança a 4 m/s por 3 s. Virar e romper a aproximação. |
| Cego · blind | Inclina a orelha para o ruído, sem seguir visualmente o jogador. | Varre a posição ouvida, podendo atingir outro corpo. Distrair e mudar de lugar. |
| Gritador · screamer | Recua, abre costelas e estende o pescoço. | Interromper nos 1,5 s de preparo. Chama em 150 m, acelera por 30 s e foge. |
| Carbonizado · charred | Pele escura, pontos de brasa nas fissuras, marcha rígida. | Contato aplica queimadura por 4 s. Água apaga as brasas e deixa 70% da vida. |
| Afogado · drowned | Submerso, bolhas antes de emergir a 5 m. Nada a 3 m/s. | Prende e puxa na água. Soltar a mão cancela a tração. Em terra usar a perseguição normal. |
| Devorador · devourer | Curvado sobre um cadáver, protege a refeição em 5 m. | Alimenta-se por 6 s, até três vezes, +20 de vida e escala ×1,05 por conclusão. Interromper antes do ganho. |

## Movimento e relógio de combate propostos

1. **Vagar → investigar.** Usar percepção e oclusão da simulação. Virar cabeça, peito e por fim os pés. Som dá uma posição datada. Ao perder contato, procurar ali por 4 s e voltar a vagar. Uma parede impede ver e morder. Ruído de arma pode atrair pelo caminho acessível.
2. **Perseguir → ocupar vaga.** Variar fase inicial por identidade. Derivar cadência da distância percorrida, travar a sola no apoio e ajustar a pelve no desnível. Se bloqueado, encurtar a passada. Quem espera vaga pressiona ou contorna sem atravessar outro corpo. Usar [speedFor](../../packages/game-characters-undead/src/speed.ts) como referência de paridade para alerta ×1,3, grito ×1,2 em perseguição, mancar ×0,5 e teto de rastejo de 0,4 m/s. Conferir com a simulação sem aplicar os fatores duas vezes.
3. **Preparar → contato → recuperar.** A vaga e o temporizador autorizam a tentativa. A trilha corporal define a janela ativa. No passo fixo, varrer a parte ativa entre duas poses, verificar obstáculo, lado funcional e alvo. Consumir uma vez por tentativa e alvo. Esquiva deixa a animação terminar em vazio. Próxima tentativa só após recuperação e intervalo de ataque.
4. **Agarrar → morder → soltar.** Fixar a mão no ponto atingido em coordenadas locais. Só abrir a janela de mordida se a mandíbula alcançar. Soltar por afastamento além do alcance real, empurrão que desequilibra, perda da mão de apoio, queda ou morte. Limpar vínculo dos dois lados e liberar a vaga. Infecção só pelo evento de exposição válido segundo o jogo.
5. **Interrupção.** Morte precede queda, que precede reação e ataque. Invalidar contatos futuros da tentativa cancelada. No impacto leve, reagir localmente sem reiniciar a marcha. No pesado, deslocar o apoio e respeitar a reação da simulação. Um salto interrompido conserva a trajetória física até tocar o solo.

Tempos iniciais em segundos para ensaio. A preparação do Bruto vem do traço existente. A recuperação dele segue o bestiário. As demais durações são propostas. A janela começa ao fim do preparo.

| Movimento | Preparo | Janela | Recuperação | Contato |
|---|---:|---:|---:|---|
| Lento alcança | 0,45 | 0,18 | 0,65 | palma ou antebraço |
| Mordida após pegar | 0,35 | 0,12 | 0,55 | boca no alvo preso |
| Investida | 0,30 | 0,16 | 0,85 | ombro |
| Mordida baixa | 0,38 | 0,14 | 0,70 | boca na perna |
| Arco pesado | 0,80 | 0,22 | 1,20 | antebraço no arco |

## Dano, força e destruição

**Regra atual da horda.** Reservas de cabeça 40, braço 60 e perna 80. Dano efetivo no membro = dano × multiplicador do tipo × fator da idade × fator da roupa. Metade também sai da vida geral. Perna com 40 ou menos faz mancar. Ao zerar, perde apoio e rasteja. Ao zerar um membro, corte ≥ 0,5 ou dano efetivo do golpe > 90% do máximo separa a parte. Caso contrário fica quebrada. Cabeça tem regra própria de capacete, calibre, distância e dano. Morte e remoção visual são resultados distintos. Evitar aplicar em seguida a [regra Arsenal](../../packages/game-characters/src/damage/rules/arsenal.ts), que tem outros limiares.

**Exemplo de teste.** Lento sem proteção, fatores de idade e roupa iguais a 1. Dois golpes de 40 no mesmo braço aplicam 32 cada. Restam 28 e depois −4 no braço, 68 na vida. Se o segundo tiver corte 0,49, quebra. Com 0,50, separa. Mesmo dano total, resultados visuais diferentes.

| Entrada | Resposta proposta |
|---|---|
| Faca / estocada | Testar ponta e profundidade pelo contrato. Marca localizada e retração do segmento. |
| Facão / machado | Varrer o fio orientado. Aplicar corte do ataque apenas no contato válido. Uma lateral sem fio produz impacto. |
| Martelo / pé de cabra | Usar a parte ativa e o tipo do ataque. Mostrar perda de apoio, fratura ou separação conforme a regra, sem atribuir corte pelo nome. |
| Empurrão / chute | Resolver estabilidade, direção, apoios e colisão com vizinhos. Força de avanço em N não equivale a dano nem a impulso. Aplicar impulso uma vez e limitar deslocamento pelo cenário. |
| Pistola / calibre 12 | Testar cada trajetória contra o cenário e as partes presentes. Parede anterior protege. Agrupar a reação corporal por disparo, mantendo o dano de cada impacto. |
| Porta / vidro / móvel | Resolver o primeiro sólido pelo SDK de destruição. Bruto aplica ×3 só ao dano de porta. Recalcular passagem após abertura real, sem atravessar restos sólidos. |

A [12 de bomba](../../packages/game-weapons/src/data/archetypes.json) tem tubo cadastrado com 6, 60 rpm e dispersão dos bagos de 3°. O [00 buck](../../packages/game-weapons/src/data/calibers.json) tem 9 bagos de 3,5 g a 414 m/s na saída. Registrar por bago distância, obstáculo, região e energia residual. Nunca aplicar nove vezes a energia do cartucho inteiro. Resolver em ordem estável, ignorar partes já removidas e emitir apenas uma morte. O tranco do atirador pertence à animação da arma. A vítima reage aos impactos recebidos.

### Tiros por membro e acerto fatal na cabeça

**Regra proposta para os zumbis do jogo.** Um único tiro que alcance o crânio é fatal (`fatalHit`), inclusive no Bruto com vida cheia. Vale para pistola e para um único bago da 12. A distância ainda influencia a trajetória e o impacto visual. Se um obstáculo ou capacete detiver o projétil antes do crânio, não há acerto fatal. Considerar mandíbula isolada uma região distinta quando houver colisão anatômica. Um tiro que atravesse a mandíbula e alcance o crânio mata.

**Diferença para a simulação atual.** Hoje [damageWith](../../packages/game-crowd/src/crowd.ts) permite que o capacete absorva o primeiro tiro de classe pistola. Para o resultado de headshot por projétil exige ao menos 20 de dano e alcance permitido pelo calibre. Fora disso desconta o triplo do dano da vida geral, o que também pode matar. A proposta substitui esses dois requisitos de letalidade para zumbis após confirmar o impacto no crânio. Manter a proteção e resolver separadamente a destruição visual. Não mudar a regra de personagens humanos.

**Perna e braço têm reservas independentes por lado.** Usar o saldo após cada impacto, inclusive bagos do mesmo disparo. A tabela abaixo propõe as respostas de animação e função para sobreviventes. Os limites de perna e a quebra em zero já existem. O estágio intermediário de braço é novo.

| Região e saldo | Reação imediata | Efeito persistente |
|---|---|---|
| Perna, acima de 40 de 80 | Recolhe a perna atingida e corrige o passo | Retoma a marcha se mantiver o equilíbrio |
| Perna, acima de zero até 40 de 80 | Joelho cede e o peso passa para o lado oposto | Manca do lado atingido, velocidade ×0,5. Sem corrida, salto ou investida. Duas pernas feridas não duplicam o redutor |
| Perna, zero ou menos | Cancela o ataque, perde o apoio e cai a partir do lado atingido | Se vivo, rasteja a até 0,4 m/s após tocar o chão. Não volta a ficar de pé, mesmo com a perna ainda presa |
| Braço, acima de 30 de 60 | Ombro recua e a mão desvia | Pode reutilizar o braço após a reação |
| Braço, acima de zero até 30 de 60 | Solta a pegada desse lado e baixa o cotovelo | Prioriza o braço saudável. O ferido ainda golpeia, mas não sustenta agarrão nem tração |
| Braço, zero ou menos | Cancela o golpe desse lado e solta o alvo se perdeu o último apoio | Quebrado fica pendente, decepado sai da colisão corporal. Ambos perdem função de ataque, defesa e apoio no rastejo |
| Crânio atingido | Interrompe ataque, grito ou agarrão no mesmo passo e libera a vaga | Morte definitiva, sem recuperação. Cabeça pode permanecer visível |

Uma perda de equilíbrio por impulso pode derrubar antes de a perna zerar. Ao tentar levantar, reavaliar o apoio e manter a lesão. Uma queda temporária não cura a perna nem obriga a rastejar para sempre.

**Provas de fronteira.** Injetar dano efetivo após modificadores, com vida geral suficiente e sem impulso de queda. Repetir à esquerda e à direita.

- Perna de Lento com 80 pontos, impactos de 39, 1 e 40 no mesmo lado. Conferir marcha normal com 41, mancar a 0,7 m/s em perseguição com 40 e queda com zero. Repetir com um único impacto de 80 para provar que pode cair direto.
- Braço com 60 pontos, impactos de 29, 1 e 30. Conferir uso normal com 31, perda da pegada com 30 e inutilização com zero. O outro braço mantém 60. Repetir durante agarrão e durante rastejo.
- Pistola contra crânio desprotegido, capacete que detém o tiro e crânio exposto após perder o capacete. Esperar morte, sobrevivência e morte, respectivamente. Com a 12, combinar perna zerada e acerto craniano no mesmo passo. Emitir uma única morte, sem iniciar rastejo.

### Consequências visíveis propostas

- Usar a cápsula para selecionar candidatos e testar volumes por segmento na pose simulada antes de confirmar contato. Mapear mão e antebraço ao braço correspondente para dano regional. Guardar a parte exata para desenho e função. Uma única autoridade de vida na horda. Nunca cobrar o mesmo golpe também no manequim.
- Braço quebrado permanece preso e pendente. Separado sai com seus descendentes, perde colisão no corpo e vira fragmento independente. Sem braços funcionais, bloquear agarrão e arco. Sem mandíbula, bloquear mordida. Sem braços nem mandíbula, manter apenas pressão corporal. Sem apoio para rastejar, ficar no chão e só atacar ao alcance.
- Cabeça destruída encerra ações. Tronco sem vida cai na direção permitida pelo contato e pelo chão. Reservar divisão do tronco para um evento explícito de destruição. Nenhum membro volta ao trocar distância de desenho. Liberar fragmentos, colisores e referências quando descartados.
- Preservar palidez e variedade do catálogo, por exemplo pele/pálpebra/junta `#8A9078/#5E5F50/#6A6E5A` ou `#504A3C/#34302A/#3E3A30`. Roupas lisas, sem manchas nem rasgos aleatórios. A calça cobre as juntas. A borda da lesão aparece quando a parte é destacada. Proposta de ferida recente `#842F32`, seca `#48282A`, tecido exposto `#A6695B`. Aplicar só no impacto e na face de separação. Reconhecer o tipo pela silhueta e pelo som mesmo em escala de cinza.

## Ordem de entrega e provas

1. **Lento isolado.** Em game-characters definir trilha e volumes genéricos. Em game-crowd resolver tentativa, dano e cancelamento. Em game-characters-undead manter perfis. Os pacotes three desenham o mesmo estado. Gravar a cena de abertura em ambos os lados, com e sem interrupção. Repetir a 30, 60 e 120 FPS com mesma semente e passo fixo. Exigir mesma sequência de eventos e vida final.
2. **Quatro corpos.** Lento, Corredor, Rastejante e Bruto. Comparar empurrão idêntico em piso livre, parede, escada e porta. Registrar distância até parar, queda, tempo de retomada e dano à porta. Testar perda de mandíbula e dos dois braços, inclusive quebrados sem separação.
3. **Armas.** Faca, facão, machado, martelo, pé de cabra, pistola e 12. Parado e andando, mira alta/reta/baixa, primeira e terceira pessoa. Capturar preparo, contato e recuperação. Na 12 repetir a 2, 8 e 20 m com semente fixa, anteparo parcial e dois alvos. Conferir nove trajetórias por tiro, zero disparos extras no ciclo e nenhum acerto no vazio.
4. **Grupo controlado.** 12 corpos (8 Lentos, 2 Corredores, 1 Rastejante, 1 Bruto), depois 48 e 96 repetindo a composição. Medir vagas, contatos duplicados, tempo de simulação e desenho p95, memória após remover corpos. Comparar com a mesma cena antes da mudança. São cargas de teste, sem promessa de capacidade.
5. **Especialistas.** Introduzir um por vez no grupo de 12 substituindo um Lento. Para cada linha da direção por tipo, provar ativação, interrupção e recuperação ou morte. Usar água para o Afogado, rastro para o Farejador, ruído sem visão para o Cego e cadáver para o Devorador. Testes de lógica no CI e capturas de navegador fora dele.

A captura e o teste acima cobrem o primeiro recorte. A matriz completa de câmeras, armas e cargas continua pendente.

## Corredor: a torre de enxame (2027-01-02)

- A torre é uma **rampa**: a base sai `slope` metros da parede por metro de altura e só as faces visíveis têm corpos; o miolo é oco. Cada um se apoia em quem está na fileira de baixo, na mesma distância da parede ou além.
- Quem sobe pode **escorregar** (`slips`) e, passando rente a uma janela (`holes`), entrar por ela depois de quebrar o vidro (`into`, `through`). Quem está segurando fica.
- Quem está numa torre não pesa sobre os caídos (`physics/mound.ts`): antes eles ficavam presos no pé dela para sempre.
- Em aberto: o braço que salta 43 cm numa escalada de muro de 2,1 m (`mannequin-horde-pile`), fps abaixo de 60 enquanto a rampa se forma, e a revisão dos especialistas.
