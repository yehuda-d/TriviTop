import { Modal, StyleSheet, Text, View } from 'react-native';
import type { DailyState } from '@/api/economy';
import { strings } from '@/strings/he';
import { colors, fonts, radius } from '@/theme';
import { GoldButton } from './GoldButton';

type Props = { state: DailyState | null; busy: boolean; onClaim: () => void };

export function DailyBonusModal({ state, busy, onClaim }: Props) {
  return (
    <Modal visible={!!state?.available} transparent animationType="fade" onRequestClose={onClaim}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <Text style={styles.gift}>🎁</Text>
          <Text style={styles.title}>{strings.dailyTitle}</Text>
          {state ? <Text style={styles.body}>{strings.dailyBody(state.streakDay, state.amount)}</Text> : null}
          <View style={styles.days}>
            {[1, 2, 3, 4, 5, 6, 7].map(d => (
              <View key={d} style={[styles.day, state && d <= state.streakDay && styles.dayOn]}>
                <Text style={styles.dayText}>{d}</Text>
              </View>
            ))}
          </View>
          <GoldButton title={strings.claim} onPress={onClaim} disabled={busy} />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  card: {
    width: '100%', maxWidth: 380, gap: 12, padding: 22, borderRadius: radius.lg, alignItems: 'stretch',
    backgroundColor: colors.bgTop, borderWidth: 1, borderColor: colors.goldBorder,
  },
  gift: { fontSize: 56, textAlign: 'center' },
  title: { fontFamily: fonts.black, fontSize: 26, color: colors.goldLight, textAlign: 'center' },
  body: { fontFamily: fonts.bold, fontSize: 18, color: colors.text, textAlign: 'center' },
  days: { flexDirection: 'row', justifyContent: 'center', gap: 6 },
  day: {
    width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center',
    borderWidth: 1, borderColor: colors.nodeLockedBorder, backgroundColor: colors.nodeLocked,
  },
  dayOn: { backgroundColor: colors.goldDark, borderColor: colors.goldLight },
  dayText: { fontFamily: fonts.bold, color: colors.white },
});
