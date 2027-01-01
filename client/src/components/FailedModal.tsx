import { Modal, StyleSheet, Text, View } from 'react-native';
import { strings } from '@/strings/he';
import { colors, fonts, radius } from '@/theme';
import { GoldButton } from './GoldButton';

type Props = {
  visible: boolean;
  canRevive: boolean;
  showAd: boolean;
  reviveCost: number;
  balance: number;
  busy: boolean;
  error: string | null;
  onAd: () => void;
  onDiamonds: () => void;
  onGiveUp: () => void;
};

export function FailedModal({ visible, canRevive, showAd, reviveCost, balance, busy, error, onAd, onDiamonds, onGiveUp }: Props) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onGiveUp}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <Text style={styles.title}>{strings.failedTitle}</Text>
          {canRevive ? <Text style={styles.body}>{strings.failedBody}</Text> : null}
          {canRevive && showAd ? <GoldButton title={strings.reviveAd} onPress={onAd} disabled={busy} /> : null}
          {canRevive ? (
            <GoldButton variant="outline" title={strings.reviveDiamonds(reviveCost)} onPress={onDiamonds} disabled={busy || balance < reviveCost} />
          ) : null}
          {error ? <Text style={styles.error}>{error}</Text> : null}
          <GoldButton variant="outline" title={strings.giveUp} onPress={onGiveUp} disabled={busy} />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.65)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  card: { width: '100%', maxWidth: 380, gap: 12, padding: 22, borderRadius: radius.lg, backgroundColor: colors.bgTop, borderWidth: 1, borderColor: colors.error },
  title: { fontFamily: fonts.black, fontSize: 28, color: colors.white, textAlign: 'center' },
  body: { fontFamily: fonts.regular, fontSize: 16, color: colors.text, textAlign: 'center', marginBottom: 4 },
  error: { fontFamily: fonts.bold, color: colors.error, textAlign: 'center' },
});
