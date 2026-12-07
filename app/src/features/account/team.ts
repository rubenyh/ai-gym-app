import { useLocalQuery } from '@/db/repositories-context';

/** Chosen coach and pet ("Tu equipo"), including an unsynced change; Marco and Roco until the account loads. */
export function useTeam(): { coach: number; pet: number } {
  const settings = useLocalQuery((r) => r.accountSettings.get(), []);
  return { coach: settings?.coachWho ?? 0, pet: settings?.petWho ?? 0 };
}
