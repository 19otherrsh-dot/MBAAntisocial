/**
 * Turns a college's one colour into the shades the interface needs, in light
 * and dark. Colleges pick colours for letterheads, not for readable buttons,
 * so each shade is moved lighter or darker until text on it is legible
 * (WCAG AA, 4.5 to 1). Pure.
 */
type Rgb = [number, number, number];

export const HEX_COLOUR = /^#[0-9a-f]{6}$/i;
const AA = 4.5;

const toRgb = (hex: string): Rgb => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16)) as Rgb;
const toHex = (rgb: Rgb): string => `#${rgb.map((part) => Math.round(part).toString(16).padStart(2, '0')).join('')}`;
const mix = (a: Rgb, b: Rgb, amount: number): Rgb => a.map((part, index) => part + (b[index] - part) * amount) as Rgb;

function luminance(rgb: Rgb): number {
  const [r, g, b] = rgb.map((part) => {
    const channel = part / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(toRgb(a)), luminance(toRgb(b))].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

const WHITE: Rgb = [255, 255, 255];
const INK: Rgb = [16, 15, 20];

/** Moves a colour towards white or black, a little at a time, until it reads against every background given. */
function readable(colour: Rgb, towards: Rgb, against: string[]): Rgb {
  for (let step = 0; step <= 50; step += 1) {
    const candidate = mix(colour, towards, step / 50);
    if (against.every((background) => contrast(toHex(candidate), background) >= AA)) return candidate;
  }
  return towards;
}

const LIGHT = { surface: '#ffffff', bg: '#f2f0ea' };
const DARK = { surface: '#211f28', bg: '#100f14' };

export interface Shades {
  accent: string;
  accentHover: string;
  accentSoft: string;
  accentText: string;
  onAccent: string;
}

export function shadesOf(hex: string): { light: Shades; dark: Shades } {
  const base = toRgb(hex);

  const lightAccent = readable(base, INK, [LIGHT.surface]);
  const lightSoft = toHex(mix(WHITE, lightAccent, 0.1));
  const darkAccent = readable(base, WHITE, [DARK.surface]);
  const darkSoft = toHex(mix(toRgb(DARK.surface), darkAccent, 0.14));

  return {
    light: {
      accent: toHex(lightAccent),
      accentHover: toHex(mix(lightAccent, INK, 0.16)),
      accentSoft: lightSoft,
      accentText: toHex(readable(lightAccent, INK, [LIGHT.surface, LIGHT.bg, lightSoft])),
      onAccent: '#ffffff',
    },
    dark: {
      accent: toHex(darkAccent),
      accentHover: toHex(mix(darkAccent, WHITE, 0.18)),
      accentSoft: darkSoft,
      accentText: toHex(readable(darkAccent, WHITE, [DARK.surface, DARK.bg, darkSoft])),
      onAccent: toHex(INK),
    },
  };
}

const declarations = (shades: Shades) =>
  `--accent:${shades.accent};--accent-hover:${shades.accentHover};--accent-soft:${shades.accentSoft};` +
  `--accent-text:${shades.accentText};--on-accent:${shades.onAccent};--line-accent:${shades.accent};`;

/** CSS that recolours the interface, or an empty string. Only ever built from a checked hex colour. */
export function brandCss(colour: string): string {
  if (!HEX_COLOUR.test(colour)) return '';
  const { light, dark } = shadesOf(colour);
  // Doubled selectors, so this wins over the default theme wherever it lands in the page.
  return (
    `:root:root{${declarations(light)}}` +
    `@media (prefers-color-scheme:dark){:root:root:not([data-theme='light']){${declarations(dark)}}}` +
    `:root:root[data-theme='dark']{${declarations(dark)}}`
  );
}
