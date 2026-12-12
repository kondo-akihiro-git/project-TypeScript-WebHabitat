export interface Rect { x: number; y: number; w: number; h: number }
export type Kind = 'box' | 'text' | 'media' | 'button' | 'frame';   // frame = the browser window's own edges (walked on from the inside)
/** A surface the creature can grip: something visible (border, background, image, or a block of text). Document coords. */
export interface Platform extends Rect {
  id: number; kind: Kind;
  solid: boolean;    // opaque: the creature can hide behind it
  backOK: boolean;   // text only: nothing opaque between it and the page canvas, so "behind text" can be drawn exactly
  el: Element | null;
}
export interface Pt { x: number; y: number; nx: number; ny: number }

export type Size = 's' | 'm' | 'l';
export type TextLayer = 'front' | 'behind';
export interface Settings {
  enabled: boolean;   // the one on/off switch: on = every site (needs the <all_urls> host permission, asked when the switch is turned on)
  species: string;
  palette: string;
  size: Size;
  textLayer: TextLayer;
  seenIntro: boolean;
  lang: 'auto' | 'ja' | 'en' | 'ko' | 'zh_CN' | 'es';   // popup language; auto = follow the browser
}
export const DEFAULT_SETTINGS: Settings = {
  enabled: true, species: 'caterpillar', palette: 'matcha', size: 'm', textLayer: 'front', seenIntro: false, lang: 'auto',
};
export const SIZE_SCALE: Record<Size, number> = { s: 0.75, m: 1, l: 1.35 };

export interface Caps { paid: boolean; hide: boolean; extraAnims: boolean; profiles: boolean; multi: boolean; customize: boolean }
export const FREE_CAPS: Caps = { paid: false, hide: false, extraAnims: false, profiles: false, multi: false, customize: false };
export const PAID_CAPS: Caps = { paid: true, hide: true, extraAnims: true, profiles: true, multi: true, customize: true };

/** Settings the creature actually uses after applying the free/paid gate. */
export function effective(s: Settings, c: Caps): Settings {
  // the creature is always in front of the text (no setting): fewer options, nothing to get wrong
  return c.customize ? { ...s, textLayer: 'front' } : { ...s, palette: 'matcha', size: 'm', textLayer: 'front' };
}
