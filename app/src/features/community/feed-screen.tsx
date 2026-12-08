import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Icon, SegmentedControl } from '@/components/ui';
import { Toast } from '@/components/ui/toast';
import { useLocalQuery, useRepositories } from '@/db/repositories-context';
import { borderWidth, minTouchTarget } from '@/design/tokens';
import { useAccount } from '@/features/account/account-provider';
import { useTeam } from '@/features/account/team';
import { petStageForLevel } from '@/features/gamification/rules';
import { localDateIn } from '@/features/progress/calc/dates';
import { readHistoryPages } from '@/features/workouts/history-screen';
import { publishHref } from '@/features/workouts/summary-screen';
import { useIsDesktop } from '@/hooks/use-desktop';
import { useTheme } from '@/hooks/use-theme';
import { useLocale, useT } from '@/i18n';

import { feedKey, getFeed, getMyPostsBySession, myPostsKey, PAGE_SIZE, setLiked, type PageCursor, type Post } from './api';
import { initialsOf, postDay, SessionPostCard, type PostCardModel } from './session-post-card';
import { previewSnapshot, routineFromSnapshot } from './snapshot';
import { Message, QueryState, useMe } from './ui';

const TOAST_MS = 2000;

type Tab = 'mine' | 'following';
type Item = PostCardModel & { key: string };

/**
 * Historial (HANDOFF "Feed"): "Mis sesiones" lists your finished workouts from this device, private ("Solo tú") until
 * you publish one; "Siguiendo" is the following feed (SOCIAL-01) without your own posts.
 */
export function FeedScreen() {
  const t = useT();
  const locale = useLocale();
  const theme = useTheme();
  const desktop = useIsDesktop();
  const repos = useRepositories();
  const qc = useQueryClient();
  const { userId, unit, displayName } = useMe();
  const { state } = useAccount();
  const timezone = state.kind === 'ready' ? state.account.settings.timezone : 'UTC';
  const today = localDateIn(new Date(), timezone);
  const team = useTeam();
  const level = useLocalQuery((r) => r.rewardCache.get(), [])?.level ?? 1;
  const [tab, setTab] = useState<Tab>('mine');
  const [pages, setPages] = useState(1);
  const [likeOverride, setLikeOverride] = useState<Record<string, boolean>>({});
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), TOAST_MS);
    return () => clearTimeout(timer);
  }, [toast]);

  const history = useLocalQuery((r) => readHistoryPages(r, pages), [pages]);
  const myPosts = useQuery({ queryKey: myPostsKey, queryFn: () => getMyPostsBySession(userId), enabled: !!userId });
  const feed = useInfiniteQuery({
    queryKey: feedKey,
    queryFn: ({ pageParam }) => getFeed(pageParam),
    initialPageParam: null as PageCursor,
    getNextPageParam: (last: Post[]) => (last.length < PAGE_SIZE ? undefined : { at: last[last.length - 1].publishedAt, id: last[last.length - 1].id }),
    enabled: tab === 'following',
  });
  const like = useMutation({
    mutationFn: ({ postId, liked }: { postId: string; liked: boolean }) => setLiked(postId, liked, userId),
    onError: (_e, { postId }) => setLikeOverride(({ [postId]: _drop, ...rest }) => rest),
    onSettled: () => qc.invalidateQueries({ queryKey: feedKey }),
  });

  const minutes = (m: number) => t('feed.minutes', { minutes: m });
  const name = displayName || t('feed.you');
  const pet = { who: team.pet, stage: petStageForLevel(level) };

  const mine: Item[] = history.sessions.map((s) => {
    const snapshot = previewSnapshot(s);
    // undefined = status unknown (offline or still loading): no badge, and no "Publicar…" that could duplicate a post.
    const post = myPosts.data ? (myPosts.data.get(s.id) ?? null) : undefined;
    const openSession = () => router.push({ pathname: '/training/history/[id]', params: { id: s.id } });
    return {
      key: s.id,
      initials: initialsOf(name),
      author: name,
      when: `${postDay(snapshot.completedOn, today, locale)} · ${minutes(snapshot.durationMinutes)}`,
      badge: post === undefined ? null : post ? { label: t('feed.published'), tone: 'public' } : { label: t('feed.onlyYou'), tone: 'private' },
      snapshot,
      pet,
      own: true,
      caption: post?.caption ?? null,
      likes: null,
      comments: null,
      cta:
        post === null
          ? { label: t('feed.publish'), onPress: () => router.push(publishHref(s.id)) }
          : { label: t('feed.detail'), onPress: post ? () => router.push(`/social/post/${post.id}`) : openSession },
      onOpen: openSession,
    };
  });

  const following: Item[] = (feed.data?.pages.flat() ?? [])
    .filter((p) => p.authorId !== userId)
    .map((p) => {
      const liked = likeOverride[p.id] ?? p.likedByMe;
      const openPost = () => router.push(`/social/post/${p.id}`);
      return {
        key: p.id,
        initials: initialsOf(p.displayName),
        author: p.displayName,
        when: `${postDay(localDateIn(new Date(p.publishedAt), timezone), today, locale)} · ${minutes(p.snapshot.durationMinutes)}`,
        badge: { label: t('feed.following'), tone: 'public' },
        snapshot: p.snapshot,
        pet: null,
        own: false,
        caption: p.caption,
        likes: {
          count: p.likeCount + (liked === p.likedByMe ? 0 : liked ? 1 : -1),
          liked,
          onToggle: () => {
            setLikeOverride((o) => ({ ...o, [p.id]: !liked }));
            like.mutate({ postId: p.id, liked: !liked });
          },
        },
        comments: { count: p.commentCount, onPress: openPost },
        cta: {
          label: t('feed.copy'),
          onPress: () => {
            // Copy creates an independent routine (origin 'copy'); nothing is logged, so no XP (SOCIAL-03).
            repos.routines.save(routineFromSnapshot(p.snapshot, (doc) => repos.catalog.saveCustom(doc)));
            setToast(t('feed.copied'));
          },
        },
        onOpen: openPost,
      };
    });

  const isMine = tab === 'mine';
  const roundButton = [styles.round, { borderColor: theme.border, backgroundColor: theme.backgroundElement }];

  return (
    <ThemedView style={styles.flex}>
      <SafeAreaView style={[styles.flex, desktop && styles.desktopRow]} edges={['top', 'left', 'right']}>
        <View style={desktop ? styles.column : styles.flex}>
        <FlatList
          data={isMine ? mine : following}
          keyExtractor={(item) => item.key}
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl
              refreshing={isMine ? myPosts.isRefetching : feed.isRefetching}
              onRefresh={() => void (isMine ? myPosts.refetch() : feed.refetch())}
            />
          }
          onEndReached={() => {
            if (isMine) {
              if (history.hasMore) setPages((n) => n + 1);
            } else if (feed.hasNextPage && !feed.isFetchingNextPage) void feed.fetchNextPage();
          }}
          ListHeaderComponent={
            <View style={styles.header}>
              <View style={styles.titleRow}>
                <ThemedText accessibilityRole="header" style={styles.title}>
                  {t('feed.title')}
                </ThemedText>
                <View style={styles.buttons}>
                  <Pressable accessibilityRole="button" accessibilityLabel={t('feed.connections')} onPress={() => router.push('/social/connections')} style={roundButton}>
                    <Icon name="community" size={20} color={theme.text} />
                  </Pressable>
                  <Pressable accessibilityRole="button" accessibilityLabel={t('feed.search')} onPress={() => router.push('/social/search')} style={roundButton}>
                    <Icon name="search" size={20} color={theme.text} />
                  </Pressable>
                </View>
              </View>
              <SegmentedControl
                accessibilityLabel={t('feed.which')}
                options={[
                  { value: 'mine', label: t('feed.mine') },
                  { value: 'following', label: t('feed.followingTab') },
                ]}
                value={tab}
                onChange={setTab}
              />
              {isMine ? null : <QueryState loading={feed.isPending} error={feed.error} onRetry={() => feed.refetch()} />}
            </View>
          }
          ListEmptyComponent={
            isMine ? <Message text={t('feed.emptyMine')} /> : feed.isPending || feed.error ? undefined : <Message text={t('feed.emptyFollowing')} />
          }
          renderItem={({ item }) => <SessionPostCard model={item} unit={unit} />}
        />
        </View>
        {desktop ? (
          <View style={styles.aside}>
            <View style={[styles.asideCard, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]}>
              <View style={styles.asideTitleRow}>
                <Icon name="lock" size={18} color={theme.brand} />
                <ThemedText style={styles.asideTitle}>{t('feed.privateTitle')}</ThemedText>
              </View>
              <ThemedText themeColor="textSecondary" style={styles.asideText}>
                {t('feed.privateText')}
              </ThemedText>
            </View>
            <View style={[styles.asideCard, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]}>
              <ThemedText style={styles.asideTitle}>{t('feed.findTitle')}</ThemedText>
              <ThemedText themeColor="textSecondary" style={styles.asideText}>
                {t('feed.findText')}
              </ThemedText>
              <Pressable
                accessibilityRole="button"
                onPress={() => router.push('/social/search')}
                style={[styles.asideButton, { borderColor: theme.brand }]}>
                <Icon name="search" size={18} color={theme.brand} />
                <ThemedText style={[styles.asideButtonText, { color: theme.brand }]}>{t('feed.search')}</ThemedText>
              </Pressable>
            </View>
          </View>
        ) : null}
        {toast ? <Toast text={toast} bottom={128} /> : null}
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  list: { padding: 16, gap: 12, paddingBottom: 128, width: '100%', maxWidth: 620, alignSelf: 'center' }, // room for the floating ActiveSessionBar
  header: { gap: 12 },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 4 },
  title: { fontFamily: 'Nunito_900Black', fontSize: 28, lineHeight: 34 },
  buttons: { flexDirection: 'row', gap: 8 },
  desktopRow: { flexDirection: 'row', justifyContent: 'center', gap: 32, paddingHorizontal: 40 },
  column: { flex: 1, maxWidth: 620 },
  aside: { width: 300, gap: 16, paddingTop: 78 },
  asideCard: { gap: 10, padding: 18, borderRadius: 22, borderWidth },
  asideTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  asideTitle: { fontFamily: 'Nunito_900Black', fontSize: 16, lineHeight: 22 },
  asideText: { fontFamily: 'Nunito_600SemiBold', fontSize: 14, lineHeight: 20 },
  asideButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: minTouchTarget, borderRadius: 12, borderWidth },
  asideButtonText: { fontFamily: 'Nunito_900Black', fontSize: 14, lineHeight: 20 },
  round: { width: minTouchTarget, height: minTouchTarget, borderRadius: 22, borderWidth, alignItems: 'center', justifyContent: 'center' },
});
