# @adatechnology/game-kit-scene

## 0.5.3

### Patch Changes

- Updated dependencies [ece2677]
- Updated dependencies [622e172]
- Updated dependencies [73e0afe]
- Updated dependencies [4e78996]
- Updated dependencies [27b8380]
- Updated dependencies [18dae89]
- Updated dependencies [9438fb1]
- Updated dependencies [c1a17be]
- Updated dependencies [2eea6a3]
  - @adatechnology/game-terrain-three@0.7.10
  - @adatechnology/game-floorplan-three@15.0.0
  - @adatechnology/game-floorplan-structure@7.0.0
  - @adatechnology/game-contracts@0.62.1
  - @adatechnology/game-floorplan@0.8.0
  - @adatechnology/game-urban@1.1.0
  - @adatechnology/game-urban-three@0.9.3
  - @adatechnology/game-vehicles@0.14.7
  - @adatechnology/game-kit-defaults@1.10.3
  - @adatechnology/game-shapes-three@0.6.1
  - @adatechnology/game-vehicles-three@0.20.2

## 0.5.2

### Patch Changes

- Updated dependencies [5f23085]
  - @adatechnology/game-floorplan-three@14.1.3
  - @adatechnology/game-vegetation@0.6.0
  - @adatechnology/game-urban-three@0.9.2
  - @adatechnology/game-vegetation-species@0.4.3

## 0.5.1

### Patch Changes

- c6629cd: `showLotPlant` and `returnPlantToLot` undo the hide of a plant of a merged lot. A pole or tree brought down stops no walk, a tree or wire taken out of its merged drawing goes back when its stage is taken down, and the street's obstacles are one list, rebuilt only on a world event of theirs or a change of level.
- Updated dependencies [c6629cd]
  - @adatechnology/game-vegetation@0.5.0
  - @adatechnology/game-urban-three@0.9.1
  - @adatechnology/game-floorplan-three@14.1.2
  - @adatechnology/game-vegetation-species@0.4.2

## 0.5.0

### Minor Changes

- d651052: The street of the houses room stands in the world by the assemblies `attachStreet` uses: parked cars, poles and trees stop shots and walking bodies, and the lamps follow the hour of the room's weather. `AreaSite` takes `step`, `collide` and `solids`; `standTrees`, `standParking` and `bindPlantParts` are new; a standing pole is drawn by its instanced pieces until it is first touched (`attachPowerNetworks` option `standPoles`).

  `StreetWorld.destruction` of `createStreetSite` now takes the world and renderer of a `KitWorld`.

### Patch Changes

- Updated dependencies [bdca65e]
- Updated dependencies [80e8900]
- Updated dependencies [e099193]
- Updated dependencies [21c87fe]
- Updated dependencies [b4a157a]
- Updated dependencies [565e12b]
- Updated dependencies [e0c0444]
- Updated dependencies [cb71c98]
- Updated dependencies [0e1cc8a]
- Updated dependencies [2e30af0]
- Updated dependencies [d651052]
  - @adatechnology/game-floorplan-three@14.1.0
  - @adatechnology/game-floorplan-structure@6.4.0
  - @adatechnology/game-contracts@0.62.0
  - @adatechnology/game-shapes-three@0.6.0
  - @adatechnology/game-vegetation@0.4.0
  - @adatechnology/game-urban-three@0.9.0
  - @adatechnology/game-kit-defaults@1.10.1
  - @adatechnology/game-floorplan@0.7.11
  - @adatechnology/game-terrain-three@0.7.9
  - @adatechnology/game-urban@1.0.3
  - @adatechnology/game-vehicles@0.14.6
  - @adatechnology/game-vehicles-three@0.20.1
  - @adatechnology/game-weather@0.3.47
  - @adatechnology/game-weather-three@0.6.31
  - @adatechnology/game-vegetation-species@0.4.1

## 0.4.0

### Minor Changes

- 647e6ad: Parked vehicles collide: `attachStreet` stands each parked vehicle in the world as the destructible of its model (`standVehicle`, also exported for loose vehicles), so shots, blasts and debris stop on it, and `StreetPack.footprints` tells the ground each takes for a walk grid. `createVehiclesThree` exports `primaryPaint`.

### Patch Changes

- Updated dependencies [fc86f71]
- Updated dependencies [4de27b9]
- Updated dependencies [647e6ad]
  - @adatechnology/game-floorplan-three@14.0.3
  - @adatechnology/game-kit-defaults@1.10.0
  - @adatechnology/game-vehicles-three@0.20.0

## 0.3.0

### Minor Changes

- f20cf7e: Map power composition (spec 028, T4.2 and T4.3): `composeCity`, `composeVillage`, `composeNeighborhood` and `composeHighway` in `game-kit-scene` lay the networks of a plan by context preset (`composeCityNetworks` takes `avoid` now); a blast reaches the poles still drawn as instances (`PoleDestructionPort.applyBlast` gives them the explosive hit of the blast's own point and energy, `PolePromotionManager.hitByBlast` takes `energy` instead of an invented `impulse`; `attachPowerNetworks` hears the world's `blast` and `explode` events and has `blast()` for a host whose blast tells nothing); the pole port follows the pieces of a pole by the meshes the renderer tags and takes any host with a destruction world and a renderer (`PoleWorldHost`), so the interactables test area uses it instead of its own copy.

### Patch Changes

- Updated dependencies [5aa022f]
- Updated dependencies [f20cf7e]
  - @adatechnology/game-floorplan-three@14.0.2
  - @adatechnology/game-contracts@0.61.0
  - @adatechnology/game-urban@1.0.2
  - @adatechnology/game-urban-three@0.8.0
  - @adatechnology/game-floorplan@0.7.10
  - @adatechnology/game-floorplan-structure@6.3.7
  - @adatechnology/game-kit-defaults@1.9.1
  - @adatechnology/game-terrain-three@0.7.8
  - @adatechnology/game-vegetation@0.3.2
  - @adatechnology/game-vehicles@0.14.5
  - @adatechnology/game-vehicles-three@0.19.6
  - @adatechnology/game-weather@0.3.46
  - @adatechnology/game-weather-three@0.6.30

## 0.2.7

### Patch Changes

- Updated dependencies [a188b1f]
- Updated dependencies [9a6f9c3]
  - @adatechnology/game-contracts@0.60.0
  - @adatechnology/game-floorplan@0.7.9
  - @adatechnology/game-floorplan-structure@6.3.6
  - @adatechnology/game-floorplan-three@14.0.1
  - @adatechnology/game-kit-defaults@1.8.3
  - @adatechnology/game-terrain-three@0.7.7
  - @adatechnology/game-urban@1.0.1
  - @adatechnology/game-urban-three@0.7.7
  - @adatechnology/game-vegetation@0.3.1
  - @adatechnology/game-vehicles@0.14.4
  - @adatechnology/game-vehicles-three@0.19.5
  - @adatechnology/game-weather@0.3.45
  - @adatechnology/game-weather-three@0.6.29

## 0.2.6

### Patch Changes

- Updated dependencies [62e8b6a]
- Updated dependencies [6299565]
- Updated dependencies [8f92f2f]
- Updated dependencies [2fa8113]
- Updated dependencies [dc97a9e]
- Updated dependencies [35babfc]
- Updated dependencies [aca8447]
- Updated dependencies [46f0787]
- Updated dependencies [499d75c]
- Updated dependencies [f9b37c3]
- Updated dependencies [851e2d1]
- Updated dependencies [756a954]
- Updated dependencies [8623a7d]
  - @adatechnology/game-contracts@0.59.0
  - @adatechnology/game-floorplan-three@14.0.0
  - @adatechnology/game-vegetation@0.3.0
  - @adatechnology/game-vegetation-species@0.4.0
  - @adatechnology/game-vehicles@0.14.2
  - @adatechnology/game-urban@1.0.0
  - @adatechnology/game-urban-three@0.7.6
  - @adatechnology/game-kit-defaults@1.8.1
  - @adatechnology/game-vehicles-three@0.19.3
  - @adatechnology/game-weather-three@0.6.28
  - @adatechnology/game-floorplan-structure@6.3.5
  - @adatechnology/game-floorplan@0.7.8
  - @adatechnology/game-terrain-three@0.7.6
  - @adatechnology/game-weather@0.3.44

## 0.2.5

### Patch Changes

- Updated dependencies [f76943c]
- Updated dependencies [be385b3]
  - @adatechnology/game-floorplan-three@13.5.0
  - @adatechnology/game-kit-defaults@1.7.0
  - @adatechnology/game-contracts@0.58.0
  - @adatechnology/game-vehicles@0.14.0
  - @adatechnology/game-vehicles-three@0.19.0
  - @adatechnology/game-urban-three@0.7.4
  - @adatechnology/game-vehicles-fleet@17.0.0
  - @adatechnology/game-floorplan@0.7.7
  - @adatechnology/game-floorplan-structure@6.3.4
  - @adatechnology/game-terrain-three@0.7.5
  - @adatechnology/game-urban@0.9.5
  - @adatechnology/game-weather@0.3.43
  - @adatechnology/game-weather-three@0.6.26

## 0.2.4

### Patch Changes

- Updated dependencies [862a5e3]
  - @adatechnology/game-contracts@0.57.0
  - @adatechnology/game-vehicles@0.13.0
  - @adatechnology/game-floorplan@0.7.6
  - @adatechnology/game-floorplan-structure@6.3.3
  - @adatechnology/game-floorplan-three@13.4.3
  - @adatechnology/game-kit-defaults@1.6.3
  - @adatechnology/game-terrain-three@0.7.4
  - @adatechnology/game-urban@0.9.4
  - @adatechnology/game-urban-three@0.7.3
  - @adatechnology/game-vehicles-fleet@16.0.0
  - @adatechnology/game-vehicles-three@0.18.2
  - @adatechnology/game-weather@0.3.42
  - @adatechnology/game-weather-three@0.6.25

## 0.2.3

### Patch Changes

- Updated dependencies [6f3726b]
  - @adatechnology/game-contracts@0.56.0
  - @adatechnology/game-vehicles-three@0.18.1
  - @adatechnology/game-floorplan@0.7.5
  - @adatechnology/game-floorplan-structure@6.3.2
  - @adatechnology/game-floorplan-three@13.4.2
  - @adatechnology/game-kit-defaults@1.6.2
  - @adatechnology/game-terrain-three@0.7.3
  - @adatechnology/game-urban@0.9.3
  - @adatechnology/game-urban-three@0.7.2
  - @adatechnology/game-vehicles@0.12.1
  - @adatechnology/game-weather@0.3.41
  - @adatechnology/game-weather-three@0.6.24

## 0.2.2

### Patch Changes

- Updated dependencies [fd5d541]
  - @adatechnology/game-vehicles@0.12.0
  - @adatechnology/game-vehicles-three@0.18.0
  - @adatechnology/game-vehicles-fleet@15.0.0
  - @adatechnology/game-kit-defaults@1.6.0
  - @adatechnology/game-urban@0.9.2

## 0.2.1

### Patch Changes

- Updated dependencies [d348e69]
  - @adatechnology/game-contracts@0.55.0
  - @adatechnology/game-floorplan@0.7.4
  - @adatechnology/game-floorplan-structure@6.3.1
  - @adatechnology/game-floorplan-three@13.4.1
  - @adatechnology/game-kit-defaults@1.5.2
  - @adatechnology/game-terrain-three@0.7.1
  - @adatechnology/game-urban@0.9.1
  - @adatechnology/game-urban-three@0.7.1
  - @adatechnology/game-vehicles@0.11.4
  - @adatechnology/game-vehicles-three@0.17.3
  - @adatechnology/game-weather@0.3.40
  - @adatechnology/game-weather-three@0.6.22

## 0.2.0

### Minor Changes

- 54cef9d: Casa na rua (spec 011): a rua das casas (planta, obra em etapas, redes, árvores, estacionamento) vira composição do SDK em `game-kit-scene`; chuva que escorre do telhado à boca de lobo (`createRunoff`), chão molhado que escurece e forma poça, vagas marcadas (com motos) e carros do mix civil da frota, quatro árvores pequenas de rua que convivem com postes e redes, vala em corte limpo até o cano com a terra por volume, e `?teste=fuga` no distrito.

### Patch Changes

- Updated dependencies [93fd867]
- Updated dependencies [54cef9d]
- Updated dependencies [1d8e2d4]
  - @adatechnology/game-urban-three@0.7.0
  - @adatechnology/game-terrain-three@0.7.0
  - @adatechnology/game-urban@0.9.0
  - @adatechnology/game-floorplan-structure@6.3.0
  - @adatechnology/game-floorplan-three@13.4.0
  - @adatechnology/game-vegetation-species@0.3.0
  - @adatechnology/game-vehicles-fleet@14.1.0
  - @adatechnology/game-kit-defaults@1.5.1
