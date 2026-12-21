// src/components/fly/BandMusic.tsx - your own music on the Band: choose one folder or several, and it plays what is in them.
// The files never leave the computer. The folders are remembered (where the browser allows) so you choose them once.
'use client';
import React, { useEffect, useState } from 'react';
import { Box, Button, Flex, Text } from '@chakra-ui/react';

const AUDIO = /\.(mp3|m4a|aac|ogg|oga|opus|wav|flac)$/i;
interface Track { name: string; folder: string; file: () => Promise<File> }
/* one player for the page: the music carries on with the Band shut */
let player: HTMLAudioElement | null = null, list: Track[] = [], at = -1, shuffle = false, url = '';
const changed = () => window.dispatchEvent(new CustomEvent('fly:music'));
async function playAt(i: number) {
	if (!list.length) return;
	at = (i + list.length) % list.length;
	player ??= new Audio(); player.onended = () => void next(1);
	URL.revokeObjectURL(url); url = URL.createObjectURL(await list[at]!.file()); player.src = url; await player.play().catch(() => undefined); changed();
}
const next = (d: number) => playAt(shuffle && d > 0 ? Math.floor(Math.random() * list.length) : at + d);

type Dir = { name: string; values(): AsyncIterable<{ kind: string; name: string; getFile?: () => Promise<File> } & Partial<Dir>>; queryPermission?: (o: object) => Promise<string>; requestPermission?: (o: object) => Promise<string> };
async function walk(dir: Dir, folder: string, out: Track[], depth = 0) {
	for await (const e of dir.values()) {
		if (e.kind === 'file' && AUDIO.test(e.name)) out.push({ name: e.name.replace(AUDIO, ''), folder, file: e.getFile!.bind(e) });
		else if (e.kind === 'directory' && depth < 4 && out.length < 5000) await walk(e as unknown as Dir, folder, out, depth + 1);
	}
}
/* folder handles kept in the browser's own database */
const db = () => new Promise<IDBDatabase>((ok, no) => { const r = indexedDB.open('fly-music', 1); r.onupgradeneeded = () => r.result.createObjectStore('dirs'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const stored = async (): Promise<Dir[]> => { try { const d = await db(); return await new Promise((ok) => { const r = d.transaction('dirs').objectStore('dirs').get('list'); r.onsuccess = () => ok((r.result as Dir[]) ?? []); r.onerror = () => ok([]); }); } catch { return []; } };
const store = async (dirs: Dir[]) => { try { (await db()).transaction('dirs', 'readwrite').objectStore('dirs').put(dirs, 'list'); } catch { /* not remembered */ } };
async function pickFolders(dirs: Dir[], ask: boolean) {
	const out: Track[] = [];
	for (const d of dirs) {
		let ok = (await d.queryPermission?.({ mode: 'read' })) !== 'prompt';
		if (!ok && ask) ok = (await d.requestPermission?.({ mode: 'read' })) === 'granted';
		if (ok) await walk(d, d.name, out);
	}
	list = out.sort((a, b) => a.folder.localeCompare(b.folder) || a.name.localeCompare(b.name)); at = -1; changed();
}

export default function BandMusic() {
	const [, setN] = useState(0), [dirs, setDirs] = useState<Dir[]>([]), [note, setNote] = useState('');
	const picker = typeof window !== 'undefined' ? (window as unknown as { showDirectoryPicker?: () => Promise<Dir> }).showDirectoryPicker : undefined;
	useEffect(() => {
		const again = () => setN((n) => n + 1); window.addEventListener('fly:music', again);
		void stored().then((d) => { setDirs(d); if (!list.length) void pickFolders(d, false); });
		return () => window.removeEventListener('fly:music', again);
	}, []);
	const add = async () => { try { const d = await picker!(); const all = [...dirs.filter((x) => x.name !== d.name), d]; setDirs(all); void store(all); await pickFolders(all, true); if (!list.length) setNote('No music found there.'); else setNote(''); } catch { /* cancelled */ } };
	const picked = (files: FileList | null) => {
		const more = [...(files ?? [])].filter((f) => AUDIO.test(f.name)).map((f): Track => ({ name: f.name.replace(AUDIO, ''), folder: f.webkitRelativePath.split('/')[0] ?? 'Music', file: async () => f }));
		if (!more.length) { setNote('No music found there.'); return; }
		list = [...list.filter((t) => !more.some((m) => m.folder === t.folder && m.name === t.name)), ...more]; setNote(''); changed();
	};
	const clear = () => { player?.pause(); list = []; at = -1; setDirs([]); void store([]); changed(); };
	const folders = [...new Set(list.map((t) => t.folder))], now = list[at], playing = !!player && !player.paused;
	return (
		<Box fontSize="xs" mb={3} data-testid="band-music">
			<Text fontWeight={700} mb={1}>Your music</Text>
			<Flex gap={1} wrap="wrap" mb={2}>
				{picker ? <Button size="xs" className="holo-btn" onClick={add}>Add a folder</Button>
					: <Button size="xs" className="holo-btn" as="label" cursor="pointer">Add a folder<input type="file" hidden multiple {...{ webkitdirectory: '' }} onChange={(e) => picked(e.target.files)} /></Button>}
				{dirs.length > 0 && !list.length && <Button size="xs" className="holo-btn" onClick={() => void pickFolders(dirs, true)}>Load my folders</Button>}
				{(list.length > 0 || dirs.length > 0) && <Button size="xs" className="holo-btn" onClick={clear}>Forget folders</Button>}
			</Flex>
			{note && <Text>{note}</Text>}
			{list.length > 0 && <>
				<Text opacity={0.7}>{list.length} tracks in {folders.join(', ')}</Text>
				<Text my={1}>{now ? `♪ ${now.name}` : 'Nothing playing'}</Text>
				<Flex gap={1} wrap="wrap" mb={1}>
					<Button size="xs" className="holo-btn" onClick={() => void next(-1)} aria-label="Previous track">⏮</Button>
					<Button size="xs" className="holo-btn" onClick={() => { if (playing) { player!.pause(); changed(); } else if (player && at >= 0) void player.play().then(changed); else void playAt(0); }}>{playing ? 'Pause' : 'Play'}</Button>
					<Button size="xs" className="holo-btn" onClick={() => void next(1)} aria-label="Next track">⏭</Button>
					<Button size="xs" className="holo-btn" aria-pressed={shuffle} onClick={() => { shuffle = !shuffle; changed(); }}>Shuffle {shuffle ? 'on' : 'off'}</Button>
				</Flex>
				<input type="range" min={0} max={1} step={0.05} defaultValue={player?.volume ?? 0.8} onChange={(e) => { player ??= new Audio(); player.volume = +e.target.value; }} aria-label="Your music volume" />
				<Box maxH="160px" overflowY="auto" mt={1}>{list.slice(0, 200).map((t, i) => <Text key={`${t.folder}/${t.name}/${i}`} cursor="pointer" fontWeight={i === at ? 700 : 400} onClick={() => void playAt(i)}>• {t.name}</Text>)}</Box>
			</>}
		</Box>
	);
}
