'use client';
// The clip editor panel: record your flight (F10), then play it back with a camera you direct and export it as a video.
// While a clip plays or exports every other bit of the interface is hidden (the export only ever contains the 3D picture).
import { useState, useSyncExternalStore } from 'react';
import { Box, Button, Flex, Text } from '@chakra-ui/react';
import { EXPORT_SIZES, type ClipDirector } from '@/lib/fly/clips/director';
import { clipSeconds, outputSeconds, playWindow, type DirectorStyle } from '@/lib/fly/clips/clip';

const field = { background: 'rgba(255,255,255,.08)', borderRadius: 4, padding: '2px 4px', color: 'inherit', fontSize: 12, width: '100%' } as const;
export default function ClipStudio({ dir, open, onClose, canvas, onUi }: { dir: ClipDirector; open: boolean; onClose: () => void; canvas: () => HTMLCanvasElement | null; onUi: (hidden: boolean) => void }) {
	useSyncExternalStore(dir.subscribe, dir.getVersion, dir.getVersion);
	const [sizeI, setSizeI] = useState(1), [fps, setFps] = useState(30), [mbps, setMbps] = useState(16), [settle, setSettle] = useState(3);
	const store = typeof localStorage === 'undefined' ? null : localStorage;
	const c = dir.clip, exporting = dir.state === 'exporting', rec = dir.state === 'recording', playing = dir.state === 'playing';
	if (!open && !rec && !exporting && !dir.exp) return null;
	const [w0, w1] = c ? playWindow(c) : [0, 0], dur = c ? clipSeconds(c) : 0, out = c ? outputSeconds(c) : 0;
	const btn = (label: string, on: () => void, dis = false, id?: string) => <Button size="xs" className="holo-btn" onClick={on} isDisabled={dis} data-testid={id}>{label}</Button>;
	return (
		<Box data-keep="1" position="fixed" top="44px" right="10px" zIndex={72} w="290px" maxH="calc(100vh - 70px)" overflowY="auto" p={2} borderRadius="lg" bg="rgba(8,10,20,0.86)" border="1px solid rgba(150,200,255,.3)" fontSize="xs" data-testid="clip-studio">
			<Flex justify="space-between" align="center" mb={1}><Text fontWeight={700} color="#9be8ff">CLIP EDITOR{rec ? ' · REC ' + dir.recSeconds.toFixed(0) + ' s' : ''}</Text>{!exporting && <button type="button" onClick={onClose} aria-label="Close the clip editor" style={{ fontSize: 14 }}>×</button>}</Flex>
			{dir.note && !exporting && <Text color="#ffd27a" mb={1}>{dir.note}</Text>}
			{dir.exp && <Box mb={2} p={1} borderRadius="md" bg="whiteAlpha.100" data-testid="clip-export">
				<Text>{dir.exp.stage === 'done' ? `Done: ${(dir.exp.bytes / 1e6).toFixed(1)} MB` : dir.exp.stage === 'error' ? dir.exp.message : `${dir.exp.message}: frame ${dir.exp.frame} of ${dir.exp.total}`}</Text>
				{(dir.exp.stage === 'rendering' || dir.exp.stage === 'encoding') && <Box h="6px" borderRadius="full" bg="whiteAlpha.200" mt={1}><Box h="6px" borderRadius="full" bg="#9be8ff" style={{ width: `${Math.round((100 * dir.exp.frame) / Math.max(1, dir.exp.total))}%` }} /></Box>}
				<Flex gap={2} mt={1}>
					{dir.exp.stage === 'done' && dir.exp.url && <a href={dir.exp.url} download={`${dir.exp.name}.webm`} style={{ color: '#ffd27a', fontWeight: 700 }} data-testid="clip-download">Save the video (.webm)</a>}
					{(dir.exp.stage === 'rendering' || dir.exp.stage === 'starting') && btn('Cancel', () => dir.cancelExport())}
					{(dir.exp.stage === 'done' || dir.exp.stage === 'error') && btn('Close', () => { dir.dismissExport(); onUi(false); })}
				</Flex>
			</Box>}
			{!exporting && <>
				<Flex gap={1} mb={2} wrap="wrap">
					{rec ? btn('Stop recording (F10)', () => { dir.stopRecording(store); }, false, 'clip-stop-rec') : btn('● Record (F10)', () => { dir.startRecording(); }, dir.state !== 'idle', 'clip-rec')}
					{!rec && c && (playing && !dir.paused ? btn('Pause', () => dir.pause()) : btn('Play', () => { if (dir.play()) onUi(true); }, false, 'clip-play'))}
					{!rec && playing && btn('Stop', () => { dir.stop(); onUi(false); })}
				</Flex>
				{!rec && dir.clips.length === 0 && <Text opacity={0.8}>No clips yet. Fly, press F10 to start recording and F10 again to stop. It records where the ship goes, so you can replay it from any camera and export it with no interface and every tile loaded.</Text>}
				{!rec && dir.clips.length > 0 && <Box mb={2}>
					<select value={dir.selected} onChange={(e) => dir.select(e.target.value)} style={field} data-testid="clip-select">{dir.clips.map((x) => <option key={x.id} value={x.id} style={{ color: '#000' }}>{x.name} ({clipSeconds(x).toFixed(0)} s)</option>)}</select>
				</Box>}
				{!rec && c && <>
					<Box mb={2}><Text opacity={0.8}>Position {dir.playT.toFixed(1)} / {out.toFixed(1)} s</Text><input type="range" min={0} max={Math.max(0.1, out)} step={0.05} value={Math.min(dir.playT, out)} onChange={(e) => { dir.seek(Number(e.target.value)); if (dir.state === 'playing') onUi(true); }} style={{ width: '100%' }} data-testid="clip-scrub" /></Box>
					<Flex gap={2} mb={1} align="center"><Text w="46px">Name</Text><input value={c.name} onChange={(e) => dir.update({ name: e.target.value }, store)} style={field} /></Flex>
					<Flex gap={2} mb={1} align="center"><Text w="46px">Start</Text><input type="range" min={0} max={dur} step={0.1} value={w0} onChange={(e) => dir.update({ trim: [Math.min(Number(e.target.value), w1 - 0.1), w1] }, store)} style={{ width: '100%' }} /><Text w="34px">{w0.toFixed(1)}</Text></Flex>
					<Flex gap={2} mb={1} align="center"><Text w="46px">End</Text><input type="range" min={0} max={dur} step={0.1} value={w1} onChange={(e) => dir.update({ trim: [w0, Math.max(Number(e.target.value), w0 + 0.1)] }, store)} style={{ width: '100%' }} /><Text w="34px">{w1.toFixed(1)}</Text></Flex>
					<Flex gap={2} mb={1} align="center"><Text w="46px">Speed</Text><select value={c.speed} onChange={(e) => dir.update({ speed: Number(e.target.value) }, store)} style={field}>{[0.25, 0.5, 1, 1.5, 2].map((v) => <option key={v} value={v} style={{ color: '#000' }}>{v}x</option>)}</select>
						<Text w="40px">Fade</Text><select value={c.fadeIn} onChange={(e) => dir.update({ fadeIn: Number(e.target.value), fadeOut: Number(e.target.value) }, store)} style={field}>{[0, 0.5, 1, 2].map((v) => <option key={v} value={v} style={{ color: '#000' }}>{v ? v + ' s' : 'none'}</option>)}</select></Flex>
					<Text fontWeight={700} mt={2} color="#9be8ff">Camera</Text>
					<Text opacity={0.8} mb={1}>{c.cam.length ? `${c.cam.length} camera keys. Scrub, move the camera with the mouse and wheel, then add a key.` : 'Normal chase camera. Add keys to direct it.'}</Text>
					<Flex gap={1} wrap="wrap" mb={1}>{btn('Add key here', () => dir.addCamKey(store), false, 'clip-addkey')}{btn('Clear keys', () => dir.clearCam(store), !c.cam.length)}</Flex>
					<Flex gap={1} wrap="wrap" mb={2}>{(['orbit', 'pushin', 'sweep', 'low'] as DirectorStyle[]).map((s) => <span key={s}>{btn(s === 'pushin' ? 'Push in' : s === 'low' ? 'Low angle' : s[0]!.toUpperCase() + s.slice(1), () => dir.autoCam(s, store), false, `clip-auto-${s}`)}</span>)}</Flex>
					<Text fontWeight={700} color="#9be8ff">Export a video</Text>
					<Flex gap={2} mb={1} align="center"><Text w="46px">Size</Text><select value={sizeI} onChange={(e) => setSizeI(Number(e.target.value))} style={field}>{EXPORT_SIZES.map((z, i) => <option key={z.label} value={i} style={{ color: '#000' }}>{z.label}</option>)}</select><Text w="34px">fps</Text><select value={fps} onChange={(e) => setFps(Number(e.target.value))} style={field}>{[24, 30, 60].map((v) => <option key={v} value={v} style={{ color: '#000' }}>{v}</option>)}</select></Flex>
					<Flex gap={2} mb={1} align="center"><Text w="46px">Quality</Text><select value={mbps} onChange={(e) => setMbps(Number(e.target.value))} style={field}>{[8, 16, 30].map((v) => <option key={v} value={v} style={{ color: '#000' }}>{v} Mbit/s</option>)}</select><Text w="34px">Wait</Text><select value={settle} onChange={(e) => setSettle(Number(e.target.value))} style={field} title="Frames the loading counter must stay at zero before each picture is taken">{[2, 3, 5, 8].map((v) => <option key={v} value={v} style={{ color: '#000' }}>{v}</option>)}</select></Flex>
					<Flex gap={1} wrap="wrap">{btn('Export', () => { const el = canvas(); if (!el) return; dir.stop(); onUi(true); const z = EXPORT_SIZES[sizeI]!; void dir.startExport({ width: z.w, height: z.h, fps, mbps, settle }, el); }, dir.state !== 'idle' && dir.state !== 'playing', 'clip-export-go')}{btn('Delete clip', () => dir.remove(c.id, store), dir.state !== 'idle')}</Flex>
					<Text opacity={0.7} mt={1}>Frames are drawn one at a time and wait for the ground and buildings to load, so it can be slow but never blurry. The video has no sound: add your own.</Text>
				</>}
			</>}
		</Box>
	);
}
