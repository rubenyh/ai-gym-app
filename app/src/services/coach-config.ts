/**
 * Whether this build has a coach service (D-39). Kept apart from coach-client so the tab config and screens can ask
 * without loading the Supabase client.
 */
export function coachApiUrl(): string | null {
  const url = process.env.EXPO_PUBLIC_COACH_API_URL?.trim();
  return url ? url.replace(/\/+$/, '') : null;
}

/** The coach is offered (tab, suggestions, training-profile link) only when its service is configured. */
export function isCoachAvailable(): boolean {
  return coachApiUrl() !== null;
}
