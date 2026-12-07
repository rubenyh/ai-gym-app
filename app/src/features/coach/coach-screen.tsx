import { useNetInfo } from '@react-native-community/netinfo';
import { useMutation, useQuery } from '@tanstack/react-query';
import { randomUUID } from 'expo-crypto';
import { router } from 'expo-router';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, TextInput, View, type ScrollViewInstance } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CoachCharacter, coachName } from '@/components/characters/characters';
import { FormMessage } from '@/components/form';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Icon, OverflowMenu, PressableButton } from '@/components/ui';
import type { CoachDraftResponse } from '@/domain/contracts';
import { useLocalQuery } from '@/db/repositories-context';
import { borderWidth, minTouchTarget } from '@/design/tokens';
import { useAccount } from '@/features/account/account-provider';
import { useTeam } from '@/features/account/team';
import { useIsDesktop } from '@/hooks/use-desktop';
import { useTheme } from '@/hooks/use-theme';
import { useLocale, useT, type MessageKey } from '@/i18n';
import { CoachApiError, coachApiUrl, coachClient } from '@/services/coach-client';

import { draftMinutes } from './approval';
import { exampleCoachChat, type ChatTurn, type CoachChat } from './chat';
import { DraftPanel } from './draft-review-screen';
import { fetchTrainingProfile, missingProfileFields } from './profile';
import { coachErrorText, CoachQueryProvider, coachQueryClient, draftKey, profileKey } from './ui';

const PROFILE_FIELDS = new Set(['goal', 'experience', 'equipment', 'limitations', 'availableWeekdays', 'sessionMinutes']);
/** Polling stops after the server budget (90 s) plus margin; the user can re-ask with the same request ID. */
const POLL_LIMIT_MS = 120_000;
const QUICK = ['coach.quick.program', 'coach.quick.progress', 'coach.quick.pain', 'coach.quick.short'] as const satisfies readonly MessageKey[];

type Msg = ChatTurn & { id: string; draftId?: string; example?: boolean; profileButton?: boolean };
type DraftRequest = { text: string; mode: 'create' | 'adjust' };

/** COACH-01 entry (design "CoachTab"): an optional chat. Routines and logging never depend on it. */
export function CoachScreen({ chat = exampleCoachChat }: { chat?: CoachChat }) {
  return (
    <CoachQueryProvider>
      <CoachHome chat={chat} />
    </CoachQueryProvider>
  );
}

function CoachHome({ chat }: { chat: CoachChat }) {
  const t = useT();
  const locale = useLocale();
  const theme = useTheme();
  const { coach } = useTeam();
  const name = coachName(coach);
  const { state } = useAccount();
  const userId = state.kind === 'ready' ? state.userId : null;
  const displayName = state.kind === 'ready' ? (state.account.profile?.displayName ?? '') : '';
  const offline = useNetInfo().isConnected === false;
  const active = useLocalQuery((r) => r.programs.active(), []);
  const profile = useQuery({ queryKey: profileKey, queryFn: () => fetchTrainingProfile(userId!), enabled: !!userId });
  const missing = profile.data !== undefined ? missingProfileFields(profile.data) : [];

  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState('');
  const [thinking, setThinking] = useState(false);
  const [error, setError] = useState<CoachApiError | null>(null);
  const [retryFailed, setRetryFailed] = useState(false);
  const [clarification, setClarification] = useState<{ question: string; base: DraftRequest } | null>(null);
  const [response, setResponse] = useState<CoachDraftResponse | null>(null);
  const [pollExpired, setPollExpired] = useState(false);
  // Reused across retries after a network error so the server deduplicates (same request ID = same draft).
  const requestId = useRef<string | null>(null);
  const lastRequest = useRef<DraftRequest | null>(null);
  const polledDone = useRef(new Set<string>());
  const scroll = useRef<ScrollViewInstance>(null);
  // Desktop: the latest proposal stays open in the right panel until closed; "Revisar y aprobar" reopens any of them.
  const desktop = useIsDesktop();
  const [picked, setPicked] = useState<string | null>(null);
  const [closed, setClosed] = useState<string | null>(null);
  const latestDraft = [...messages].reverse().find((m) => m.draftId)?.draftId ?? null;
  const shown = picked ?? latestDraft;
  const panelDraft = desktop && shown && shown !== closed ? shown : null;
  const review = (draftId: string) => {
    if (!desktop) return router.push(`/coach-draft/${draftId}`);
    setPicked(draftId);
    setClosed(null);
  };

  const push = (m: Omit<Msg, 'id'>) => setMessages((list) => [...list, { ...m, id: randomUUID() }]);

  /** Shows a finished draft response as a coach message (ready: with the proposal card). */
  const showResult = (r: CoachDraftResponse) => {
    if (r.status === 'ready') push({ from: 'coach', text: r.draft?.explanation || t('coach.draftReady'), draftId: r.draftId });
    else if (r.status === 'needs_input' && r.clarification && lastRequest.current) {
      push({ from: 'coach', text: r.clarification.question, profileButton: PROFILE_FIELDS.has(r.clarification.field) });
      setClarification({ question: r.clarification.question, base: lastRequest.current });
    } else if (r.status === 'failed' && r.error) {
      push({ from: 'coach', text: coachErrorText(r.error, t) });
      setRetryFailed(r.error.retryable);
    }
  };

  const submit = useMutation({
    mutationFn: (req: DraftRequest) => {
      requestId.current ??= randomUUID();
      return coachClient.createDraft({
        requestId: requestId.current,
        mode: req.mode,
        programId: active?.id ?? null,
        baseRevision: active?.serverRevision ?? null,
        preferencesText: req.text.slice(0, 1000),
      });
    },
    onMutate: (req) => {
      lastRequest.current = req;
      setPollExpired(false);
      setError(null);
      setRetryFailed(false);
      setResponse(null);
    },
    onSuccess: (r) => {
      // Definitive answer: a new attempt is a new request. A 'pending' duplicate is not definitive: keep the ID
      // so "Check again" re-asks for the same request (the server expires stale pending work after 5 minutes).
      if (r.status !== 'pending') requestId.current = null;
      coachQueryClient.setQueryData(draftKey(r.draftId), r);
      setResponse(r);
      if (r.status !== 'pending') showResult(r);
    },
    onError: (e) => {
      const err = e instanceof CoachApiError ? e : new CoachApiError('error', t('coach.genericError'), true);
      // Network errors and 5xx (incl. 504 timeout) may have reached the server: keep the ID so a retry dedupes.
      // 4xx (e.g. 429 limits, which create no draft) are definitive: a retry is a new request.
      if (err.status !== null && err.status < 500) requestId.current = null;
      setError(err);
    },
  });

  // A concurrent duplicate returns 'pending': poll until the server finishes, but never forever.
  const pendingDraftId = response?.status === 'pending' ? response.draftId : null;
  useEffect(() => {
    if (!pendingDraftId) return;
    const timer = setTimeout(() => setPollExpired(true), POLL_LIMIT_MS);
    return () => clearTimeout(timer);
  }, [pendingDraftId]);
  const polled = useQuery({
    queryKey: draftKey(response?.draftId ?? 'none'),
    queryFn: async () => {
      const d = await coachClient.getDraft(response!.draftId);
      if (d.status !== 'pending' && !polledDone.current.has(d.draftId)) {
        polledDone.current.add(d.draftId);
        showResult(d);
      }
      return d;
    },
    enabled: response?.status === 'pending',
    refetchInterval: (q) => ((q.state.data?.status === 'pending' || !q.state.data) && !pollExpired ? 2000 : false),
  });
  const current = polled.data ?? response;
  const stalled = current?.status === 'pending' && pollExpired;
  const generating = submit.isPending || (current?.status === 'pending' && !stalled);
  const busy = thinking || generating;

  const request = (req: DraftRequest) => {
    // Offline mutations pause (spinner forever); the offline notice explains instead.
    if (!offline) submit.mutate(req);
  };

  async function send(raw: string) {
    const text = raw.trim();
    if (!text || busy || offline) return;
    push({ from: 'me', text });
    setInput('');
    setError(null);
    setRetryFailed(false);
    if (clarification) {
      setClarification(null);
      requestId.current = null;
      return request({ text: `${clarification.base.text}\n${clarification.question} ${text}`, mode: clarification.base.mode });
    }
    setThinking(true);
    const reply = await chat.reply({ text, history: messages, hasActiveProgram: !!active, locale });
    setThinking(false);
    if (reply.kind === 'draft') {
      requestId.current = null; // a new request
      request({ text, mode: active ? reply.mode : 'create' });
    } else push({ from: 'coach', text: reply.text, example: reply.example });
  }

  const retry = () => {
    if (lastRequest.current) request(lastRequest.current);
  };

  const newChat = () => {
    setMessages([]);
    setPicked(null);
    setClosed(null);
    setClarification(null);
    setError(null);
    setRetryFailed(false);
    setResponse(null);
    requestId.current = null;
    lastRequest.current = null;
  };

  if (!coachApiUrl()) {
    return (
      <ThemedView style={[styles.flex, styles.unavailable]}>
        <SafeAreaView edges={['top']}>
          <FormMessage text={t('coach.unavailable')} />
        </SafeAreaView>
      </ThemedView>
    );
  }

  const empty = messages.length === 0 && !busy;
  const cannotSend = busy || offline || !input.trim();
  return (
    <ThemedView style={styles.flex}>
      <SafeAreaView style={[styles.flex, desktop && styles.row]} edges={['top', 'left', 'right']}>
        <View style={styles.flex}>
        <View style={[styles.header, { backgroundColor: theme.backgroundElement, borderBottomColor: theme.border }]}>
          <View style={[styles.avatar, { backgroundColor: theme.brandSoft }]} aria-hidden>
            <CoachCharacter who={coach} mood={busy ? 'thinking' : 'idle'} size={46} />
          </View>
          <View style={styles.flex}>
            <ThemedText accessibilityRole="header" style={styles.name}>
              {name}
            </ThemedText>
            <ThemedText themeColor="textSecondary" style={styles.sub}>
              {t('coach.subtitle')}
            </ThemedText>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel={t('coach.changeA11y')} onPress={() => router.push('/team')} style={styles.link}>
            <ThemedText style={[styles.linkText, { color: theme.brand }]}>{t('coach.change')}</ThemedText>
          </Pressable>
          <OverflowMenu
            accessibilityLabel={t('coach.options')}
            items={[
              { label: t('coach.newChat'), onPress: newChat, disabled: messages.length === 0 || busy },
              { label: t('coach.profile'), onPress: () => router.push('/coach-draft/profile') },
            ]}
          />
        </View>
        <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView
            ref={scroll}
            contentContainerStyle={styles.content}
            keyboardShouldPersistTaps="handled"
            onContentSizeChange={() => {
              if (!empty) scroll.current?.scrollToEnd({ animated: true });
            }}>
            {offline ? <FormMessage tone="info" text={t('coach.offline')} /> : null}
            {empty ? (
              <View style={styles.empty}>
                <CoachCharacter who={coach} mood="idle" size={150} />
                <ThemedText style={styles.greeting}>
                  {displayName ? t('coach.greeting', { name: displayName }) : t('coach.greetingNoName')}
                </ThemedText>
                <View style={styles.quick}>
                  {QUICK.map((k) => (
                    <Pressable
                      key={k}
                      accessibilityRole="button"
                      accessibilityState={{ disabled: offline }}
                      disabled={offline}
                      onPress={() => void send(t(k))}
                      style={({ pressed }) => [
                        styles.quickButton,
                        { backgroundColor: theme.backgroundElement, borderColor: theme.border },
                        pressed && { backgroundColor: theme.backgroundSelected },
                        offline && styles.disabled,
                      ]}>
                      <Icon name="coach" size={18} color={theme.brand} />
                      <ThemedText style={styles.quickText}>{t(k)}</ThemedText>
                    </Pressable>
                  ))}
                </View>
                {missing.length ? (
                  <View style={[styles.note, { backgroundColor: theme.warmSoft, borderColor: theme.warmBorder }]}>
                    <ThemedText style={styles.noteText}>{t('coach.profileMissing', { coach: name })}</ThemedText>
                    <PressableButton variant="secondary" label={t('coach.profile')} onPress={() => router.push('/coach-draft/profile')} />
                  </View>
                ) : null}
                <ThemedText themeColor="textSecondary" style={styles.small}>
                  {t('coach.approvalNote', { coach: name })}
                </ThemedText>
                <ThemedText themeColor="textSecondary" style={styles.small}>
                  {t('coach.exampleNote')}
                </ThemedText>
              </View>
            ) : (
              <View accessibilityLabel={t('coach.log', { coach: name })} style={styles.log}>
                {messages.map((m) => (
                  <Bubble key={m.id} mine={m.from === 'me'}>
                    <ThemedText style={[styles.bubbleText, m.from === 'me' && { color: theme.onBrand }]}>{m.text}</ThemedText>
                    {m.example ? (
                      <ThemedText themeColor="textSecondary" style={[styles.small, styles.left]}>
                        {t('coach.exampleTag')}
                      </ThemedText>
                    ) : null}
                    {m.profileButton ? (
                      <PressableButton variant="secondary" label={t('coach.updateProfile')} onPress={() => router.push('/coach-draft/profile')} />
                    ) : null}
                    {m.draftId ? <ProposalCard draftId={m.draftId} onReview={review} /> : null}
                  </Bubble>
                ))}
                {busy ? <Typing coach={name} long={generating} /> : null}
                {stalled ? (
                  <Bubble mine={false}>
                    <ThemedText style={styles.bubbleText}>{t('coach.stalled')}</ThemedText>
                    <PressableButton variant="secondary" label={t('coach.checkAgain')} onPress={retry} />
                  </Bubble>
                ) : null}
                {error ? (
                  <Bubble mine={false}>
                    <ThemedText style={[styles.bubbleText, { color: theme.danger }]} accessibilityRole="alert">
                      {coachErrorText(error, t)}
                    </ThemedText>
                    {error.retryable ? <PressableButton variant="secondary" label={t('coach.retry')} onPress={retry} /> : null}
                  </Bubble>
                ) : null}
                {retryFailed && !busy && !error ? <PressableButton variant="secondary" label={t('coach.retry')} onPress={retry} /> : null}
              </View>
            )}
          </ScrollView>
          <View style={[styles.composer, { backgroundColor: theme.background, borderTopColor: theme.border }]}>
            <TextInput
              accessibilityLabel={t('coach.composer', { coach: name })}
              placeholder={clarification ? t('coach.answerPlaceholder') : t('coach.composer', { coach: name })}
              placeholderTextColor={theme.textSecondary}
              value={input}
              onChangeText={setInput}
              onSubmitEditing={() => void send(input)}
              maxLength={1000}
              editable={!offline}
              style={[styles.input, { color: theme.text, backgroundColor: theme.backgroundElement, borderColor: theme.borderStrong }]}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('coach.send')}
              accessibilityState={{ disabled: cannotSend }}
              disabled={cannotSend}
              onPress={() => void send(input)}
              style={[styles.send, { backgroundColor: theme.brand }, cannotSend && styles.disabled]}>
              <Icon name="send" size={20} color={theme.onBrand} />
            </Pressable>
          </View>
        </KeyboardAvoidingView>
        </View>
        {desktop ? (
          <View style={[styles.aside, { backgroundColor: theme.backgroundElement, borderLeftColor: theme.border }]}>
            {panelDraft ? (
              <DraftPanel draftId={panelDraft} onClose={() => {
                  setClosed(panelDraft);
                  setPicked(null);
                }} />
            ) : (
              <View style={styles.asideEmpty}>
                <ThemedText accessibilityRole="header" style={styles.asideTitle}>
                  {t('coach.panelTitle', { coach: name })}
                </ThemedText>
                <ThemedText themeColor="textSecondary" style={styles.small}>
                  {t('coach.panelEmpty')}
                </ThemedText>
                <ThemedText themeColor="textSecondary" style={styles.small}>
                  {t('coach.approvalNote', { coach: name })}
                </ThemedText>
              </View>
            )}
          </View>
        ) : null}
      </SafeAreaView>
    </ThemedView>
  );
}

/** HANDOFF §3 ChatBubble: yours on brand (18 18 4 18), the coach's on backgroundElement with a border (4 18 18 18). */
function Bubble({ mine, children }: { mine: boolean; children: ReactNode }) {
  const theme = useTheme();
  return (
    <View style={[styles.bubbleRow, { justifyContent: mine ? 'flex-end' : 'flex-start' }]}>
      <View
        style={[
          styles.bubble,
          mine
            ? { backgroundColor: theme.brand, borderColor: theme.brand, borderBottomRightRadius: 4 }
            : { backgroundColor: theme.backgroundElement, borderColor: theme.border, borderTopLeftRadius: 4 },
        ]}>
        {children}
      </View>
    </View>
  );
}

/** HANDOFF §3 TypingIndicator; a draft can take up to 90 s, so that case says so. */
function Typing({ coach, long }: { coach: string; long: boolean }) {
  const t = useT();
  const theme = useTheme();
  return (
    <View accessibilityRole="progressbar" accessibilityLabel={t('coach.typing', { coach })} accessibilityLiveRegion="polite" style={styles.typingWrap}>
      <View style={[styles.typing, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]}>
        {[1, 0.6, 0.3].map((o) => (
          <View key={o} style={[styles.dot, { backgroundColor: theme.textSecondary, opacity: o }]} />
        ))}
      </View>
      {long ? (
        <ThemedText themeColor="textSecondary" style={[styles.small, styles.left]}>
          {t('coach.generating')}
        </ThemedText>
      ) : null}
    </View>
  );
}

/** HANDOFF §3 PlanProposalCard (compact): draft badge, title, days · minutes, "Revisar y aprobar". */
function ProposalCard({ draftId, onReview }: { draftId: string; onReview: (draftId: string) => void }) {
  const t = useT();
  const theme = useTheme();
  const { data } = useQuery({ queryKey: draftKey(draftId), queryFn: () => coachClient.getDraft(draftId), enabled: false });
  if (!data?.draft) return null;
  const status = data.status;
  const badge = status === 'approved' ? t('coach.badgeActive') : status === 'cancelled' ? t('coach.badgeDiscarded') : t('coach.badgeDraft');
  return (
    <View style={[styles.card, { backgroundColor: theme.brandSoft }]}>
      <View style={[styles.badge, { backgroundColor: status === 'approved' ? theme.brand : theme.warmSoft }]}>
        <ThemedText style={[styles.badgeText, { color: status === 'approved' ? theme.onBrand : theme.text }]}>{badge}</ThemedText>
      </View>
      <ThemedText style={styles.cardTitle}>{data.draft.title}</ThemedText>
      <ThemedText themeColor="textSecondary" style={styles.cardMeta}>
        {t('coach.cardMeta', { days: data.draft.days.length, minutes: draftMinutes(data.draft) })}
      </ThemedText>
      {status === 'ready' ? <PressableButton label={t('coach.review')} onPress={() => onReview(draftId)} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row' },
  aside: { width: 360, borderLeftWidth: borderWidth },
  asideEmpty: { gap: 10, padding: 18 },
  asideTitle: { fontFamily: 'Nunito_900Black', fontSize: 18, lineHeight: 24 },
  flex: { flex: 1, minWidth: 0 },
  unavailable: { padding: 20 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 10, borderBottomWidth: borderWidth },
  avatar: { width: 46, height: 46, borderRadius: 23, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  name: { fontFamily: 'Nunito_900Black', fontSize: 17, lineHeight: 22 },
  sub: { fontFamily: 'Nunito_700Bold', fontSize: 12, lineHeight: 16 },
  link: { minHeight: minTouchTarget, justifyContent: 'center', paddingHorizontal: 4 },
  linkText: { fontFamily: 'Nunito_800ExtraBold', fontSize: 14, lineHeight: 20 },
  content: { padding: 16, paddingBottom: 24, gap: 10, width: '100%', maxWidth: 720, alignSelf: 'center' },
  empty: { alignItems: 'center', gap: 12 },
  greeting: { fontFamily: 'Nunito_900Black', fontSize: 18, lineHeight: 25, textAlign: 'center' },
  quick: { alignSelf: 'stretch', gap: 8 },
  quickButton: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 16, borderWidth },
  quickText: { flex: 1, fontFamily: 'Nunito_800ExtraBold', fontSize: 15, lineHeight: 20 },
  note: { alignSelf: 'stretch', gap: 8, padding: 12, borderRadius: 16, borderWidth },
  noteText: { fontFamily: 'Nunito_700Bold', fontSize: 14, lineHeight: 20 },
  small: { fontFamily: 'Nunito_700Bold', fontSize: 12, lineHeight: 16, textAlign: 'center' },
  left: { textAlign: 'left' },
  log: { gap: 10 },
  bubbleRow: { flexDirection: 'row' },
  bubble: { maxWidth: '86%', gap: 8, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 18, borderWidth },
  bubbleText: { fontFamily: 'Nunito_600SemiBold', fontSize: 15, lineHeight: 21 },
  typingWrap: { alignItems: 'flex-start', gap: 4 },
  typing: { flexDirection: 'row', gap: 6, paddingHorizontal: 16, paddingVertical: 14, borderRadius: 18, borderTopLeftRadius: 4, borderWidth },
  dot: { width: 8, height: 8, borderRadius: 4 },
  card: { gap: 6, padding: 12, borderRadius: 14 },
  badge: { alignSelf: 'flex-start', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 },
  badgeText: { fontFamily: 'Nunito_900Black', fontSize: 11, lineHeight: 15, textTransform: 'uppercase' },
  cardTitle: { fontFamily: 'Nunito_900Black', fontSize: 16, lineHeight: 22 },
  cardMeta: { fontFamily: 'Nunito_700Bold', fontSize: 13, lineHeight: 18 },
  composer: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, paddingVertical: 10, borderTopWidth: borderWidth },
  input: { flex: 1, minWidth: 0, height: 46, paddingHorizontal: 16, borderRadius: 23, borderWidth, fontFamily: 'Nunito_600SemiBold', fontSize: 15 },
  send: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  disabled: { opacity: 0.45 },
});
