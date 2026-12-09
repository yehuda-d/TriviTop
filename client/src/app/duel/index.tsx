import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ApiError, api } from '@/api/client';
import type { RecentOpponent, Topic } from '@/api/types';
import { AvatarBadge } from '@/components/AvatarBadge';
import { CoinsPanel } from '@/components/CoinsPanel';
import { ErrorRetry } from '@/components/ErrorRetry';
import { GoldButton } from '@/components/GoldButton';
import { ScreenHeader } from '@/components/ScreenHeader';
import { SpecialTopics } from '@/components/SpecialTopics';
import { strings } from '@/strings/he';
import { colors, fonts, radius } from '@/theme';

const ENTRY = 20;

export default function DuelMenu() {
  const insets = useSafeAreaInsets();
  const [topics, setTopics] = useState<Topic[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [topicId, setTopicId] = useState<number | null>(null);
  const [topicName, setTopicName] = useState('');
  const choose = (t: Topic) => { setTopicId(t.id); setTopicName(t.name); };
  const [reverse, setReverse] = useState(false);

  const fetchTopics = () => {
    api.getTopics().then(setTopics).catch(e => setLoadError(e instanceof ApiError ? e.userMessage : strings.errorGeneric));
  };
  const [recent, setRecent] = useState<RecentOpponent[]>([]);
  useEffect(() => {
    fetchTopics();
    api.duelRecent().then(r => setRecent(r.opponents)).catch(() => {});
  }, []);

  const go = (action: 'find' | 'invite', opponent?: RecentOpponent) => {
    if (!topicId) return;
    router.push({
      pathname: '/duel/room',
      params: {
        action, topicId: String(topicId), reverse: reverse ? '1' : '0', topicName,
        ...(opponent ? { notify: String(opponent.id), notifyName: opponent.nickname } : {}),
      },
    });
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
              onPress={() => choose(t)}
              style={[styles.topic, t.id === topicId && styles.selected]}
            >
              <Text style={styles.topicIcon}>{t.icon}</Text>
              <Text style={styles.topicName} numberOfLines={2}>{t.name}</Text>
            </Pressable>
          ))}
        </View>
      )}
      <SpecialTopics selectedId={topicId} onSelect={choose} aspectRatio={1.15} />
      <Pressable style={[styles.reverseRow, reverse && styles.selected]} onPress={() => setReverse(r => !r)} accessibilityRole="switch" accessibilityState={{ checked: reverse }}>
        <Text style={styles.reverseText}>{strings.duelReverseToggle}</Text>
        <Switch value={reverse} onValueChange={setReverse} trackColor={{ true: colors.goldDark, false: 'rgba(255,255,255,0.2)' }} thumbColor={colors.goldLight} />
      </Pressable>
      {reverse ? <Text style={styles.entry}>{strings.reverseEasyNote}</Text> : null}
      <GoldButton title={strings.findOpponent} onPress={() => go('find')} disabled={!topicId} />
      <GoldButton variant="outline" title={strings.challengeFriend} onPress={() => go('invite')} disabled={!topicId} />
      {recent.length ? (
        <>
          <Text style={styles.section}>{strings.recentOpponents}</Text>
          {!topicId ? <Text style={styles.hint}>{strings.chooseTopicFirst}</Text> : null}
          {recent.map(o => (
            <View key={o.id} style={styles.opponent}>
              <AvatarBadge avatar={o.avatar} size={40} />
              <Text style={styles.oppName} numberOfLines={1}>{o.nickname}</Text>
              <Text style={styles.record}>{strings.recentRecord(o.wins, o.losses)}</Text>
              <Pressable
                accessibilityRole="button"
                disabled={!topicId}
                onPress={() => go('invite', o)}
                style={[styles.inviteBtn, !topicId && styles.disabled]}
              >
                <Text style={styles.inviteText}>{`${o.reachable ? '📲' : '🔗'} ${strings.inviteByPush}`}</Text>
              </Pressable>
            </View>
          ))}
        </>
      ) : null}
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
  hint: { fontFamily: fonts.regular, fontSize: 13, color: colors.textMuted, textAlign: 'center' },
  opponent: {
    flexDirection: 'row', alignItems: 'center', gap: 10, padding: 8, borderRadius: radius.md,
    borderWidth: 1, borderColor: 'rgba(251,191,36,0.3)', backgroundColor: 'rgba(30,58,138,0.45)',
  },
  oppName: { flex: 1, fontFamily: fonts.bold, fontSize: 16, color: colors.white },
  record: { fontFamily: fonts.black, fontSize: 15, color: colors.goldLight },
  inviteBtn: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: radius.pill, backgroundColor: colors.goldDark },
  inviteText: { fontFamily: fonts.black, fontSize: 14, color: colors.navy },
  disabled: { opacity: 0.4 },
});
