import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ApiError, api } from '@/api/client';
import type { FreeStatus, Topic } from '@/api/types';
import { AdCancelledError, adsAvailable } from '@/ads/ads';
import { ErrorRetry } from '@/components/ErrorRetry';
import { GoldButton } from '@/components/GoldButton';
import { ScreenHeader } from '@/components/ScreenHeader';
import { SpecialTopics } from '@/components/SpecialTopics';
import { startFreeWithAd, startQuizAndGo } from '@/quiz/startQuiz';
import { strings } from '@/strings/he';
import { colors, fonts, radius } from '@/theme';

const DIFFICULTIES = [1, 2, 3] as const;
const messageOf = (e: unknown) => (e instanceof ApiError ? e.userMessage : strings.errorGeneric);

export default function FreePlay() {
  const insets = useSafeAreaInsets();
  const [topics, setTopics] = useState<Topic[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [topicId, setTopicId] = useState<number | null>(null);
  const [difficulty, setDifficulty] = useState<1 | 2 | 3>(1);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const params = useLocalSearchParams<{ reverse?: string; special?: string }>();
  const specialOnly = params.special === '1';
  const [reverse, setReverse] = useState(params.reverse === '1');
  const [status, setStatus] = useState<FreeStatus | null>(null);
  const refreshStatus = useCallback(() => { api.freeStatus().then(setStatus).catch(() => {}); }, []);
  // Coming back from a game: games left and personal bests changed.
  useFocusEffect(refreshStatus);
  const gamesLeft = status ? Math.max(0, status.gamesLimit - status.gamesToday) : null;
  const needAd = gamesLeft === 0;
  const bests = (reverse ? status?.reverseBests : status?.bests) ?? {};

  const fetchTopics = () => {
    api.getTopics().then(setTopics).catch(e => setLoadError(messageOf(e)));
  };
  useEffect(() => { fetchTopics(); }, []);
  const retry = () => { setLoadError(null); fetchTopics(); };

  const start = async () => {
    if (!topicId) return;
    setBusy(true);
    setNotice(null);
    try {
      if (needAd) await startFreeWithAd({ mode: 'free', topicId, difficulty: reverse ? 1 : difficulty, reverse });
      else await startQuizAndGo({ mode: 'free', topicId, difficulty: reverse ? 1 : difficulty, reverse });
    } catch (e) {
      if (e instanceof ApiError && e.code === 'free_limit') refreshStatus();
      else if (!(e instanceof AdCancelledError)) setNotice(e instanceof ApiError ? e.userMessage : strings.adFailed);
    } finally {
      setBusy(false);
    }
  };

  if (loadError) return <ErrorRetry message={loadError} onRetry={retry} />;

  return (
    <ScrollView contentContainerStyle={[styles.screen, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 16 }]}>
      <ScreenHeader title={specialOnly ? strings.specialTopics : reverse ? strings.reverse : strings.freePlay} />
      <Pressable style={[styles.reverseRow, reverse && styles.selected]} onPress={() => setReverse(r => !r)} accessibilityRole="switch" accessibilityState={{ checked: reverse }}>
        <Text style={styles.reverseText}>{strings.reverseToggle}</Text>
        <Switch value={reverse} onValueChange={setReverse} trackColor={{ true: colors.goldDark, false: 'rgba(255,255,255,0.2)' }} thumbColor={colors.goldLight} />
      </Pressable>
      {specialOnly ? null : <Text style={styles.section}>{strings.chooseTopic}</Text>}
      {specialOnly ? null : !topics ? <ActivityIndicator color={colors.goldBorder} /> : (
        <View style={styles.grid}>
          {topics.map(t => (
            <Pressable
              key={t.id}
              accessibilityRole="button"
              accessibilityState={{ selected: t.id === topicId }}
              onPress={() => setTopicId(t.id)}
              style={[styles.topic, t.id === topicId && styles.selected]}
            >
              <Text style={styles.topicIcon}>{t.icon}</Text>
              <Text style={styles.topicName} numberOfLines={2}>{t.name}</Text>
              {bests[t.id] ? <Text style={styles.best}>{`🔥 ${bests[t.id]}`}</Text> : null}
            </Pressable>
          ))}
        </View>
      )}
      <SpecialTopics selectedId={topicId} onSelect={t => setTopicId(t.id)} bests={bests} />
      {reverse ? <Text style={styles.games}>{strings.reverseEasyNote}</Text> : (
        <>
          <Text style={styles.section}>{strings.chooseDifficulty}</Text>
          <View style={styles.segment}>
            {DIFFICULTIES.map(d => (
              <Pressable key={d} onPress={() => setDifficulty(d)} style={[styles.segItem, d === difficulty && styles.selected]}>
                <Text style={styles.segText}>{strings.difficulty[d]}</Text>
              </Pressable>
            ))}
          </View>
        </>
      )}
      {gamesLeft !== null && status ? (
        <Text style={styles.games}>{needAd ? (adsAvailable ? strings.freeGamesDone : strings.freeGamesDoneWeb) : strings.freeGamesLeft(gamesLeft, status.gamesLimit)}</Text>
      ) : null}
      {notice ? <Text style={styles.notice}>{notice}</Text> : null}
      <GoldButton title={needAd && adsAvailable ? strings.watchToPlay : strings.start} onPress={start} disabled={!topicId || busy || (needAd && !adsAvailable)} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flexGrow: 1, paddingHorizontal: 16, gap: 14 },
  section: { fontFamily: fonts.bold, fontSize: 17, color: colors.textMuted },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  topic: {
    width: '31.8%', aspectRatio: 1, borderRadius: radius.md, borderWidth: 1, borderColor: 'rgba(251,191,36,0.3)',
    backgroundColor: 'rgba(30,58,138,0.45)', alignItems: 'center', justifyContent: 'center', padding: 6, gap: 4,
  },
  selected: { borderColor: colors.goldLight, borderWidth: 2, backgroundColor: 'rgba(245,158,11,0.25)' },
  topicIcon: { fontSize: 30 },
  topicName: { fontFamily: fonts.bold, fontSize: 13, color: colors.goldLight, textAlign: 'center' },
  segment: { flexDirection: 'row', gap: 8 },
  segItem: {
    flex: 1, paddingVertical: 12, borderRadius: radius.md, borderWidth: 1, borderColor: 'rgba(251,191,36,0.3)',
    alignItems: 'center', backgroundColor: 'rgba(30,58,138,0.45)',
  },
  segText: { fontFamily: fonts.bold, fontSize: 16, color: colors.goldLight },
  reverseRow: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, padding: 12,
    borderRadius: radius.md, borderWidth: 1, borderColor: 'rgba(251,191,36,0.3)', backgroundColor: 'rgba(30,58,138,0.45)',
  },
  reverseText: { flex: 1, fontFamily: fonts.bold, fontSize: 15, color: colors.goldLight },
  best: { fontFamily: fonts.bold, fontSize: 12, color: colors.textMuted },
  games: { fontFamily: fonts.bold, fontSize: 15, color: colors.goldLight, textAlign: 'center' },
  notice: { fontFamily: fonts.bold, color: colors.error, textAlign: 'center' },
});
