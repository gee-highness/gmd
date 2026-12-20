// src/lib/fly/worlds/sites.ts
// Landing sites and bases on every landable body: real landmarks (Apollo, Mars rovers, named basins) plus 2185 settlements. Coordinates are the
// usual published ones (rounded, ⚠ from memory); each gets its own Dock-style pad and job board like an Earth city.
import { type BodyId } from './bodies';

export interface Site { id: string; name: string; body: BodyId; lat: number; lon: number; blurb: string; /** settlement population in 2185 (0 = outpost/landmark) */ pop: number }
export const SITES: Site[] = [
	{ id: 'moon-tranquility', name: 'Tranquility Base', body: 'Moon', lat: 0.67, lon: 23.47, blurb: 'Apollo 11 landing site, now a heritage park under glass.', pop: 0 },
	{ id: 'moon-shackleton', name: 'Shackleton Station', body: 'Moon', lat: -89.9, lon: 0, blurb: 'South-pole crater rim in near-permanent sunlight; ice in the shadow below.', pop: 120_000 },
	{ id: 'moon-tycho', name: 'Tycho City', body: 'Moon', lat: -43.3, lon: -11.4, blurb: 'Bright ray crater; the Lunar Combine\'s main mining port.', pop: 900_000 },
	{ id: 'moon-copernicus', name: 'Copernicus Reach', body: 'Moon', lat: 9.6, lon: -20.1, blurb: 'Terraced crater on the nearside; observatory and Mass Driver.', pop: 40_000 },
	{ id: 'moon-farside', name: 'Aitken Deep', body: 'Moon', lat: -53, lon: -169, blurb: 'South Pole–Aitken basin floor: radio-quiet farside telescopes.', pop: 5_000 },
	{ id: 'moon-selene', name: 'Selene City', body: 'Moon', lat: 28.5, lon: 17.0, blurb: 'The first lunar city, domes and lava-tube streets on the Sea of Serenity.', pop: 2_400_000 },
	{ id: 'moon-array', name: 'Far-Side Array', body: 'Moon', lat: -12, lon: 178, blurb: 'Radio dishes shielded from all of Earth\'s noise. Keep transmitters quiet.', pop: 800 },
	{ id: 'moon-driver', name: 'Mare Mass Driver', body: 'Moon', lat: 1.5, lon: 31.0, blurb: 'A 12 km electromagnetic rail that throws ore to lunar orbit.', pop: 6_000 },
	{ id: 'moon-he3', name: 'Procellarum He-3 Works', body: 'Moon', lat: 20, lon: -55, blurb: 'Strip mine baking helium-3 out of old regolith.', pop: 22_000 },
	{ id: 'moon-hide', name: 'The Quiet Crater', body: 'Moon', lat: 5, lon: -160, blurb: 'No beacon, no customs, no questions.', pop: 300 },
	{ id: 'mars-jezero', name: 'Jezero Port', body: 'Mars', lat: 18.4, lon: 77.5, blurb: 'Ancient river delta and the first Mars Line spaceport.', pop: 1_800_000 },
	{ id: 'mars-gale', name: 'Gale Dome', body: 'Mars', lat: -5.4, lon: 137.8, blurb: 'Crater with a 5 km mound; a rover memorial.', pop: 300_000 },
	{ id: 'mars-olympus', name: 'Olympus Anchor', body: 'Mars', lat: 18.65, lon: -133.8, blurb: 'Summit pad above 21 km: a launch point with barely any air to climb through.', pop: 20_000 },
	{ id: 'mars-valles', name: 'Valles Rim', body: 'Mars', lat: -13, lon: -63, blurb: 'Cliff-edge town above the great canyon.', pop: 400_000 },
	{ id: 'mars-hellas', name: 'Hellas Deep', body: 'Mars', lat: -42, lon: 70, blurb: 'Lowest ground on Mars, thickest air, the farming basin.', pop: 900_000 },
	{ id: 'mercury-caloris', name: 'Caloris Foundry', body: 'Mercury', lat: 30.5, lon: -170.2, blurb: 'Basin smelters running on near-permanent sun.', pop: 15_000 },
	{ id: 'venus-maxwell', name: 'Maxwell Heights', body: 'Venus', lat: 65.2, lon: 3.3, blurb: 'Highest ground on Venus; still 700 K and 4 MPa.', pop: 0 },
	{ id: 'io-loki', name: 'Loki Tap', body: 'Io', lat: 13, lon: 50, blurb: 'Geothermal power and sulphur beside a lava lake.', pop: 3_000 },
	{ id: 'europa-conamara', name: 'Conamara Ice Dock', body: 'Europa', lat: 9, lon: -274 + 360, blurb: 'Gateway to the sub-ice ocean.', pop: 30_000 },
	{ id: 'ganymede-galileo', name: 'Galileo Regio Port', body: 'Ganymede', lat: 20, lon: 160, blurb: 'The largest moon: the outer system\'s hub.', pop: 200_000 },
	{ id: 'callisto-valhalla', name: 'Valhalla Rest', body: 'Callisto', lat: 15, lon: -56, blurb: 'Quiet, radiation-safe stop on the way out.', pop: 60_000 },
	{ id: 'titan-kraken', name: 'Kraken Harbour', body: 'Titan', lat: 68, lon: -50, blurb: 'Methane-sea port under an orange sky; thick air, 1.4 bar.', pop: 90_000 },
	{ id: 'pluto-sputnik', name: 'Sputnik Landing', body: 'Pluto', lat: 25, lon: 175, blurb: 'The heart-shaped plain of nitrogen ice: the farthest dock anyone keeps lit.', pop: 600 },
	{ id: 'pluto-tombaugh', name: 'Tombaugh Heights', body: 'Pluto', lat: -12, lon: 150, blurb: 'Water-ice mountains 3.5 km high above the dark.', pop: 0 },
	{ id: 'charon-mordor', name: 'Mordor Watch', body: 'Charon', lat: 20, lon: 0, blurb: 'Sub-Pluto outpost where Pluto hangs fixed in the sky.', pop: 0 },
	{ id: 'triton-cryo', name: 'Cryo Anchor', body: 'Triton', lat: -30, lon: 0, blurb: 'Nitrogen geysers; the last stop before the dark.', pop: 1_000 },
];
export const sitesOn = (b: BodyId) => SITES.filter((s) => s.body === b);
export const siteById = (id: string) => SITES.find((s) => s.id === id);
