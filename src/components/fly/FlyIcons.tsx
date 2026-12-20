// Line icons for the Vault terminal and a small drawing for empty lists. Inline SVG, so nothing to download.
import React from 'react';
import { Box, Text } from '@chakra-ui/react';

const PATHS: Record<string, string> = {
	Fleet: 'M3 15l9-11 9 11-9-3zM9 17l3 4 3-4', Jobs: 'M4 8h16v12H4zM9 8V5h6v3', Market: 'M4 9h16l-2 11H6zM8 9l4-6 4 6', Worlds: 'M12 3a9 9 0 100 18 9 9 0 000-18M3 12h18M12 3c3 3 3 15 0 18-3-3-3-15 0-18',
	Science: 'M10 3h4M11 3v6L5 20h14L13 9V3', Codex: 'M5 4h10a3 3 0 013 3v13H8a3 3 0 01-3-3zM8 8h7M8 12h7', Crew: 'M9 11a3 3 0 100-6 3 3 0 000 6M3 20c0-6 12-6 12 0M17 11a2.5 2.5 0 100-5M17 15c3 0 4 2 4 5',
	People: 'M4 5h16v11H9l-5 4z', HUD: 'M3 7V3h4M17 3h4v4M21 17v4h-4M7 21H3v-4M12 8v8M8 12h8', Career: 'M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.6 6.7 19.4l1.2-6L3.4 9.3l6-.7z',
	Status: 'M3 12h4l3-7 4 14 3-7h4', Console: 'M4 5h16v14H4zM7 9l3 3-3 3M12 15h5',
};
export const TAB_ICONS = Object.keys(PATHS);
export const TabIcon = ({ name }: { name: string }) => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ marginRight: 8, flex: 'none' }}><path d={PATHS[name] ?? PATHS.Console} /></svg>;
/** Nothing here yet: a ringed planet with a lone ship, and one line saying what would fill the space. */
export function Empty({ text }: { text: string }) {
	return (<Box textAlign="center" py={4} data-testid="empty-state">
		<svg width="120" height="70" viewBox="0 0 120 70" fill="none" stroke="#b49aff" strokeWidth="1.5" aria-hidden="true" style={{ margin: '0 auto' }}><circle cx="60" cy="38" r="18" /><ellipse cx="60" cy="38" rx="38" ry="9" transform="rotate(-14 60 38)" /><path d="M92 14l14-4-6 10-2-4z" stroke="#ffb454" /><path d="M20 12h1M34 60h1M104 52h1M12 40h1" stroke="#ffd98a" strokeWidth="3" strokeLinecap="round" /></svg>
		<Text fontSize="sm" color="content.muted" mt={2}>{text}</Text>
	</Box>);
}
