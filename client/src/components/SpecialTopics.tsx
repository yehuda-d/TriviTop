import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { ApiError, api } from '@/api/client';
import type { SpecialTopic, SpecialTopicsResponse, Topic } from '@/api/types';
import { buzz, playSfx } from '@/sound/sound';
import { strings } from '@/strings/he';
import { colors, fonts, radius } from '@/theme';
import { GoldButton } from './GoldButton';

type Props = {
  selectedId: number | null;
  onSelect: (topic: Topic) => void;
  bests?: Record<number, number>;
  aspectRatio?: number;
};

// "Special topics" section of a topic picker: unlocked topics are selectable, locked ones open the
// unlock dialog, and topics whose questions are still being generated show "coming soon".
export function SpecialTopics({ selectedId, onSelect, bests = {}, aspectRatio = 1 }: Props) {
  const [data, setData] = useState<SpecialTopicsResponse | null>(null);
  const [unlocking, setUnlocking] = useState<SpecialTopic | null>(null);

  useEffect(() => {
    // The section is an extra: if it fails to load, the general topics still work.
    api.specialTopics().then(setData).catch(() => {});
  }, []);

  if (!data || !data.topics.length) return null;

  const unlocked = (topic: SpecialTopic) => {
    setData(d => d && { ...d, topics: d.topics.map(t => (t.id === topic.id ? { ...t, unlocked: true } : t)) });
    setUnlocking(null);
    onSelect(topic);
  };

  return (
    <View style={styles.wrap}>
      <Text style={styles.section}>{strings.specialTopics}</Text>
      <Text style={styles.hint}>{strings.specialTopicsHint(data.cost)}</Text>
      <View style={styles.grid}>
        {data.topics.map(t => (
          <Pressable
            key={t.id}
            accessibilityRole="button"
            accessibilityState={{ selected: t.id === selectedId, disabled: !t.ready }}
            disabled={!t.ready}
            onPress={() => (t.unlocked ? onSelect(t) : setUnlocking(t))}
            style={[styles.topic, { aspectRatio }, t.id === selectedId && styles.selected, !t.ready && styles.soon]}
          >
            <Text style={styles.topicIcon}>{t.icon}</Text>
            <Text style={styles.topicName} numberOfLines={2}>{t.name}</Text>
            {!t.ready ? <Text style={styles.tag}>{strings.comingSoon}</Text>
              : !t.unlocked ? <Text style={styles.tag}>{`🔒 💎${data.cost}`}</Text>
              : bests[t.id] ? <Text style={styles.tag}>{`🔥 ${bests[t.id]}`}</Text> : null}
          </Pressable>
        ))}
      </View>
      <UnlockModal topic={unlocking} cost={data.cost} onClose={() => setUnlocking(null)} onUnlocked={unlocked} />
    </View>
  );
}

type ModalProps = { topic: SpecialTopic | null; cost: number; onClose: () => void; onUnlocked: (t: SpecialTopic) => void };

function UnlockModal({ topic, cost, onClose, onUnlocked }: ModalProps) {
  const [diamonds, setDiamonds] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!topic) return;
    api.getMe().then(u => setDiamonds(u.diamonds)).catch(() => setDiamonds(null));
  }, [topic]);

  const close = () => { setError(null); setDiamonds(null); onClose(); };

  const unlock = async () => {
    if (!topic) return;
    setBusy(true);
    setError(null);
    try {
      const r = await api.unlockTopic(topic.id);
      playSfx('achievement');
      buzz('success');
      setDiamonds(null);
      onUnlocked(r.topic);
    } catch (e) {
      if (e instanceof ApiError && e.code === 'already_unlocked') onUnlocked({ ...topic, unlocked: true });
      else if (e instanceof ApiError && e.code === 'insufficient_diamonds') api.getMe().then(u => setDiamonds(u.diamonds)).catch(() => {});
      else setError(e instanceof ApiError ? e.userMessage : strings.errorGeneric);
    } finally {
      setBusy(false);
    }
  };

  const missing = diamonds === null ? 0 : Math.max(0, cost - diamonds);
  return (
    <Modal visible={topic !== null} transparent animationType="fade" onRequestClose={close}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <Text style={styles.bigIcon}>{topic?.icon}</Text>
          <Text style={styles.title}>{topic?.name}</Text>
          <Text style={styles.body}>{strings.unlockTopicBody(cost)}</Text>
          {diamonds === null ? <ActivityIndicator color={colors.goldBorder} /> : (
            <Text style={[styles.balance, missing > 0 && styles.missing]}>
              {missing > 0 ? `${strings.yourDiamonds(diamonds)} · ${strings.missingDiamonds(missing)}` : strings.yourDiamonds(diamonds)}
            </Text>
          )}
          {error ? <Text style={styles.missing}>{error}</Text> : null}
          {missing > 0
            ? <GoldButton title={strings.buyDiamonds} onPress={() => { close(); router.push('/store'); }} />
            : <GoldButton title={strings.unlockFor(cost)} onPress={unlock} disabled={busy || diamonds === null} />}
          <GoldButton variant="outline" title={strings.cancel} onPress={close} />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 8 },
  section: { fontFamily: fonts.bold, fontSize: 17, color: colors.textMuted },
  hint: { fontFamily: fonts.regular, fontSize: 13, color: colors.textMuted, marginTop: -4 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  topic: {
    width: '31.8%', borderRadius: radius.md, borderWidth: 1, borderColor: 'rgba(251,191,36,0.5)',
    backgroundColor: 'rgba(91,33,182,0.35)', alignItems: 'center', justifyContent: 'center', padding: 6, gap: 3,
  },
  selected: { borderColor: colors.goldLight, borderWidth: 2, backgroundColor: 'rgba(245,158,11,0.25)' },
  soon: { opacity: 0.45 },
  topicIcon: { fontSize: 28 },
  topicName: { fontFamily: fonts.bold, fontSize: 13, color: colors.goldLight, textAlign: 'center' },
  tag: { fontFamily: fonts.bold, fontSize: 12, color: colors.textMuted },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  card: {
    width: '100%', maxWidth: 380, gap: 12, padding: 22, borderRadius: radius.lg,
    backgroundColor: colors.bgTop, borderWidth: 1, borderColor: colors.goldBorder,
  },
  bigIcon: { fontSize: 48, textAlign: 'center' },
  title: { fontFamily: fonts.black, fontSize: 22, color: colors.goldLight, textAlign: 'center' },
  body: { fontFamily: fonts.regular, fontSize: 16, color: colors.text, textAlign: 'center' },
  balance: { fontFamily: fonts.bold, fontSize: 15, color: colors.goldLight, textAlign: 'center' },
  missing: { fontFamily: fonts.bold, fontSize: 15, color: colors.error, textAlign: 'center' },
});
