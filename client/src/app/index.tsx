import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ApiError, api } from '@/api/client';
import type { PathResponse, User } from '@/api/types';
import { DiamondCounter, PointsBadge } from '@/components/DiamondCounter';
import { ErrorRetry } from '@/components/ErrorRetry';
import { GoldButton } from '@/components/GoldButton';
import { startQuizAndGo } from '@/quiz/startQuiz';
import { economy, type DailyState } from '@/api/economy';
import { DailyBonusModal } from '@/components/DailyBonusModal';
import { strings } from '@/strings/he';
import { setWorld } from '@/worldTheme';
import { refreshReminders } from '@/notifications';
import { showReward } from '@/components/RewardBurst';
import { AvatarBadge } from '@/components/AvatarBadge';
import { colors, fonts, radius } from '@/theme';

const messageOf = (e: unknown) => (e instanceof ApiError ? e.userMessage : strings.errorGeneric);

type Tile = { icon: string; label: string; go: () => void };
const TILES: Tile[] = [
  { icon: '🗓️', label: strings.dailyTile, go: () => router.push('/daily') },
  { icon: '⚔️', label: strings.duel, go: () => router.push('/duel') },
  { icon: '🎯', label: strings.freePlay, go: () => router.push('/free-play') },
  { icon: '🔄', label: strings.reverse, go: () => router.push({ pathname: '/free-play', params: { reverse: '1' } }) },
  { icon: '⭐', label: strings.specialTile, go: () => router.push({ pathname: '/free-play', params: { special: '1' } }) },
  { icon: '🎡', label: strings.wheel, go: () => router.push('/wheel') },
];

export default function Home() {
  const insets = useSafeAreaInsets();
  const [path, setPath] = useState<PathResponse | null>(null);
  const [me, setMe] = useState<User | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [p, u] = await Promise.all([api.getPath(), api.getMe()]);
      setPath(p);
      setMe(u);
    } catch (e) {
      setError(messageOf(e));
    }
  }, []);

  const [daily, setDaily] = useState<DailyState | null>(null);
  const [unclaimed, setUnclaimed] = useState(0);
  const [claiming, setClaiming] = useState(false);

  useFocusEffect(useCallback(() => {
    load();
    economy.getDaily().then(setDaily).catch(() => {});
    api.achievements().then(r => setUnclaimed(r.unclaimed)).catch(() => {});
    refreshReminders();
  }, [load]));

  const claimDaily = async () => {
    setClaiming(true);
    try {
      const r = await economy.claimDaily();
      setMe(r.user);
      showReward('diamonds', r.amount);
    } catch {
      // already claimed or offline — just close
    } finally {
      setDaily(null);
      setClaiming(false);
    }
  };

  // The background follows the world the player is in now.
  useEffect(() => {
    const at = path?.levels.find(l => l.id === path.currentLevelId);
    if (at) setWorld(at.world);
  }, [path]);

  if (error && !path) return <ErrorRetry message={error} onRetry={load} />;
  if (!path || !me) {
    return <View style={styles.center}><ActivityIndicator color={colors.goldBorder} size="large" /></View>;
  }

  const current = path.levels.find(l => l.id === path.currentLevelId) ?? path.levels[0];
  const n = (current.world - 1) * 20 + current.idx;
  const topicName = current.topic ? current.topic.name : strings.mix;
  const starsGot = path.levels.reduce((sum, l) => sum + l.stars, 0);

  const continuePath = async () => {
    if (starting) return;
    setStarting(true);
    setNotice(null);
    try {
      await startQuizAndGo({ mode: 'path', levelId: current.id });
    } catch (e) {
      setNotice(messageOf(e));
    } finally {
      setStarting(false);
    }
  };

  return (
    <View style={[styles.screen, { paddingTop: insets.top + 8 }]}>
      <View style={styles.topBar}>
        <View style={styles.topLeft}>
          <Pressable accessibilityLabel={strings.store} onPress={() => router.push('/store')} hitSlop={8}>
            <DiamondCounter value={me.diamonds} coins={me.coins ?? 0} />
          </Pressable>
          <Pressable accessibilityLabel={strings.leaderboard} onPress={() => router.push('/leaderboard')} hitSlop={8}>
            <PointsBadge value={me.xp} />
          </Pressable>
        </View>
        <View style={styles.topRight}>
          <Pressable accessibilityLabel={strings.settingsTitle} onPress={() => router.push('/settings')} hitSlop={10}>
            <Text style={styles.icon}>⚙️</Text>
          </Pressable>
          <Pressable accessibilityLabel={strings.achievementsTitle} onPress={() => router.push('/achievements')} hitSlop={10}>
            <Text style={styles.icon}>🏅</Text>
            {unclaimed > 0 ? <Text style={styles.dot}>{unclaimed}</Text> : null}
          </Pressable>
          <Pressable accessibilityLabel={strings.profile} onPress={() => router.push('/profile')} hitSlop={12}>
            <AvatarBadge avatar={me.avatar} size={42} />
          </Pressable>
        </View>
      </View>

      <ScrollView contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + 16 }]}>
        <Text style={styles.logo}>{`👑 ${strings.appName}`}</Text>

        <View style={styles.pathCard}>
          <Text style={styles.pathTitle}>{strings.myPath}</Text>
          <Text style={styles.pathLine}>{`${strings.world} ${current.world} · ${strings.level} ${n} · ${topicName}`}</Text>
          <Text style={styles.pathStars}>{strings.starsProgress(starsGot, path.levels.length * 3)}</Text>
          {notice ? <Text style={styles.notice}>{notice}</Text> : null}
          <View style={styles.pathButtons}>
            <View style={styles.pathButton}><GoldButton variant="outline" compact title={strings.mapButton} onPress={() => router.push('/path')} /></View>
            <View style={styles.pathButton}><GoldButton compact title={`▶ ${strings.continue}`} onPress={continuePath} disabled={starting} /></View>
          </View>
        </View>

        <View style={styles.grid}>
          {TILES.map(t => (
            <Pressable key={t.label} accessibilityRole="button" accessibilityLabel={t.label} onPress={t.go}
              style={({ pressed }) => [styles.tile, pressed && styles.tilePressed]}>
              <Text style={styles.tileIcon}>{t.icon}</Text>
              <Text style={styles.tileLabel} numberOfLines={1} adjustsFontSizeToFit>{t.label}</Text>
            </Pressable>
          ))}
        </View>
      </ScrollView>
      <DailyBonusModal state={daily} busy={claiming} onClaim={claimDaily} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingBottom: 8 },
  topLeft: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 },
  topRight: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  icon: { fontSize: 28 },
  dot: {
    position: 'absolute', top: -4, right: -8, minWidth: 18, height: 18, borderRadius: 9, overflow: 'hidden',
    backgroundColor: colors.error, color: colors.white, fontFamily: fonts.black, fontSize: 11, textAlign: 'center', lineHeight: 18,
  },
  body: { paddingHorizontal: 16, gap: 14 },
  logo: { fontFamily: fonts.black, fontSize: 30, color: colors.goldLight, textAlign: 'center', marginVertical: 4 },
  pathCard: {
    gap: 8, padding: 16, borderRadius: radius.lg, borderWidth: 2, borderColor: colors.goldBorder,
    backgroundColor: 'rgba(30,58,138,0.6)',
  },
  pathTitle: { fontFamily: fonts.black, fontSize: 22, color: colors.goldLight },
  pathLine: { fontFamily: fonts.bold, fontSize: 17, color: colors.white },
  pathStars: { fontFamily: fonts.bold, fontSize: 15, color: colors.goldLight },
  pathButtons: { flexDirection: 'row', gap: 8 },
  pathButton: { flex: 1 },
  notice: { fontFamily: fonts.bold, color: colors.error, textAlign: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 10 },
  tile: {
    width: '48.5%', aspectRatio: 1.5, borderRadius: radius.md, borderWidth: 1, borderColor: 'rgba(251,191,36,0.4)',
    backgroundColor: 'rgba(30,58,138,0.45)', alignItems: 'center', justifyContent: 'center', gap: 6, padding: 8,
  },
  tilePressed: { backgroundColor: 'rgba(245,158,11,0.25)', borderColor: colors.goldLight },
  tileIcon: { fontSize: 34 },
  tileLabel: { fontFamily: fonts.bold, fontSize: 17, color: colors.goldLight, textAlign: 'center' },
});
