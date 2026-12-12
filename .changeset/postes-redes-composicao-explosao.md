---
'@adatechnology/game-contracts': minor
'@adatechnology/game-urban': patch
'@adatechnology/game-urban-three': minor
'@adatechnology/game-kit-scene': minor
---

Map power composition (spec 028, T4.2 and T4.3): `composeCity`, `composeVillage`, `composeNeighborhood` and `composeHighway` in `game-kit-scene` lay the networks of a plan by context preset (`composeCityNetworks` takes `avoid` now); a blast reaches the poles still drawn as instances (`PoleDestructionPort.applyBlast` gives them the explosive hit of the blast's own point and energy, `PolePromotionManager.hitByBlast` takes `energy` instead of an invented `impulse`; `attachPowerNetworks` hears the world's `blast` and `explode` events and has `blast()` for a host whose blast tells nothing); the pole port follows the pieces of a pole by the meshes the renderer tags and takes any host with a destruction world and a renderer (`PoleWorldHost`), so the interactables test area uses it instead of its own copy.
