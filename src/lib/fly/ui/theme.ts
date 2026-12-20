// Emberglass as Chakra tokens: the /fly screens get amber-on-twilight buttons, tabs, inputs, modals, tooltips and toasts without restyling each one.
import { mergeThemeOverride, type ThemeOverride } from '@chakra-ui/react';
import { PALETTE } from './style';

const glass = 'rgba(15,12,38,0.88)', edge = 'rgba(255,180,84,0.34)';
export const flyOverride: ThemeOverride = {
	colors: { ember: { 50: '#fff5e4', 100: '#ffe6bd', 200: '#ffd98a', 300: '#ffc76a', 400: PALETTE.ember, 500: '#e89a36', 600: '#bd7a22', 700: '#8f5a16', 800: '#613c0d', 900: '#382205' } },
	components: {
		Button: { variants: {
			solid: { bg: 'ember.400', color: '#201304', _hover: { bg: 'ember.300', _disabled: { bg: 'ember.700' } }, _active: { bg: 'ember.500' } },
			outline: { borderColor: edge, color: 'ember.100', _hover: { bg: 'rgba(255,180,84,0.14)' } },
			ghost: { color: 'ember.100', _hover: { bg: 'rgba(255,180,84,0.12)' } },
		} },
		Tabs: { variants: { enclosed: { tab: { color: '#cbbfe6', borderRadius: 'md', _selected: { color: '#201304', bg: 'ember.400', borderColor: edge } }, tablist: { borderColor: edge } } } },
		Input: { variants: { outline: { field: { bg: glass, borderColor: edge, _focusVisible: { borderColor: PALETTE.ember, boxShadow: `0 0 0 1px ${PALETTE.ember}` } } } } },
		Select: { variants: { outline: { field: { bg: glass, borderColor: edge } } } },
		Modal: { baseStyle: { dialog: { bg: glass, border: '1px solid', borderColor: edge }, overlay: { bg: 'rgba(8,6,22,0.7)' } } },
		Drawer: { baseStyle: { dialog: { bg: glass } } },
		Tooltip: { baseStyle: { bg: '#241d4a', color: '#ffe6bd', border: '1px solid', borderColor: edge } },
		Alert: { variants: { subtle: { container: { border: '1px solid', borderColor: edge } } } },
	},
};
/** The site theme with Emberglass laid over it. */
export const flyTheme = (base: object) => mergeThemeOverride(base as never, flyOverride as never) as Record<string, unknown>;
