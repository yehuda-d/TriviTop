import { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ApiError, api } from '@/api/client';
import type { Achievement } from '@/api/types';
import { ErrorRetry } from '@/components/ErrorRetry';
import { GoldButton } from '@/components/GoldButton';
import { ScreenHeader } from '@/components/ScreenHeader';
import { buzz, playSfx } from '@/sound/sound';
import { strings } from '@/strings/he';
import { colors, fonts, radius } from '@/theme';

export default function Achievements() {
  const insets = useSafeAreaInsets();
  const [list, setList] = useState<Achievement[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [diamonds, setDiamonds] = useState<number | null>(null);

  const fetchAll = () => {
    api.achievements().then(r => setList(r.achievements)).catch(e => setError(e instanceof ApiError ? e.userMessage : strings.errorGeneric));
    api.getMe().then(u => setDiamonds(u.diamonds)).catch(() => {});
  };
  useEffect(fetchAll, []);
  const load = () => { setError(null); fetchAll(); };

  const claim = async (key: string) => {
    setBusy(key);
    try {
      const r = await api.claimAchievement(key);
      setDiamonds(r.user.diamonds);
      setList(l => l && l.map(a => (a.key === key ? { ...a, claimed: true } : a)));
      playSfx('achievement');
      buzz('success');
    } catch (e) {
      if (e instanceof ApiError && e.code === 'already_claimed') setList(l => l && l.map(a => (a.key === key ? { ...a, claimed: true } : a)));
      else setError(e instanceof ApiError ? e.userMessage : strings.errorGeneric);
    } finally {
      setBusy(null);
    }
  };

  if (error && !list) return <ErrorRetry message={error} onRetry={load} />;
  // Ready to claim first, then in progress, then the ones already collected.
  const order = (a: Achievement) => (a.done && !a.claimed ? 0 : !a.done ? 1 : 2);
  const sorted = list ? [...list].sort((a, b) => order(a) - order(b)) : null;

  return (
    <ScrollView contentContainerStyle={[styles.screen, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 16 }]}>
      <ScreenHeader title={`🏅 ${strings.achievementsTitle}`} />
      {list ? (
        <Text style={styles.summary}>
          {`${strings.achievementsCount(list.filter(a => a.done).length, list.length)}${diamonds !== null ? `   💎 ${diamonds}` : ''}`}
        </Text>
      ) : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {!sorted ? <ActivityIndicator color={colors.goldBorder} size="large" /> : sorted.map(a => (
        <View key={a.key} style={[styles.card, a.done && !a.claimed && styles.ready, a.claimed && styles.claimed]}>
          <Text style={[styles.icon, !a.done && styles.locked]}>{a.icon}</Text>
          <View style={styles.body}>
            <Text style={styles.title}>{a.title}</Text>
            <Text style={styles.desc}>{a.desc}</Text>
            {!a.done ? (
              <View style={styles.bar}>
                <View style={[styles.fill, { width: `${(a.progress / a.goal) * 100}%` }]} />
                <Text style={styles.barText}>{`${a.progress.toLocaleString()}/${a.goal.toLocaleString()}`}</Text>
              </View>
            ) : null}
          </View>
          <View style={styles.side}>
            {a.done && !a.claimed ? (
              <GoldButton title={strings.achievementClaim(a.diamonds)} onPress={() => claim(a.key)} disabled={busy !== null} />
            ) : (
              <Text style={styles.reward}>{a.claimed ? strings.achievementClaimed : strings.achievementReward(a.diamonds)}</Text>
            )}
          </View>
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flexGrow: 1, paddingHorizontal: 16, gap: 10 },
  summary: { fontFamily: fonts.bold, fontSize: 16, color: colors.goldLight, textAlign: 'center' },
  error: { fontFamily: fonts.bold, color: colors.error, textAlign: 'center' },
  card: {
    flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: radius.md,
    borderWidth: 1, borderColor: 'rgba(251,191,36,0.3)', backgroundColor: 'rgba(30,58,138,0.45)',
  },
  ready: { borderColor: colors.goldLight, borderWidth: 2, backgroundColor: 'rgba(245,158,11,0.22)' },
  claimed: { opacity: 0.6 },
  icon: { fontSize: 36 },
  locked: { opacity: 0.45 },
  body: { flex: 1, gap: 3 },
  title: { fontFamily: fonts.black, fontSize: 17, color: colors.goldLight },
  desc: { fontFamily: fonts.regular, fontSize: 13, color: colors.text },
  // A row: the fill is the first child, so it grows from the reading start (right, in Hebrew).
  bar: { height: 16, borderRadius: 8, backgroundColor: 'rgba(255,255,255,0.12)', overflow: 'hidden', flexDirection: 'row', marginTop: 4 },
  fill: { height: '100%', backgroundColor: colors.goldDark },
  barText: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, fontFamily: fonts.bold, fontSize: 11, lineHeight: 16, color: colors.white, textAlign: 'center' },
  side: { minWidth: 86 },
  reward: { fontFamily: fonts.black, fontSize: 15, color: colors.goldLight, textAlign: 'center' },
});
