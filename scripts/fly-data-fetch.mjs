// Downloads the free real-world data the game can use offline: maps, elevation, planet surfaces, cities, recordings.
// Smallest version of everything (1K textures, low map zoom, 50m outlines). Most useful things first, resumable:
// run it again and it only fetches what is missing. Everything lands in .fly-data/ (not committed).
//   node --use-system-ca scripts/fly-data-fetch.mjs     (the flag lets an antivirus that inspects HTTPS be trusted)
import { mkdir, writeFile, rename, stat, readFile, appendFile } from 'node:fs/promises';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..'), OUT = path.join(ROOT, '.fly-data');
const UA = 'fly-game-offline-setup/1.0';
// a slow or busy line needs longer than the default 10 s to connect, and IPv6 here may go nowhere
import net from 'node:net';
net.setDefaultAutoSelectFamilyAttemptTimeout(5000);
const t0 = Date.now();
let bytes = 0, files = 0, failed = 0;
const rate = () => bytes / 1024 / Math.max(1, (Date.now() - t0) / 1000);
const note = async (s) => { const line = `${new Date().toLocaleTimeString()} ${s}`; console.log(line); await appendFile(path.join(OUT, 'download.log'), line + '\n'); };
const exists = async (f) => { try { return (await stat(f)).size > 0; } catch { return false; } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** One file. `type` must appear in the content type, so an error page is never saved as data. */
async function get(url, file, { type, init, tries = 3, mirrors } = {}) {
	const dest = path.join(OUT, file);
	if (await exists(dest)) return true;
	for (let i = 1; i <= tries; i++) {
		try {
			const res = await fetch(mirrors ? mirrors[(i - 1) % mirrors.length] : url, { ...init, headers: { 'User-Agent': UA, ...init?.headers }, signal: AbortSignal.timeout(180000) });
			if (res.status === 404) return false;
			if (!res.ok) throw new Error(`HTTP ${res.status}`);
			const got = res.headers.get('content-type') ?? '';
			if (got.includes('text/html') || (type && !got.includes(type))) throw new Error(`unexpected ${got}`);
			const data = Buffer.from(await res.arrayBuffer());
			await mkdir(path.dirname(dest), { recursive: true });
			await writeFile(dest + '.part', data); await rename(dest + '.part', dest);
			bytes += data.length; files++;
			return true;
		} catch (e) {
			if (i === tries) { failed++; await note(`FAILED ${url} : ${e.message} ${e.cause?.code ?? ""}`); return false; }
			await sleep(2000 * i);
		}
	}
}

/** Many files, a few at a time. */
async function group(name, jobs, { at = 8, pause = 0 } = {}) {
	await note(`--- ${name}: ${jobs.length} files`);
	let next = 0, done = 0, ok = 0, last = Date.now();
	await Promise.all(Array.from({ length: at }, async () => {
		while (next < jobs.length) {
			const [url, file, o] = jobs[next++];
			if (await get(url, file, o)) ok++;
			done++;
			if (pause) await sleep(pause);
			if (Date.now() - last > 30000) { last = Date.now(); await note(`${name} ${done}/${jobs.length}, ${(bytes / 1e6).toFixed(0)} MB total, ${rate().toFixed(0)} KB/s`); }
		}
	}));
	await note(`${name} done: ${ok}/${jobs.length}`);
}

const range = (z) => Array.from({ length: 2 ** z }, (_, i) => i);
const world = (maxZ) => range(3).length && Array.from({ length: maxZ + 1 }, (_, z) => range(z).flatMap((x) => range(z).map((y) => ({ z, x, y })))).flat();
/** Web-Mercator tiles within `km` of a place. */
function around(lat, lon, z, km) {
	const n = 2 ** z, dLat = km / 111, dLon = km / (111 * Math.cos((lat * Math.PI) / 180));
	const tx = (l) => Math.floor(((l + 180) / 360) * n), ty = (l) => Math.floor(((1 - Math.asinh(Math.tan((l * Math.PI) / 180)) / Math.PI) / 2) * n);
	const out = [];
	for (let x = tx(lon - dLon); x <= tx(lon + dLon); x++) for (let y = ty(lat + dLat); y <= ty(lat - dLat); y++) out.push({ z, x: ((x % n) + n) % n, y });
	return out;
}

await mkdir(OUT, { recursive: true });
await note('start');

const hubSource = await readFile(path.join(ROOT, 'src/lib/fly/earth/hubs.ts'), 'utf8');
const hubs = [...hubSource.matchAll(/id: '(hub-[^']+)'.*?lat: (-?[\d.]+), lon: (-?[\d.]+)/g)].map((m) => ({ id: m[1], lat: Number(m[2]), lon: Number(m[3]) }));
await note(`${hubs.length} home cities`);

// 1. places: airports and country / city / river / road outlines (public domain)
const NE = 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson';
await group('places', [
	...['airports', 'runways', 'countries'].map((n) => [`https://davidmegginson.github.io/ourairports-data/${n}.csv`, `places/${n}.csv`]),
	...['coastline', 'rivers_lake_centerlines', 'lakes', 'populated_places_simple', 'admin_0_countries'].map((n) => [`${NE}/ne_50m_${n}.geojson`, `places/ne_50m_${n}.geojson`]),
	...['urban_areas', 'airports', 'ports'].map((n) => [`${NE}/ne_50m_${n}.geojson`, `places/ne_50m_${n}.geojson`, { tries: 1 }]),
	[`${NE}/ne_10m_airports.geojson`, 'places/ne_10m_airports.geojson'],
	[`${NE}/ne_10m_ports.geojson`, 'places/ne_10m_ports.geojson'],
], { at: 4 });

// 3. real surfaces of the Moon and planets (NASA Solar System Treks, public domain)
const trek = (body, layer, maxZ) => Array.from({ length: maxZ + 1 }, (_, z) => range(z).flatMap((y) => Array.from({ length: 2 ** (z + 1) }, (_, x) => [`https://trek.nasa.gov/tiles/${body}/EQ/${layer}/1.0.0/default/default028mm/${z}/${y}/${x}.jpg`, `planets/${body.toLowerCase()}/${z}/${y}/${x}.jpg`, { type: 'image' }]))).flat();
await group('planet surfaces', [
	...trek('Moon', 'LRO_WAC_Mosaic_Global_303ppd_v02', 2),
	...trek('Mars', 'Mars_Viking_MDIM21_ClrMosaic_global_232m', 2),
	...trek('Mercury', 'Mercury_MESSENGER_MDIS_Basemap_BDR_Mosaic_Global_166m', 2),
], { at: 6 });
await group('moon heights', [['https://svs.gsfc.nasa.gov/vis/a000000/a004700/a004720/ldem_4_uint.tif', 'planets/moon_heights_4ppd.tif']], { at: 1 });

// (Kenney's CC0 sound and model packs refuse automated downloads: they are fetched by hand from kenney.nl/assets.)

// 5. skies and surface materials, 1K (Poly Haven, CC0)
const api = async (u) => (await fetch(`https://api.polyhaven.com/${u}`, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(60000) })).json();
const materials = [];
try {
	const skies = ['kloofendal_48d_partly_cloudy_puresky', 'syferfontein_1d_clear_puresky', 'qwantani_dusk_2_puresky', 'kloppenheim_02_puresky', 'qwantani_night_puresky'];
	const surfaces = ['metal_plate', 'metal_plate_02', 'rusty_metal_02', 'corrugated_iron', 'concrete_floor_02', 'concrete_wall_008', 'asphalt_02', 'rock_ground', 'aerial_rocks_02', 'sandy_gravel_02', 'brown_mud_leaves_01', 'fabric_pattern_07', 'leather_white', 'rubber_tiles', 'wood_floor_deck', 'painted_plaster_wall', 'floor_tiles_06', 'brick_wall_10', 'grass_path_2', 'snow_02'];
	for (const id of skies) { const f = await api(`files/${id}`); const u = f?.hdri?.['1k']?.hdr?.url; if (u) materials.push([u, `skies/${id}_1k.hdr`]); }
	for (const id of surfaces) {
		const f = await api(`files/${id}`);
		for (const [key, short] of [['Diffuse', 'diff'], ['nor_gl', 'nor'], ['Rough', 'rough']]) { const u = f?.[key]?.['1k']?.jpg?.url; if (u) materials.push([u, `materials/${id}/${short}.jpg`, { type: 'image' }]); }
	}
} catch (e) { await note(`polyhaven: ${e.message}`); }
await group('skies and materials', materials, { at: 4 });

// 6. whole-world ground: heights and satellite colour to zoom 6 (about 2.4 km per pixel)
await group('world colour', world(6).map((t) => [`https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/BlueMarble_NextGeneration/default/GoogleMapsCompatible_Level8/${t.z}/${t.y}/${t.x}.jpeg`, `tiles/colour/${t.z}/${t.x}/${t.y}.jpg`, { type: 'image' }]));
// whole-world heights to zoom 6 are already in the game's offline pack (public/packs/world-terrain.pmtiles): not fetched again

// 7. close-up ground around each home city: heights to zoom 12, satellite colour to zoom 13
const near = hubs.flatMap((h) => [[7, 100], [8, 60], [9, 35], [10, 18], [11, 9], [12, 5]].flatMap(([z, km]) => around(h.lat, h.lon, z, km)));
await group('city heights', near.map((t) => [`https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${t.z}/${t.x}/${t.y}.png`, `tiles/height/${t.z}/${t.x}/${t.y}.png`, { type: 'image' }]));
const photo = hubs.flatMap((h) => [[7, 100], [8, 60], [9, 35], [10, 18], [11, 9], [12, 6], [13, 3]].flatMap(([z, km]) => around(h.lat, h.lon, z, km)));
await group('city photos', photo.map((t) => [`https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/${t.z}/${t.y}/${t.x}.jpg`, `tiles/photo/${t.z}/${t.x}/${t.y}.jpg`, { type: 'image' }]), { at: 4 });

// last: buildings around each home city (OpenStreetMap, ODbL), one request at a time
await group('buildings', hubs.map((h) => {
	const d = 0.006, dLon = d / Math.cos((h.lat * Math.PI) / 180);
	const q = `[out:json][timeout:60];way["building"](${h.lat - d},${h.lon - dLon},${h.lat + d},${h.lon + dLon});out tags geom;`;
	const mirrors = ['overpass.private.coffee', 'overpass.kumi.systems', 'overpass-api.de'].map((m) => `https://${m}/api/interpreter`);
	return [mirrors[0], `buildings/${h.id}.json`, { type: 'json', init: { method: 'POST', body: 'data=' + encodeURIComponent(q), headers: { 'Content-Type': 'application/x-www-form-urlencoded' } }, tries: 6, mirrors }];
}), { at: 1, pause: 5000 });

await note(`ALL DONE: ${files} new files, ${(bytes / 1e6).toFixed(0)} MB, ${failed} failed, ${((Date.now() - t0) / 60000).toFixed(1)} min`);
