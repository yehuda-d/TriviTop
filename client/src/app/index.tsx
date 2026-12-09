import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ApiError, api } from '@/api/client';
import type { PathLevel, PathResponse, User } from '@/api/types';
import { DiamondCounter } from '@/components/DiamondCounter';
import { ErrorRetry } from '@/components/ErrorRetry';
import { GoldButton } from '@/components/GoldButton';
import { PathMap } from '@/components/PathMap';
import { startQuizAndGo } from '@/quiz/startQuiz';
import { economy, type DailyState } from '@/api/economy';
import { DailyBonusModal } from '@/components/DailyBonusModal';
import { strings } from '@/strings/he';
import { setWorld } from '@/worldTheme';
import { refreshReminders } from '@/notifications';
import { playSfx } from '@/sound/sound';
import { AvatarBadge } from '@/components/AvatarBadge';
import { colors, fonts } from '@/theme';

const messageOf = (e: unknown) => (e instanceof ApiError ? e.userMessage : strings.errorGeneric);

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
      playSfx('coin');
    } catch {
      // already claimed or offline — just close
    } finally {
      setDaily(null);
      setClaiming(false);
    }
  };

  const play = async (level: PathLevel) => {
    if (starting) return;
    setStarting(true);
    setNotice(null);
    try {
      await startQuizAndGo({ mode: 'path', levelId: level.id });
    } catch (e) {
      setNotice(messageOf(e));
    } finally {
      setStarting(false);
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

  return (
    <View style={[styles.screen, { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 12 }]}>
      <View style={styles.topBar}>
        <Pressable accessibilityLabel={strings.store} onPress={() => router.push('/store')} hitSlop={8}>
          <DiamondCounter value={me.diamonds} coins={me.coins ?? 0} />
        </Pressable>
        <Text style={styles.logo}>{strings.appName}</Text>
        <View style={styles.topRight}>
          <Pressable accessibilityLabel={strings.achievementsTitle} onPress={() => router.push('/achievements')} hitSlop={10}>
            <Text style={styles.avatar}>🏅</Text>
            {unclaimed > 0 ? <Text style={styles.dot}>{unclaimed}</Text> : null}
          </Pressable>
          <Pressable accessibilityLabel={strings.leaderboard} onPress={() => router.push('/leaderboard')} hitSlop={10}>
            <Text style={styles.avatar}>🏆</Text>
          </Pressable>
          <Pressable accessibilityLabel={strings.profile} onPress={() => router.push('/profile')} hitSlop={12}>
            <AvatarBadge avatar={me.avatar} size={42} />
          </Pressable>
        </View>
      </View>

      <View style={styles.map}>
        <PathMap levels={path.levels} currentLevelId={path.currentLevelId} onPressLevel={play} />
      </View>

      <View style={styles.actions}>
        {notice ? <Text style={styles.notice}>{notice}</Text> : null}
        <GoldButton
          title={`▶ ${strings.continue} · ${strings.level} ${n} · ${topicName}`}
          onPress={() => play(current)}
          disabled={starting}
        />
        <View style={styles.grid}>
          <View style={styles.cell}><GoldButton variant="outline" compact title={`🎯 ${strings.freePlay}`} onPress={() => router.push('/free-play')} /></View>
          <View style={styles.cell}><GoldButton variant="outline" compact title={`⚔️ ${strings.duel}`} onPress={() => router.push('/duel')} /></View>
          <View style={styles.cell}><GoldButton variant="outline" compact title={`🎡 ${strings.wheel}`} onPress={() => router.push('/wheel')} /></View>
          <View style={styles.cell}><GoldButton variant="outline" compact title={`🔄 ${strings.reverse}`} onPress={() => router.push({ pathname: '/free-play', params: { reverse: '1' } })} /></View>
        </View>
        <GoldButton variant="outline" title={strings.dailyChallenge} onPress={() => router.push('/daily')} />
      </View>
      <DailyBonusModal state={daily} busy={claiming} onClaim={claimDaily} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingBottom: 8 },
  logo: { fontFamily: fonts.black, fontSize: 24, color: colors.goldLight },
  avatar: { fontSize: 28 },
  topRight: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  dot: {
    position: 'absolute', top: -4, right: -8, minWidth: 18, height: 18, borderRadius: 9, overflow: 'hidden',
    backgroundColor: colors.error, color: colors.white, fontFamily: fonts.black, fontSize: 11, textAlign: 'center', lineHeight: 18,
  },
  map: { flex: 1 },
  actions: { paddingHorizontal: 16, gap: 10 },
  notice: { fontFamily: fonts.bold, color: colors.error, textAlign: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  cell: { width: '48.5%' },
});
