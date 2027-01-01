import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ApiError, api } from '@/api/client';
import type { Leaderboard as Board, LeaderboardPeriod, LeaderboardRow } from '@/api/types';
import { ErrorRetry } from '@/components/ErrorRetry';
import { ScreenHeader } from '@/components/ScreenHeader';
import { strings } from '@/strings/he';
import { colors, fonts, radius } from '@/theme';
import { AvatarBadge } from '@/components/AvatarBadge';
import { requestSignInNudge } from '@/web/nudges';

const MEDALS: Record<number, string> = { 1: '🥇', 2: '🥈', 3: '🥉' };

export default function Leaderboard() {
  const insets = useSafeAreaInsets();
  const [period, setPeriod] = useState<LeaderboardPeriod>('week');
  const [boards, setBoards] = useState<Partial<Record<LeaderboardPeriod, Board>>>({});
  const [error, setError] = useState<string | null>(null);

  const load = useCallback((p: LeaderboardPeriod) => {
    api.leaderboard(p)
      .then(b => setBoards(prev => ({ ...prev, [p]: b })))
      .catch(e => setError(e instanceof ApiError ? e.userMessage : strings.errorGeneric));
  }, []);
  useEffect(() => { load(period); }, [load, period]);

  const board = boards[period];
  // A place on the board is worth keeping: on web, a good moment to suggest signing in.
  const rank = board?.me.rank;
  useEffect(() => { if (rank) requestSignInNudge('rank'); }, [rank]);
  if (error && !board) return <ErrorRetry message={error} onRetry={() => { setError(null); load(period); }} />;

  return (
    <View style={[styles.screen, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 12 }]}>
      <ScreenHeader title={`🏆 ${strings.leaderboard}`} />
      <View style={styles.tabs}>
        {(['week', 'all'] as const).map(p => (
          <Pressable key={p} accessibilityRole="tab" accessibilityState={{ selected: p === period }}
            onPress={() => setPeriod(p)} style={[styles.tab, p === period && styles.tabOn]}>
            <Text style={[styles.tabText, p === period && styles.tabTextOn]}>{p === 'week' ? strings.thisWeek : strings.allTime}</Text>
          </Pressable>
        ))}
      </View>
      {!board ? <ActivityIndicator color={colors.goldBorder} style={styles.loading} /> : (
        <>
          <Text style={styles.me}>{strings.myRank(board.me.rank, board.me.points)}</Text>
          <FlatList
            data={board.top}
            keyExtractor={(r, i) => `${r.rank}-${i}`}
            renderItem={({ item }) => <Row row={item} />}
            ListEmptyComponent={<Text style={styles.empty}>{strings.leaderboardEmpty}</Text>}
            contentContainerStyle={styles.list}
          />
          {period === 'week' ? <Text style={styles.note}>{strings.weeklyResets}</Text> : null}
        </>
      )}
    </View>
  );
}

function Row({ row }: { row: LeaderboardRow }) {
  return (
    <View style={[styles.row, row.isMe && styles.rowMe]}>
      <Text style={styles.rank}>{MEDALS[row.rank] ?? row.rank}</Text>
      <AvatarBadge avatar={row.avatar} size={38} />
      <Text style={styles.name} numberOfLines={1}>{row.nickname}</Text>
      <Text style={styles.points}>{row.points}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, paddingHorizontal: 16, gap: 12 },
  tabs: { flexDirection: 'row', gap: 8 },
  tab: {
    flex: 1, paddingVertical: 10, borderRadius: radius.md, borderWidth: 1, borderColor: 'rgba(251,191,36,0.3)',
    alignItems: 'center', backgroundColor: 'rgba(30,58,138,0.45)',
  },
  tabOn: { backgroundColor: colors.goldLight, borderColor: colors.goldLight },
  tabText: { fontFamily: fonts.bold, fontSize: 16, color: colors.goldLight },
  tabTextOn: { color: colors.navy },
  loading: { marginTop: 40 },
  me: { fontFamily: fonts.bold, fontSize: 15, color: colors.goldLight, textAlign: 'center' },
  list: { gap: 6, paddingBottom: 8 },
  row: {
    flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, paddingHorizontal: 12,
    borderRadius: radius.md, backgroundColor: 'rgba(30,58,138,0.45)', borderWidth: 1, borderColor: 'rgba(251,191,36,0.2)',
  },
  rowMe: { borderColor: colors.goldLight, borderWidth: 2, backgroundColor: 'rgba(245,158,11,0.22)' },
  rank: { width: 34, fontFamily: fonts.black, fontSize: 18, color: colors.goldBorder, textAlign: 'center' },
  name: { flex: 1, fontFamily: fonts.bold, fontSize: 16, color: colors.white },
  points: { fontFamily: fonts.black, fontSize: 16, color: colors.goldLight },
  empty: { fontFamily: fonts.bold, color: colors.textMuted, textAlign: 'center', marginTop: 30 },
  note: { fontFamily: fonts.regular, fontSize: 12, color: colors.textMuted, textAlign: 'center' },
});
