import { DEFAULT_SETTINGS, type Settings } from './types';
import { SPECIES, speciesById } from '../species';
import { isLang } from './i18n';
/** Make stored settings consistent: a palette that belongs to another species (e.g. the default "matcha" on the ladybug, which has no "matcha")
 *  or an unknown value would leave the popup's select empty. Anything not valid falls back to a value the lists really contain. */
export function normalizeSettings(raw: Partial<Settings> | undefined | null): Settings {
  const s = { ...DEFAULT_SETTINGS, ...(raw || {}) };
  const species = SPECIES.some(x => x.id === s.species) ? s.species : DEFAULT_SETTINGS.species;
  const pals = speciesById(species).palettes;
  return {
    ...s, species,
    palette: pals.some(p => p.id === s.palette) ? s.palette : pals[0].id,
    size: s.size === 's' || s.size === 'm' || s.size === 'l' ? s.size : DEFAULT_SETTINGS.size,
    lang: isLang(s.lang) ? s.lang : 'auto',
  };
}
