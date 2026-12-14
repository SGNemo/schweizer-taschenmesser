/**
 * The scene kit (living scenes, package 1, docs/design/living-scenes/CONCEPT-KIT.md): every picture a module can
 * show is a crop of the weather's one landscape under the shared sky. Modules give variables (`picture.vars`), the kit
 * owns every drawing.
 */
export { CardPicture, type CardPictureProps } from './CardPicture';
export { CardSign, type CardSignProps } from './CardSign';
export { Panorama, type PanoramaProps } from './Panorama';
export { SkyTile, type SkyTileProps } from './SkyTile';
export { SceneSvg, type Drawing, type SceneSvgProps } from './SceneSvg';
export { kindFor, pictureGate, type PictureGate, type PictureKind } from './gate';
export { panoramaScene, panoramaView, spotScene, tileScene, type PxBox } from './pictures';
export { pictureWidget, scenePictures, usePictureVars } from './usePictureVars';
export { useArrival, ARRIVAL_MS } from './useArrival';
export { useBox, watchRead, type Box } from './useBox';
export { useNear } from './useNear';
export { useSceneEnv, type SceneEnv } from './useSceneEnv';
export { useSceneMotion } from './useSceneMotion';
export { viewFor, viewUp, isUpright, MAX_R, LAND, UP_R } from './view';
export { cullMarkup, type ViewBox } from './cull';
export {
  pictureCost,
  withinCeiling,
  SCENE_CEILING,
  PANORAMA_CEILING,
  SIGN_CEILING,
  TILE_CEILING,
  TILE_AURORA_CEILING,
  FIRST_PAINT_FACTOR,
  type Ceiling,
} from './budget';
export { SPOTS, SPOT_ORDER, spotOf, type Spot, type SpotId, type SpotVars } from './spots';
export { SIGNS, signOf, type Sign, type SignId, type SignValue } from './signs';
export { PictureKindContext, usePictureKind } from './kindContext';
export { markAct, ACT_WINDOW_MS } from './act';
