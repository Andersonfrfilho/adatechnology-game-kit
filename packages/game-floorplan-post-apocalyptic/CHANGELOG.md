# @adatechnology/game-floorplan-post-apocalyptic

## 8.0.0

### Patch Changes

- 18dae89: Toda porta deixa uma pessoa passar. O vão na alvenaria é de no mínimo 0,80 m (`DOOR_MIN_OPENING`: folha de 70 cm mais o batente); com 0,70 m sobravam 0,60 m entre os marcos para um corpo de 0,64 m, e não se entrava no banheiro. A porta deixou de tirar a altura de um guarda-corpo na mesma linha de parede (saía com 0,95 m, com uma faixa de parede atravessada no vão), e um vão de guarda-corpo (a escada da varanda) não ganha mais batente nem folha. No estado abandonado, casa apertada volta a ter as duas manchas de sangue. O layout do Visor de casas 3D (`visorLayout`) mantém as portas do time.
- Updated dependencies [18dae89]
  - @adatechnology/game-floorplan@0.8.0

## 7.0.0

### Patch Changes

- Updated dependencies [ba73da5]
  - @adatechnology/game-floorplan@0.7.0

## 6.0.0

### Patch Changes

- Updated dependencies [c418774]
  - @adatechnology/game-floorplan@0.6.0

## 5.0.0

### Patch Changes

- Updated dependencies [32547af]
  - @adatechnology/game-floorplan@0.5.0

## 4.0.0

### Patch Changes

- Updated dependencies [f17aebb]
  - @adatechnology/game-floorplan@0.4.0

## 3.0.1

### Patch Changes

- 9314e78: Typed floorplan: `Json` is now `unknown`, and the plan records (`PlanDoor`, `PlanWall`, `PlanWindow`, `PlanGate`, `LotPath`, `Lot`, `Facade`), the resolved slots, the walkability grid (`WalkGrid`), the `placeOnFloor` options and the `generate` result (`FloorplanResult`) have their own types. Template-specific fields (`config`, `building`, extension outputs) are `unknown` and narrowed by the pack that writes them. Generated plans are unchanged.

## 3.0.0

### Patch Changes

- Updated dependencies [81bd9c0]
  - @adatechnology/game-floorplan@0.3.0

## 2.0.0

### Minor Changes

- 35fa212: Regras do Visor de casas 3D no motor de plantas (spec 001, T2.2b): raio do jogador de 0,24 m na grade de caminho, folgas de porta e janela por modelo, janelas distribuídas no trecho de parede, regra de janela com armário aéreo e box (`windowHeight`, `overhead`), vaga de carro com folga do motorista, caminho para toda porta externa, caixa de correio, abajur, estados com ao menos uma janela tapada. Novos ganchos: `registerResultExtension` (com `seedKey`), `registerFindsProvider`/`findsFor`, `registerViewerLayer` e as opções `playerRadius` e `carClearance`. O tipo de mobília passa a se chamar `FurnitureDef`. As plantas dos 12 modelos deixam de ser iguais às do porte antigo (propositalmente) e passam a conferir com a página do time.
- a8ec404: Tenda de triagem militar (spec 001, T2.5e): modelo `triage_tent` (16 x 10 m, lados LIMPO e MORDIDO de 8 x 10 m com seis catres cada, seis caixas médicas e o cavalete de fuzis), estilo `military_camp` com paleta própria, `place: 'triage'`, construção `canvas` e `triageFindsHints` (os pinos de achado da galeria). Registrado por `register(engine)`; é modelo, não estado, porque a tenda não tem prédio hospedeiro.

### Patch Changes

- b018548: Novo `@adatechnology/game-floorplan-rural` 0.1.0 (spec 001, T2.2f): casa de madeira americana (wood frame), chalé de montanha, cabana de troncos, barraco e camping com barracas, com estilo e paleta `rural`, bibliotecas de slots, itens, nomes en / pt-BR e a marca `region: 'br'`. As 375 plantas gravadas da página do time conferem lista por lista. O motor ganha `TemplateDef.config` (vai para `result.config`), `Plan.options` e `engine.paletteStyles`; o passe de decoração do residencial põe lampiões nos planos sem rede (`power: 'offgrid'`).
- Updated dependencies [6314632]
- Updated dependencies [b018548]
- Updated dependencies [483844f]
- Updated dependencies [35fa212]
- Updated dependencies [eeb9f4e]
  - @adatechnology/game-floorplan@0.2.0

## 1.0.0

### Minor Changes

- 2ec2d1d: Initial release (0.1.0): fortified and abandoned house states as a state plugin, with their items, flags and a configurable seed distribution, plus the ported property test suite.

### Patch Changes

- Updated dependencies [2ec2d1d]
  - @adatechnology/game-floorplan@0.1.0
