import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ApiError, api } from '@/api/client';
import type { Topic } from '@/api/types';
import { CoinsPanel } from '@/components/CoinsPanel';
import { ErrorRetry } from '@/components/ErrorRetry';
import { GoldButton } from '@/components/GoldButton';
import { ScreenHeader } from '@/components/ScreenHeader';
import { strings } from '@/strings/he';
import { colors, fonts, radius } from '@/theme';

const ENTRY = 20;

export default function DuelMenu() {
  const insets = useSafeAreaInsets();
  const [topics, setTopics] = useState<Topic[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [topicId, setTopicId] = useState<number | null>(null);
  const [reverse, setReverse] = useState(false);

  const fetchTopics = () => {
    api.getTopics().then(setTopics).catch(e => setLoadError(e instanceof ApiError ? e.userMessage : strings.errorGeneric));
  };
  useEffect(() => { fetchTopics(); }, []);

  const go = (action: 'find' | 'invite') => {
    if (!topicId) return;
    const topicName = topics?.find(t => t.id === topicId)?.name ?? '';
    router.push({ pathname: '/duel/room', params: { action, topicId: String(topicId), reverse: reverse ? '1' : '0', topicName } });
  };

  if (loadError) return <ErrorRetry message={loadError} onRetry={() => { setLoadError(null); fetchTopics(); }} />;

  return (
    <ScrollView contentContainerStyle={[styles.screen, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 16 }]}>
      <ScreenHeader title={`⚔️ ${strings.duel}`} />
      <Text style={styles.entry}>{strings.duelEntry(ENTRY)}</Text>
      <Text style={styles.section}>{strings.chooseTopic}</Text>
      {!topics ? <ActivityIndicator color={colors.goldBorder} /> : (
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
            </Pressable>
          ))}
        </View>
      )}
      <Pressable style={[styles.reverseRow, reverse && styles.selected]} onPress={() => setReverse(r => !r)} accessibilityRole="switch" accessibilityState={{ checked: reverse }}>
        <Text style={styles.reverseText}>{strings.duelReverseToggle}</Text>
        <Switch value={reverse} onValueChange={setReverse} trackColor={{ true: colors.goldDark, false: 'rgba(255,255,255,0.2)' }} thumbColor={colors.goldLight} />
      </Pressable>
      {reverse ? <Text style={styles.entry}>{strings.reverseEasyNote}</Text> : null}
      <GoldButton title={strings.findOpponent} onPress={() => go('find')} disabled={!topicId} />
      <GoldButton variant="outline" title={strings.challengeFriend} onPress={() => go('invite')} disabled={!topicId} />
      <CoinsPanel />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flexGrow: 1, paddingHorizontal: 16, gap: 12 },
  entry: { fontFamily: fonts.bold, fontSize: 15, color: colors.goldLight, textAlign: 'center' },
  section: { fontFamily: fonts.bold, fontSize: 17, color: colors.textMuted },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  topic: {
    width: '31.8%', aspectRatio: 1.15, borderRadius: radius.md, borderWidth: 1, borderColor: 'rgba(251,191,36,0.3)',
    backgroundColor: 'rgba(30,58,138,0.45)', alignItems: 'center', justifyContent: 'center', padding: 6, gap: 4,
  },
  selected: { borderColor: colors.goldLight, borderWidth: 2, backgroundColor: 'rgba(245,158,11,0.25)' },
  topicIcon: { fontSize: 28 },
  topicName: { fontFamily: fonts.bold, fontSize: 13, color: colors.goldLight, textAlign: 'center' },
  reverseRow: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, padding: 12,
    borderRadius: radius.md, borderWidth: 1, borderColor: 'rgba(251,191,36,0.3)', backgroundColor: 'rgba(30,58,138,0.45)',
  },
  reverseText: { flex: 1, fontFamily: fonts.bold, fontSize: 15, color: colors.goldLight },
});
