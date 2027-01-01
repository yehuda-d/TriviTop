import { Modal, StyleSheet, Text, View } from 'react-native';
import { strings } from '@/strings/he';
import { colors, fonts, radius } from '@/theme';
import type { PaywallOption } from '@/economy/paywallOptions';
import { GoldButton } from './GoldButton';

type Props = { cost: number | null; options: PaywallOption[]; onChoose: (choice: 'ad' | 'store' | 'cancel') => void };

export function PayModal({ cost, options, onChoose }: Props) {
  return (
    <Modal visible={cost !== null} transparent animationType="fade" onRequestClose={() => onChoose('cancel')}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <Text style={styles.title}>{strings.notEnoughDiamondsTitle}</Text>
          <Text style={styles.body}>{options.includes('ad') ? strings.notEnoughDiamondsBody(cost ?? 0) : strings.notEnoughDiamondsWeb}</Text>
          {options.includes('ad') ? <GoldButton title={strings.watchAd} onPress={() => onChoose('ad')} /> : null}
          {options.includes('store') ? <GoldButton variant="outline" title={strings.buyDiamonds} onPress={() => onChoose('store')} /> : null}
          <GoldButton variant="outline" title={options.length ? strings.cancel : strings.close} onPress={() => onChoose('cancel')} />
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
