import { CATERPILLAR } from './caterpillar';
import { SNAIL } from './snail';
import type { SpeciesDef } from './types';
/** Registry: add a new animal by writing a SpeciesDef and listing it here. */
export const SPECIES: SpeciesDef[] = [CATERPILLAR, SNAIL];
export const speciesById = (id: string) => SPECIES.find(s => s.id === id) ?? CATERPILLAR;
