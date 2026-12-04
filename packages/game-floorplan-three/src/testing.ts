/**
 * @adatechnology/game-floorplan-three/testing: the test area, bench and scenarios, for the test rooms. Not part of the runtime API.
 */
export { createFloorplanTestModule, FLOORPLAN_AREA_ID } from './test-area/module.js'
export { floorplanAreaParams } from './test-area/url-params.js'
export type { FloorplanAreaParams } from './test-area/url-params.js'
export { createHouseScenarios, SPECIMEN_AT } from './test-area/scenarios.js'
export type { AreaContext } from './test-area/scenarios.js'
export { DEFAULT_SPECIMENS, buildSpecimenMeshes, specimenSpec } from './test-area/specimens.js'
export type { FloorplanEngineLike, FloorplanTestOptions, SpecimenDef, TemplateGroup } from './test-area/types.js'
export type { AreaSite, AreaSiteGround, AreaSiteHouse, AreaSiteStage } from './test-area/site.js'
export {
  OTHER_DOMAIN_FURNITURE,
  PLAN_FURNITURE_WITHOUT_PIECE,
  houseCatalogueCases,
  houseCatalogueRoomId,
  houseCatalogueRoomIds,
  planCatalogueTypes,
  planFurnitureTypes,
} from './test-area/house-catalogue.js'
export type { HouseCatalogueCase, HouseCatalogueContent, HouseCataloguePath, HouseCatalogueRoomIdParams, HouseCatalogueRoomOptions, HouseCatalogueSource } from './test-area/house-catalogue.js'
export { FURNITURE_ITEM_PREFIX } from './test-area/furniture-items.js'
export { houseVegetationMaps } from './vegetation/house-species.js'
export type { HouseVegetationMaps } from './vegetation/house-species.js'
