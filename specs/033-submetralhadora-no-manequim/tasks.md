# 033 — Tarefas

## Fase 1 — Contrato e dados
> 🤖 Modelo: `sonnet` (pesquisa), `opus` (desenho do contrato)

- [x] 1.1 Fatos das 20 com fonte lida.
- [x] 1.2 Contrato `SUBMACHINE_GUNS` em `game-weapons` e teste que percorre o arsenal.
- [ ] 1.3 Corrigir os dados do arsenal que a fonte desmente. Feito: modos (MP40, Scorpion), carregadores (Uzi, Thompson, MPX, MP9, Vector), Mini Uzi, MP9. Falta, junto com
  o desenho de cada uma: MP5A3 (0,66/0,49 m; 2,88 kg), MP5SD3 (0,773 m; cadência 725–800), MP5K (carregador 15 de fábrica; 3-lug), MP7A1 (0,59/0,38 m no folheto), Vector (~1200
  tiros/min), Scorpion (2,61 kg; rosca), MAC-10 (freio de fábrica sem fonte), UMP-45 (260 m/s; trilhos), PS90 (velocidade), PPSh (900 ou 1250, fontes divergem).
- [x] 1.4 Regra do tiro: ferrolho aberto e fechado (`+1` na câmara), ferrolho que fica aberto, rajada curta.

Estado (2026-12-28): `SUBMACHINE_GUNS` com 20 entradas; o que não foi lido está em `PENDING_FACTS` do teste (UMP9, Mini Uzi e Thompson quase inteiras). A regra lê `magazineGunOf`.
O gerador `tools/weapons-catalog` está defasado desde a 032: mudar `decisions.json` e copiar só as entradas smg; nunca rodar `catalog` por cima.

## Fase 2 — MP5A3 inteira
> 🤖 Modelo: `opus` nas mãos e postura, `sonnet` no desenho

- [ ] 2.1 Desenho pela foto: alavanca de manejo no tubo, seletor, trava do carregador, coronha que recolhe, janela, boca furada.
  1ª passada em `smg-mp5.ts` (fa16810ff): peças móveis, medidas e janela aceitas; forma reprovada na folha (punho, carregador, receptor, coronha), 2ª passada em curso.
- [ ] 2.2 No ombro, na mira e nas guardas (postura da 12).
- [ ] 2.3 Recarga tática e vazia, alavanca, conferir, pane.
- [ ] 2.4 Seletor, trava, coronha.
- [ ] 2.5 Rajada e coice.
- [ ] 2.6 Bandoleira, carregadores no corpo, coronhada, chão, desarme, mão ferida.
- [ ] 2.7 Sons, acessórios, prints nas duas câmeras. **Mostrar ao dono.**

## Fase 3 — As outras 19
> 🤖 Modelo: `opus` nas mãos, `sonnet` no desenho

- [ ] 3.1 F1 (7 armas). - [ ] 3.2 F2. - [ ] 3.3 F3. - [ ] 3.4 F4. - [ ] 3.5 F5.

## Fase 4 — Fechamento

- [ ] 4.1 Bancada percorrendo o contrato, z-fighting, custo de desenho, golden, desempenho.
- [ ] 4.2 Regra em `specs/regras/` (arma de carregador), README, skill, changeset.
- [ ] 4.3 Revisores (anatomia, naturalidade, z-fighting) e PR.

## Estado para retomar (2026-12-28)

- Vermelhos que já existem na base 636d075d4 (calibre 12), conferidos rodando a base: `exact-golden` (170 depois das MP5, Node 22), `integration.test.ts` (`fit_stock`), 6 em `tools/weapons-catalog`.
- Próximo: troca de carregador em arma longa em arquivo próprio (`fx/magazine-gun-actions.ts`), só a ligação em `firearm-in-hand.ts`, que hoje exige `parts.pump` para tratar a arma como longa. Os fuzis (spec 034, outra sessão) esperam este commit para começar a M4A1.
- Juntar `feat/fuzis-metralhadoras` (traz `MountDef.capacities` e `automaticGunOf`) quando o desenho terminar, e preencher `capacities` das submetralhadoras.
- Decisão do dono (2026-12-28): terminar a MP5A3 primeiro; depois das atuais entram PM12, INA M953, Sten Mk II, M3 e Sterling L2A3.
- 2026-12-28, troca de carregador (`fx/magazine-gun-actions.ts`): feita em 3ª pessoa para MP5A3, SD3 e K, destro e canhoto; vazia, a alavanca vai ao entalhe e solta com o tapa. Entra sozinha toda arma com contrato
  (`magazineGunOf`), carregador e alavanca como peças (`worksByMagazine`). Falta: seletor, coronha recolhendo com a mão, ver a câmara, coronhada, bandoleira, dedos no
  gatilho (`longGunFingers` só atende `LONG_GUNS`), tampa traseira e alto do punho do modelo.
- 2026-12-28, inspeção: as duas mãos na arma do começo ao fim, medidas na malha (`tests/support/hand-on-gun.ts`), em 1ª e 3ª pessoa, destro e canhoto; poses próprias de quem segura por punho de pistola (`GRIP_LOOKS`), e a mão
  de apoio medida no desenho (`fx/support-on-gun.ts`).
- 2026-12-28, seletor: a alavanca fica no ângulo do modo e da trava (`selectorAngle`), também ao empunhar, e a mão do punho a leva (`magazine-gun-selector.ts`): sempre com o
  polegar; o do destro atravessa por trás do punho, o do canhoto já está do lado dela. Médio, anelar e mínimo não abrem. Destro: a mão gira 18 a 25 graus em volta do punho e a arma vira a boca 40 graus para o lado de apoio (10 na MP5K). `selectorAngle` põe o automático na ponta: arma de ordem segura, automático, semi
  (AK) precisa de outra convenção. Teste: `tests/magazine-gun-selector.test.ts`.
- 2026-12-29, mão do gatilho: palma atrás do punho e três dedos fechados do outro lado, medidos no punho e não na arma, parada, na troca, no seletor e na inspeção, destro e canhoto, homem e mulher. O carregador
  à frente do punho segurava os dedos abertos (`HeldSolid.passed`). Teste: `tests/magazine-gun-fist.test.ts`. Mirando em 1ª pessoa, a linha das MP5 parava no alto do anel da massa e não no poste (`ModelParts.sightRings`).
- 2026-12-29, caminho do polegar ao seletor: passa por trás do punho (`COMES_ACROSS` em `mannequin/regrip.ts`), até 17 mm dentro da caixa antes, no máximo 7 mm em um quadro agora; o teste mede o curso inteiro e lê a ordem do contrato.
- 2026-12-29, ferrolho pela mão (`fx/magazine-gun-bolt.ts`), MP5A3, SD3, K e M4A1: F puxa e solta, Z abre um pouco e olha a câmara, X dá o tapa no carregador e puxa; Shift+F prende no entalhe e F solta com o tapa, só onde o contrato
  tem `handleNotch` (MP5A3 e SD3). Regra: `holdOpen`. Teste: `tests/magazine-gun-bolt.test.ts`. Falta: conferir pelo carregador no ferrolho aberto; na RPK (sem pegada ainda) a recarga vazia segura a alavanca atrás como se tivesse entalhe.
- 2026-12-28, punho frontal: a mão de apoio vai ao punho encaixado (o dado diz que é `grip`, a forma diz como se segura: `onFittedGrip` em `support-on-gun.ts`, punho que pende ou rampa) e volta ao guarda-mão sem ele. Medido na
  M4A1 com os três punhos, à altura do ombro e na inspeção; as MP5 não aceitam punho no catálogo. A mão troca de lugar de uma vez, sem o caminho entre as duas pegadas. Teste: `tests/magazine-gun-front-grip.test.ts`.
- Na sala de tiro, parado em 1ª pessoa, nem a 870 aparece na tela: a vista de abertura fica numa altura fixa, e com a cabeça baixa na coronha o olho do corpo difere mais de 4 cm dela, então `inBody` (`game-test-room/src/eye-placement.ts`) esconde o corpo com a arma até o jogador andar ou virar. Não corrigido aqui; a tecla V dobra a coronha da MP5 em vez de trocar a câmera.

## Carregadores (depois do merge de feat/fuzis-metralhadoras)

- [x] C1 Regra comum em `game-weapons`: carregador como item numerado (capacidade, cartuchos, massa), recarga que gasta um deles, opção guardar/largar recebida do jogo (padrão guardar). `magazine-belt.ts`, `weapon.carry(belt)`; guardar leva 1,35 vez o tempo (escolha nossa, sem fonte).
- [ ] C2 Carregadores reais por arma, com fonte: capacidade, massa vazia, desenho e bolsa do tamanho certo.
- [ ] C3 Arma longa: animação de guardar e de largar (`magazine-gun-actions.ts`).
- [ ] C4 Pistolas: animação de guardar, além da de largar que já existe (`sidearm-actions.ts`).
- [ ] C5 Lista da missão: soma de carregadores, cartuchos e quilos.
- [ ] C6 Sala de teste e jogo: ligar `carry` na bolsa do manequim, com a opção guardar/largar e a lista na tela. Hoje a sala ainda usa a reserva solta.
- [ ] C7 Massa vazia por arma em `gun-magazines.json` (19 lidas em fonte, tabela em `fatos/carregadores.md`). Sem fonte boa: MPX (todos), Vector, MP9, Mini Uzi, Uzi de 20 e 32, Scorpion, SMT9, UMP9, MAC-10, Bizon, PPSh de 35. Fuzis: com a sessão da 034.
