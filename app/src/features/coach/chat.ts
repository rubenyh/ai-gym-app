import type { Locale } from '@/i18n';

/**
 * Free-form coach chat. The coach API (services/coach-api) only drafts programs today; it has no chat endpoint.
 * Until it does, `exampleCoachChat` answers locally with fixed example replies (labelled as examples in the UI)
 * and routes program requests to the real draft flow. A real implementation calls a server endpoint that holds the
 * Gemini key; the app never talks to Gemini directly and never holds the key.
 */
export type ChatTurn = { from: 'me' | 'coach'; text: string };

export type ChatReply =
  /** Ask the coach API for a program draft with the user's words; nothing changes until "Aprobar y activar". */
  | { kind: 'draft'; mode: 'create' | 'adjust' }
  /** A plain answer. `example` marks a canned reply that did not come from a model. */
  | { kind: 'answer'; text: string; example: boolean };

export interface CoachChat {
  reply(input: { text: string; history: readonly ChatTurn[]; hasActiveProgram: boolean; locale: Locale }): Promise<ChatReply>;
}

const PROGRAM = /\b(program|programa|plan)\b|ármame|armame|arma(me)? un|build me|make me|días a la semana|days a week/i;
const ADJUST = /ajust|adjust|cambi|change|modific|update|actualiz/i;
const PAIN = /duele|dolor|molest|lesi|hurt|pain|injur|sore/i;
const PROGRESS = /sub[eo]|aument|progres|increase|heavier|más peso|more weight|add weight/i;
const QUICK = /rápid|rapid|quick|express|exprés|\b\d{2}\s?min/i;

const REPLIES = {
  es: {
    pain: 'Si algo duele, para ese ejercicio y cámbialo por uno que no moleste. Si el dolor sigue unos días, revísalo con un médico o fisioterapeuta. Puedes anotar tus limitaciones en tu perfil de entrenamiento para que los programas las tomen en cuenta.',
    progress: 'Una regla sencilla: cuando completes todas las series con las reps de arriba del rango y buena técnica, sube el peso lo mínimo posible (por ejemplo 2.5 kg) y vuelve a la parte baja del rango.',
    quick: 'Para un día corto, elige 3 o 4 ejercicios grandes, haz 3 series de cada uno y descansa 60–90 s. Puedes crearla en Entrenar › Crear rutina y empezarla desde ahí.',
    other: 'Todavía no puedo responder preguntas libres: esta es una respuesta de ejemplo. Lo que sí hago de verdad es armar o ajustar tu programa: pídemelo, por ejemplo "Ármame un programa de 4 días".',
  },
  en: {
    pain: 'If something hurts, stop that exercise and swap it for one that does not. If the pain lasts a few days, get it checked by a doctor or physiotherapist. You can add your limitations to your training profile so programs take them into account.',
    progress: 'A simple rule: once you complete every set at the top of the rep range with good form, add the smallest weight step you can (for example 2.5 kg) and go back to the bottom of the range.',
    quick: 'For a short day, pick 3 or 4 big exercises, do 3 sets of each and rest 60–90 s. You can build it in Train › Create routine and start it from there.',
    other: 'I cannot answer free-form questions yet: this is an example reply. What I really do is build or adjust your program: ask me, for example "Build me a 4-day program".',
  },
} as const;

/** Canned answers by topic; program requests go to the real draft flow. */
export function exampleReply(text: string, hasActiveProgram: boolean, locale: Locale): ChatReply {
  if (PROGRAM.test(text) || (hasActiveProgram && ADJUST.test(text))) {
    return { kind: 'draft', mode: hasActiveProgram && ADJUST.test(text) ? 'adjust' : 'create' };
  }
  const r = REPLIES[locale];
  const text_ = PAIN.test(text) ? r.pain : PROGRESS.test(text) ? r.progress : QUICK.test(text) ? r.quick : r.other;
  return { kind: 'answer', text: text_, example: true };
}

/** Short pause so an answer does not appear before the question has settled on screen. */
const EXAMPLE_DELAY_MS = 600;

export const exampleCoachChat: CoachChat = {
  reply: ({ text, hasActiveProgram, locale }) =>
    new Promise((resolve) => setTimeout(() => resolve(exampleReply(text, hasActiveProgram, locale)), EXAMPLE_DELAY_MS)),
};
