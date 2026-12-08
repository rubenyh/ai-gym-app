/*
 * Rive files per character. `null` = no file delivered yet, so the static art is shown.
 * When the designer delivers, replace `null` with the bundled file, e.g.
 *   coach: require('@/assets/rive/coach.riv'),
 *   pet: require('@/assets/rive/pet.riv'),
 * Contract (artboards, View Models, properties): docs/architecture/CHARACTERS.md.
 */
export const RIVE_FILES: { coach: number | null; pet: number | null } = { coach: null, pet: null };

/* Static art (provisional SVGs from the design handoff), also the reduced-motion and Rive-failure fallback. */

/** `COACH_ART[who][mood]`: who 0 Marco, 1 Vale, 2 Don Toño; mood 0 idle … 4 celebrating. */
export const COACH_ART: number[][] = [
  [require('@/assets/characters/coaches/coach-marco-0-reposo.svg'), require('@/assets/characters/coaches/coach-marco-1-pensando.svg'), require('@/assets/characters/coaches/coach-marco-2-serio.svg'), require('@/assets/characters/coaches/coach-marco-3-orgulloso.svg'), require('@/assets/characters/coaches/coach-marco-4-celebrando.svg')],
  [require('@/assets/characters/coaches/coach-vale-0-reposo.svg'), require('@/assets/characters/coaches/coach-vale-1-pensando.svg'), require('@/assets/characters/coaches/coach-vale-2-serio.svg'), require('@/assets/characters/coaches/coach-vale-3-orgulloso.svg'), require('@/assets/characters/coaches/coach-vale-4-celebrando.svg')],
  [require('@/assets/characters/coaches/coach-don-tono-0-reposo.svg'), require('@/assets/characters/coaches/coach-don-tono-1-pensando.svg'), require('@/assets/characters/coaches/coach-don-tono-2-serio.svg'), require('@/assets/characters/coaches/coach-don-tono-3-orgulloso.svg'), require('@/assets/characters/coaches/coach-don-tono-4-celebrando.svg')],
];

/** `PET_ART[who][stage - 1][mood]`: who 0 Roco, 1 Toby, 2 Brote; stage 1–4; mood 0 idle, 1 happy, 2 celebrating. */
export const PET_ART: number[][][] = [
  [
    [require('@/assets/characters/pets/mascota-roco-etapa1-0-reposo.svg'), require('@/assets/characters/pets/mascota-roco-etapa1-1-feliz.svg'), require('@/assets/characters/pets/mascota-roco-etapa1-2-celebrando.svg')],
    [require('@/assets/characters/pets/mascota-roco-etapa2-0-reposo.svg'), require('@/assets/characters/pets/mascota-roco-etapa2-1-feliz.svg'), require('@/assets/characters/pets/mascota-roco-etapa2-2-celebrando.svg')],
    [require('@/assets/characters/pets/mascota-roco-etapa3-0-reposo.svg'), require('@/assets/characters/pets/mascota-roco-etapa3-1-feliz.svg'), require('@/assets/characters/pets/mascota-roco-etapa3-2-celebrando.svg')],
    [require('@/assets/characters/pets/mascota-roco-etapa4-0-reposo.svg'), require('@/assets/characters/pets/mascota-roco-etapa4-1-feliz.svg'), require('@/assets/characters/pets/mascota-roco-etapa4-2-celebrando.svg')],
  ],
  [
    [require('@/assets/characters/pets/mascota-toby-etapa1-0-reposo.svg'), require('@/assets/characters/pets/mascota-toby-etapa1-1-feliz.svg'), require('@/assets/characters/pets/mascota-toby-etapa1-2-celebrando.svg')],
    [require('@/assets/characters/pets/mascota-toby-etapa2-0-reposo.svg'), require('@/assets/characters/pets/mascota-toby-etapa2-1-feliz.svg'), require('@/assets/characters/pets/mascota-toby-etapa2-2-celebrando.svg')],
    [require('@/assets/characters/pets/mascota-toby-etapa3-0-reposo.svg'), require('@/assets/characters/pets/mascota-toby-etapa3-1-feliz.svg'), require('@/assets/characters/pets/mascota-toby-etapa3-2-celebrando.svg')],
    [require('@/assets/characters/pets/mascota-toby-etapa4-0-reposo.svg'), require('@/assets/characters/pets/mascota-toby-etapa4-1-feliz.svg'), require('@/assets/characters/pets/mascota-toby-etapa4-2-celebrando.svg')],
  ],
  [
    [require('@/assets/characters/pets/mascota-brote-etapa1-0-reposo.svg'), require('@/assets/characters/pets/mascota-brote-etapa1-1-feliz.svg'), require('@/assets/characters/pets/mascota-brote-etapa1-2-celebrando.svg')],
    [require('@/assets/characters/pets/mascota-brote-etapa2-0-reposo.svg'), require('@/assets/characters/pets/mascota-brote-etapa2-1-feliz.svg'), require('@/assets/characters/pets/mascota-brote-etapa2-2-celebrando.svg')],
    [require('@/assets/characters/pets/mascota-brote-etapa3-0-reposo.svg'), require('@/assets/characters/pets/mascota-brote-etapa3-1-feliz.svg'), require('@/assets/characters/pets/mascota-brote-etapa3-2-celebrando.svg')],
    [require('@/assets/characters/pets/mascota-brote-etapa4-0-reposo.svg'), require('@/assets/characters/pets/mascota-brote-etapa4-1-feliz.svg'), require('@/assets/characters/pets/mascota-brote-etapa4-2-celebrando.svg')],
  ],
];
