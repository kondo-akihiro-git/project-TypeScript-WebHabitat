export interface Rect { x: number; y: number; w: number; h: number }
export type Kind = 'heading' | 'card' | 'image' | 'button' | 'text' | 'section' | 'title';
export interface Platform extends Rect { id: number; kind: Kind; solid: boolean }

export interface Settings {
  enabled: boolean;          // global on/off
  all: boolean;              // show on all sites (needs <all_urls> permission)
  sites: string[];           // origin match patterns the user enabled, e.g. https://example.com/*
  disabledHosts: string[];   // hostnames the user hid the creature on
  character: 'caterpillar';
  seenIntro: boolean;
}
export const DEFAULT_SETTINGS: Settings = {
  enabled: true, all: false, sites: [], disabledHosts: [], character: 'caterpillar', seenIntro: false,
};

export interface Caps { paid: boolean; hide: boolean; extraAnims: boolean; profiles: boolean; multi: boolean }
export const FREE_CAPS: Caps = { paid: false, hide: false, extraAnims: false, profiles: false, multi: false };
export const PAID_CAPS: Caps = { paid: true, hide: true, extraAnims: true, profiles: true, multi: true };
