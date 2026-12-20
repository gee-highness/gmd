// Real-world data kept on this computer (scripts/fly-data-fetch.mjs, served from /fly/data). It is tried before the network,
// so the parts of the world that were downloaded look the same with no connection. A missing file is normal: the next
// source answers.
import type { TileId } from './geo';

export const LOCAL_DATA = '/fly/data';
export const localHeightUrl = (t: TileId) => `${LOCAL_DATA}/tiles/height/${t.z}/${t.x}/${t.y}.png`;
export const localPhotoUrl = (t: TileId) => `${LOCAL_DATA}/tiles/photo/${t.z}/${t.x}/${t.y}.jpg`;
export const localColourUrl = (t: TileId) => `${LOCAL_DATA}/tiles/colour/${t.z}/${t.x}/${t.y}.jpg`;

/** Deepest zoom downloaded: the whole world, and the home cities. */
export const LOCAL_WORLD_ZOOM = 6;
export const LOCAL_CITY_ZOOM = { height: 12, photo: 13 } as const;
