/*
 * Rive files per character. `null` = no file delivered yet, so the static art is shown.
 * When the designer delivers, replace `null` with the bundled file, e.g.
 *   coach: require('@/assets/rive/coach.riv'),
 *   pet: require('@/assets/rive/pet.riv'),
 * Contract (artboards, View Models, properties): docs/architecture/CHARACTERS.md.
 */
export const RIVE_FILES: { coach: number | null; pet: number | null } = { coach: null, pet: null };
