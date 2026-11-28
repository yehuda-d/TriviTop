import { Modal, StyleSheet, Text, View } from 'react-native';
import { strings } from '@/strings/he';
import { colors, fonts, radius } from '@/theme';
import { GoldButton } from './GoldButton';

type Props = { cost: number | null; onChoose: (choice: 'ad' | 'store' | 'cancel') => void };

export function PayModal({ cost, onChoose }: Props) {
  return (
    <Modal visible={cost !== null} transparent animationType="fade" onRequestClose={() => onChoose('cancel')}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <Text style={styles.title}>{strings.notEnoughDiamondsTitle}</Text>
          <Text style={styles.body}>{strings.notEnoughDiamondsBody(cost ?? 0)}</Text>
          <GoldButton title={strings.watchAd} onPress={() => onChoose('ad')} />
          <GoldButton variant="outline" title={strings.buyDiamonds} onPress={() => onChoose('store')} />
          <GoldButton variant="outline" title={strings.cancel} onPress={() => onChoose('cancel')} />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  card: {
    width: '100%', maxWidth: 380, gap: 12, padding: 22, borderRadius: radius.lg,
    backgroundColor: colors.bgTop, borderWidth: 1, borderColor: colors.goldBorder,
  },
  title: { fontFamily: fonts.black, fontSize: 22, color: colors.goldLight, textAlign: 'center' },
  body: { fontFamily: fonts.regular, fontSize: 16, color: colors.text, textAlign: 'center', marginBottom: 6 },
});
