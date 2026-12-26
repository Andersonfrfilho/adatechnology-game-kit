# @adatechnology/game-vehicles-fleet

## 18.0.0

### Patch Changes

- Updated dependencies [6d18fe4]
- Updated dependencies [626e134]
  - @adatechnology/game-vehicles@0.15.0

## 17.0.1

### Patch Changes

- 017cda7: Veículos: o vidro dianteiro e o traseiro dos carros seguem a curva da cabine até a linha da cintura (o pé da cabine começava 10 cm abaixo e afastava o vidro da carroceria, abrindo uma cunha para dentro do carro), com a moldura acompanhando a borda do vidro; o vão do capô ganhou um canal escuro por baixo; e no sedã e nos carros da mesma família o farol, a lanterna e a placa não deixam mais fresta para ver através do carro. A tampa do porta-malas tem o vinco assentado na pintura.

## 17.0.0

### Patch Changes

- Updated dependencies [be385b3]
  - @adatechnology/game-vehicles@0.14.0

## 16.0.1

### Patch Changes

- 2b775f9: Veículos: abrir uma porta ou tampa não deixa mais uma malha sem triângulos presa ao carro (o corte levava a peça inteira e guardava a malha vazia), e os aviões não nascem com uma; antes disso todo tiro seguinte quebrava ao ler essa malha e atravessava o carro sem marca.

## 16.0.0

### Patch Changes

- Updated dependencies [862a5e3]
  - @adatechnology/game-vehicles@0.13.0

## 15.0.2

### Patch Changes

- 068a781: Os bancos não entram mais na caixa de roda. O banco traseiro dos carros fica mais estreito até 2 cm antes da caixa: almofada e base estreitam, e só os lugares das pontas perdem largura (o do meio fica como estava); encostos, apoios de cabeça e lugares são desenhados e sentados a partir do que sobra, e ninguém senta além da almofada. Nos SUVs de três lugares (`hybrid_suv`, `midsize_suv`, `large_suv`), o lugar do meio passa a apertar os ombros na matriz de encaixe. O banco que perderia mais de 40% da largura (fileiras de ônibus sobre o eixo) fica num pódio sobre a caixa, que vai até onde ficam os pés. O pódio é desenhado depois do veículo inteiro, dentro da base do próprio banco (não cria objeto novo): pisa no assoalho desenhado, e os pés param antes de qualquer coisa que esteja à frente (banco, degrau, catraca, cobrador, outro pódio) ou de onde o assoalho acaba. O corpo expõe as caixas de roda em `c.wheelHousings`. `busRows` aceita `floorFront` para levar o assoalho além da primeira fileira; no `city_bus` o piso baixo vai até o painel e o banco do cobrador fica sobre ele.

## 15.0.1

### Patch Changes

- 6f800ca: Sedã e frota: a caixa de roda é forrada rente à parede do arco (a pintura não aparece mais dentro dela) e a torre de suspensão nasce na coroa do arco; o vinco lateral sai da chapa em vez de ficar como tira sobre a porta; o limpador estacionado deita no pé do para-brisa, sobre o vidro, sem atravessar a visão. A torre sobe ao menos 4 cm sobre a coroa com os parafusos no topo dela (nada fica no ar), o limpador não passa da lateral do para-brisa e a porca do eixo fica 2 mm acima do vidro.

## 15.0.0

### Minor Changes

- fd5d541: Cascos de colisão estáveis a mudanças locais: cada peça do veículo é dividida sozinha até nenhum casco flutuar mais que o nível do modelo (`hullLevel`, `fleetHullLevelOf`, `DivisionLimits.level`), então mudar uma peça muda só os cascos dela (antes a divisão seguia uma ordem global até o teto da classe e redistribuía os cortes pelo carro inteiro). O corte fica entre o eixo cujas metades somam a menor caixa e o maior lado, o que deixar as metades flutuando menos (`cutsOf`), e a área flutuante é amostrada com passos proporcionais à aresta (25 cm até arestas de 1,5 m, no máximo 6 passos por aresta). `planDivision` passa a receber `{ maxHulls, level }` no lugar do número de cascos.

### Patch Changes

- Updated dependencies [fd5d541]
  - @adatechnology/game-vehicles@0.12.0

## 14.1.0

### Minor Changes

- 54cef9d: Casa na rua (spec 011): a rua das casas (planta, obra em etapas, redes, árvores, estacionamento) vira composição do SDK em `game-kit-scene`; chuva que escorre do telhado à boca de lobo (`createRunoff`), chão molhado que escurece e forma poça, vagas marcadas (com motos) e carros do mix civil da frota, quatro árvores pequenas de rua que convivem com postes e redes, vala em corte limpo até o cano com a terra por volume, e `?teste=fuga` no distrito.

## 14.0.0

### Patch Changes

- Updated dependencies [9405144]
  - @adatechnology/game-vehicles@0.11.0

## 13.0.0

### Patch Changes

- Updated dependencies [e413bdc]
- Updated dependencies [e413bdc]
- Updated dependencies [e413bdc]
  - @adatechnology/game-vehicles@0.10.0

## 12.0.0

### Patch Changes

- 991b2e8: A folha traseira de um veículo abre pelo que o modelo desenha, não pela caixa da zona de dano. `lidOpeningOf` (novo, puro) diz o tipo da folha, o recorte, a dobradiça, o ângulo e o espaço do porta-malas: tampa de sedã pela linha da tampa (`VehicleMeta.lidSeam`, gravada por `K.lid`) com a dobradiça no deck; tampa de hatch e de SUV com o vidro traseiro e a moldura dele, dobradiça no teto; tampa da caçamba (`hinge: 'down'`) com a dobradiça no piso, baixando até ficar nivelada, fechada como toda folha. O forro do porta-malas é medido dentro da lataria (atrás da pele traseira, sob o deck, entre as laterais e as rodas) e não aparece onde o veículo não cobre. `cutPanel` aceita uma região (`CutPanelOptions.region`).
- Updated dependencies [991b2e8]
- Updated dependencies [991b2e8]
- Updated dependencies [991b2e8]
  - @adatechnology/game-vehicles@0.9.0

## 11.0.3

### Patch Changes

- cada4e2: Frestas como as montadoras desenham: as linhas das portas, da tampa traseira, do capô e da portinhola de combustível são fios finos (2 mm) sobre a lataria, um pouco mais escuros que a pintura (`userData.gap`, fora dos cascos de colisão); o capô ganha a fresta na carroceria e um vão menor (`gap` em `makeHood`). Os vidros laterais têm borracha fina (fixos) e canaleta (portas) pelo raio por vidro (`seal` em `sideWindows`). O canal da divisão do vidro da porta só cobre a altura dos vidros (`divisionSpan`); o acabamento sob o para-brisa termina com a faixa preta do vidro sem degrau sobre os para-lamas; `fuelDoor` no `FleetCarSpec` desenha a portinhola.

## 11.0.2

### Patch Changes

- 5f30cbd: Vão da porta aberta sem sobras: a linha da porta é desenhada na borda onde ela abre (`seamOnDoorEdge`) e some com a porta aberta; a pele da porta para onde a lateral dobra para baixo do carro (a soleira fica na carroceria); o vidro fixo pequeno atrás da porta fica; o forro do teto segue um teto que desce até o vidro de trás, numa peça só, e não é casco de colisão (`userData.liner`).

  Terceira rodada: a faixa do vão segue o arco da roda em vez de cruzar o pneu; a linha da porta é um fio contínuo sobre a lataria (`userData.doorSeam`, fora dos cascos); o canal do vidro da porta (`userData.doorChannel`) some com a porta aberta; o painel de dentro da porta é o plano reto atrás do forro da cabine (`flat` em `doorShell`, `DOOR_SHELL_MIN_DEPTH`) e a casca fecha só a chapa, não os frisos.

## 11.0.1

### Patch Changes

- 4d8dfad: A janela da porta termina com a porta: onde o vidro lateral passava da borda de trás da porta (que acaba no arco da roda), ele é dividido ali (`doorGlassSplits` e `splitSidePolys`, com as mesmas bordas das zonas de dano, `carDoorEdges`). A parte sobre a porta vai com ela ao abrir; o resto vira vidro fixo sob uma barra preta de 4 cm, ou carroceria quando sobra menos de 15 cm. Corrige o vidro que ficava no ar atrás da porta aberta nos hatches, no `v8_coupe`, no `large_suv` e no `monster_truck`. O teste de aceitação da frota reprova vidro da porta que passa mais de 4 cm da pele dela.

## 11.0.0

### Minor Changes

- 5aa401f: A frota terrestre inteira fica dentro das faixas do banco de provas no Jolt (T6.2d): o adaptador reparte o torque do motor entre diferenciais e esteiras, mistura o atrito roda-chão pelo produto no pico (só nas rodas do veículo) e a esteira pede torque pleno para girar no lugar; a ficha ganha `physicsTorqueScale` (`PHYSICS_TORQUE_SCALE`), o tanque a potência real de um carro de combate e o ciclista a potência constante; a faixa do giro de esteira começa em 0 e a da bicicleta é a dos ciclistas reais (`accelerationSpanByType`); `FLEET_PHYSICS_SOURCES` guarda as fontes. O fator 1,3 da potência das motos saiu da ficha.

### Patch Changes

- Updated dependencies [5aa401f]
  - @adatechnology/game-vehicles-proving@0.4.0

## 10.1.0

### Minor Changes

- 1328766: O teto de cascos por grupo da frota (`fleetHullCeilingOf`) mora no conteúdo; o adaptador o recebe por `fleet.hullCeilingOf`.

## 10.0.0

### Patch Changes

- Updated dependencies [155b35a]
  - @adatechnology/game-vehicles@0.8.0

## 9.0.0

### Minor Changes

- d75f761: Acceleration ratings of cars and SUVs follow the real 0-100 km/h of the model they are inspired by (class bands in the proving ground, sources in the fleet); the gearbox of the physics mapping gets realistic shift times.

### Patch Changes

- Updated dependencies [d75f761]
  - @adatechnology/game-vehicles-proving@0.3.0

## 8.0.0

### Patch Changes

- Updated dependencies [b3670e1]
  - @adatechnology/game-vehicles@0.7.0

## 7.0.0

### Patch Changes

- Updated dependencies [df3fbd5]
  - @adatechnology/game-vehicles-proving@0.2.0

## 6.0.1

### Patch Changes

- 637784d: Farol apagado por um tiro parece apagado: além das lâmpadas, o refletor cromado e os aros cromados da unidade ficam foscos e escuros, e a lente trincada de policarbonato vira uma névoa cinza fosca (antes era um vidro liso quase branco que, com o refletor ainda espelhado, continuava parecendo aceso). O farol dos carros de `motorcycles-cars` passa a registrar o refletor, como os de `cars-extra`. As luzes desenhadas fora das unidades (farol de neblina redondo, luz de rodagem no para-choque) viram lâmpadas próprias (`strayLampsOf`): o tiro quebra e apaga só a que acertou, a de neblina apaga o feixe do seu lado e nenhuma acende de novo ao trocar a chave.

## 6.0.0

### Patch Changes

- Updated dependencies [3dbca8c]
- Updated dependencies [cbb20a2]
- Updated dependencies [f48b676]
- Updated dependencies [65ccb0c]
- Updated dependencies [6168372]
  - @adatechnology/game-vehicles@0.6.0

## 5.0.0

### Patch Changes

- Updated dependencies [379e44f]
  - @adatechnology/game-vehicles@0.5.0

## 4.0.0

### Patch Changes

- Updated dependencies [d64e58a]
- Updated dependencies [bcceeaf]
  - @adatechnology/game-vehicles@0.4.0

## 3.0.0

### Minor Changes

- 3be5d21: Testes e ferramentas no three r160 (o pacote do three passa a pedir `>=0.160.0`); os goldens que o r160 muda foram regravados uma vez: torno dos pneus (ordem dos índices), cores misturadas no espaço linear, um tampo extrudado pelo earcut 2.2.4 e as cores do terreno urbano.

### Patch Changes

- Updated dependencies [d610199]
- Updated dependencies [3be5d21]
- Updated dependencies [c470a2c]
  - @adatechnology/game-vehicles@0.3.0

## 2.0.0

### Minor Changes

- 5718964: Medidas, tintas e cartões de projeto da frota (spec 001, T7.1b): `fleetDims`, `paintPalettes`, `paletteOf`, `colorFromSeed`, `fleetStats` e `fleetCard`, com os dados gerados por `tools/vehicles-catalog` (`DIMS`, `PALETA`, `PALETA_MIL` da Frota Leve e os 69 cartões da Frota). A cor por semente confere com o código do time para as sementes 0 a 499 e 40 textos.
- 1ea43bd: Modo leve e peças danificáveis (spec 001, T7.1a): `createVehicleKit({ lod })` e `kit.build(key, state, zonas, { lod: true })` desenham o mesmo veículo com menos triângulos (porte dos ganchos `[LOD]` da Frota Leve: caixa arredondada com um anel, lofts, grades e geradores do three mais grossos, interiores marcados com `skipLite`), todos os números configuráveis; desligado, nada muda e os 868 goldens da frota continuam idênticos. `kit.damageables(c, matriz?)` devolve as caixas de metal, vidro, borracha e combustível. O `game-vehicles-fleet` aplica os mesmos ganchos nas cópias locais de loft, para-lama e grade.

### Patch Changes

- Updated dependencies [1ea43bd]
- Updated dependencies [35c2caa]
  - @adatechnology/game-vehicles@0.2.0

## 1.0.0

### Minor Changes

- 82add98: Initial release (0.1.0): 69 procedural vehicles in ten groups, fuels, group names, generic crash texts and five damage scenarios for `@adatechnology/game-vehicles`, with English ids and an `en` / `pt-BR` locale table that reproduces the original strings.

### Patch Changes

- b82a6c0: `@adatechnology/game-vehicles` gains `createVehicleDestructible(kit, vehicleCtx, options)`, which makes any built vehicle follow the `DestructibleImpl` of `@adatechnology/game-contracts` (new dependency, types only): every damage zone is a part with a material (steel, aluminium, glass, plastic, rubber), joints (hinge, bolt, weld, glue, clip), new mechanical parts (battery, alternator, gearbox, brakes, steering, shock absorbers, oil pan, tyres, mirrors, pillars, optional tow hitch) with locale names (`mechanics.*`), hits mapped to dent, hole, crack, ricochet, detach, leak, ignite, melt and explode events, parts that really come off and fall, hidden mechanics that change `status()`, and open/close clips for doors, hood and trunk. `buildVehicleItem` builds a vehicle for a viewer that expects the front on +z. The fleet package adds contract tests on real vehicles.
- Updated dependencies [b82a6c0]
- Updated dependencies [7e4a80e]
  - @adatechnology/game-vehicles@0.1.0
