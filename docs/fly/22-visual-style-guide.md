# 2185 · Visual style guide: "Emberglass"

**Feeling:** a warm room at night with the window open to the universe. Lamplight amber and soft rose glow on deep twilight indigo; aurora teal is the colour of wonder; thin precise lines, small mono numerals and gentle motion are the technology. Inviting first, impressive second. Never cold, never sterile, never neon-arcade.

Mood words: **warm, curious, luminous, calm, crafted, awe.** Anti-words: cold, clinical, grimdark, cluttered, flashy.
Code: `src/lib/fly/ui/style.ts` (tokens, contrast maths, CSS variables) and `HoloStyles.tsx` (panels, buttons). The tokens are tested for WCAG contrast.

## 1. Colour
| Token | Hex | Role |
|---|---|---|
| void | `#0b0818` | Deep space, page background |
| night | `#120e26` | Panels |
| surface | `#1b1536` | Cards |
| raised | `#251d45` | Hover and raised cards |
| line | `#4a3a78` | Borders, dividers |
| text | `#fff3e0` | Primary text (warm white) |
| textDim | `#d9c9b4` | Secondary text |
| textMute | `#a898a0` | Hints, captions |
| **ember** | `#ffb454` | **Primary** accent, main buttons, key numbers |
| gold | `#ffd98a` | Highlights, headings, selection |
| rose | `#ff7a90` | Secondary accent, warmth, people |
| **aurora** | `#5ee6c8` | **Wonder**: discoveries, science, Codex, new things |
| sky | `#8fb8ff` | Information, links, navigation |
| violet | `#b49aff` | Special, rare, story |
| ok / warn / danger | `#8fe388` / `#ffcf5a` / `#ff6b6b` | Status (never the only signal; always with icon or text) |
| focus | `#ffe9b0` | Focus ring, always visible |

**Proportions (60-30-10):** 60 % twilight surfaces, 30 % warm text and thin lines, 10 % accents (ember first; aurora and rose sparingly so they stay special).
**Gradients:** `sky` (void to indigo), `dusk` (indigo to plum to ember horizon, for Home and Arrival), `glass` (panel sheen), `button` (ember pour), `aurora` (teal to sky to violet, only for wonder moments: first discovery, achievement, Codex entry).
**Scenes:** Home and Hub are lit golden-hour: warm key light, rose bounce, indigo shadows, a thin aurora band in the sky. Space views keep true darkness but with a faint indigo (not black) ambient and warm sunlight. UI never uses pure black or pure white.
**Alternate themes (player choice):** Emberglass (default), **Aurora** (teal-led, cooler, for players who prefer it), **Paper-dusk** (reduced glow, flat, calm), **High contrast** (AA+ with 7:1 text), plus colour-blind safe variants that swap status hues and add shapes.

## 2. Typography
Display: **Sora** (friendly geometric, slightly wide) for titles and big numbers. Body: **Inter**. Numerals and readouts: **JetBrains Mono** with tabular figures. Sizes (px at 1280 wide, times text scale): caption 12, small 13, body 15, lead 18, h3 22, h2 28, h1 40, display 64. Titles use sentence case; small labels use letter-spaced caps (0.08em) in textMute or gold. Line length 45-70 characters; line height 1.45 body, 1.15 display.

## 3. Shape and material
- **Glass panels:** translucent twilight with a warm gradient sheen, 1 px amber border at 40 % opacity, soft outer glow, faint scanlines at 4 % (technology without noise).
- **Corners:** 10 px radius on panels, with small gold corner brackets on hero panels only; buttons 10 px, chips pill.
- **Lines:** hairline (1 px) rules and ticks; thick strokes only for gauges. Icons are 1.5 px line icons with rounded caps, 24 px grid, filled only when selected.
- **Depth:** three elevations (card, panel, dialog), each adds shadow and a warmer glow, never a grey drop shadow.
- **Density:** generous: 8 px grid, 16-24 px padding, panels never touch each other.

## 4. Motion
Everything eases with `cubic-bezier(.2,.8,.2,1)`. Timing: fast 120 ms (hover, press), base 220 ms (panels, tabs), slow 420 ms (screen change), breathe 6-8 s (glow). Panels **breathe** (glow rises and falls slowly), a faint **sweep** crosses hero panels every 9 s, numbers **count** to their value, lists **stagger** in by 30 ms, discoveries **bloom** (aurora gradient expands). Screen transitions: fade plus 8 px rise. Reduced motion: all of this stops, state changes become instant fades.

## 5. Components
| Component | Style |
|---|---|
| Primary button | Ember pour gradient, void text (7:1), 44 px high, lifts 1 px and glows on hover |
| Secondary | Transparent amber tint, 1 px amber border, text colour |
| Destructive | Danger border and text, fills on confirm only |
| Tabs | Text with a gold underline that slides; selected text gold; icons optional |
| Cards | Surface colour, 1 px line, raise on hover, a thin ember bar on the selected card |
| Inputs | Night fill, line border, gold on focus with the focus ring, helper text in textMute |
| Toggle and slider | Ember when on, line when off; thumb glows; value in mono at the right |
| Progress | Thin bar with ember fill and a soft leading glow; aurora when it completes |
| Toasts | Bottom centre glass pill, icon in status colour, 4 s |
| Tooltips | Raised card, 12 px caption, appears after 400 ms |
| Dialogs | Dialog elevation, dim scene behind with indigo blur, primary on the right |
| Chips and badges | Pill, tinted fill of the role colour at 18 %, same colour text |
| Lists and tables | No heavy gridlines; hairline row dividers; hover raises row; numbers mono and right-aligned |
| Empty states | Small aurora-line illustration, one sentence, one button |

## 6. HUD mapping
The default HUD theme is **Emberglass** (`ember`): ember for readouts, gold for headings, rose for crew and people, aurora for discoveries and scans, status colours for warnings. The cyan, amber, green, magenta, ice and contrast themes remain as options. Flight scenes keep the HUD sparse so the view stays the star.

## 7. Imagery, sound and voice
**Imagery:** golden-hour planets, long shadows, thin atmospheres glowing rose and amber at the limb, aurora curtains, tiny lit windows on stations: wonder through scale and warmth. Ship paint defaults are warm whites with ember accents.
**Sound:** soft glassy clicks, warm low drones, a gentle rising chime for discoveries, a quiet two-note "hum" when a panel opens; music: slow analog pads, plucked strings, no harsh synth leads.
**Voice and copy:** friendly, concrete and a little wry; never shouty; error messages are kind and say what to do next.

## 8. Do and don't
Do: use ember for the one thing to do next; use aurora to celebrate; leave space; show numbers in mono. Don't: use more than two accent colours on a screen; put coloured text on a same-hue fill; use pure black, pure white or cold grey; animate more than one thing at a time near text; rely on colour alone.

## 9. Status
Done: tokens and contrast tests (11 tests, all palette pairs pass AA), CSS variables injected at the app root, `HoloStyles` panels and buttons restyled to Emberglass, new default HUD theme `ember`.
Next: apply tokens to Chakra theme (buttons, tabs, inputs, modals), self-host Sora and JetBrains Mono, restyle Welcome, Terminal and Yard screens, warm the 3D hub lighting and sky gradient, icon set, sound pack, alternate themes in Settings, golden screenshots of every screen in the new style.
