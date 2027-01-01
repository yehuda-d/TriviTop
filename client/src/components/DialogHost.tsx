import { useEffect, useState } from 'react';
import { Modal, StyleSheet, Text, View } from 'react-native';
import { type DialogRequest, onDialog } from '@/dialog';
import { colors, fonts, radius } from '@/theme';
import { GoldButton } from './GoldButton';

// Shows askChoice() questions that the native alert can't: all of them on web (react-native-web's Alert
// does nothing), and ones with more than three buttons in the app.
export function DialogHost() {
  const [req, setReq] = useState<DialogRequest | null>(null);
  useEffect(() => onDialog(setReq), []);

  const choose = (index: number | null) => {
    req?.resolve(index);
    setReq(null);
  };
  const cancelIndex = req ? req.buttons.findIndex(b => b.style === 'cancel') : -1;

  return (
    <Modal visible={!!req} transparent animationType="fade" onRequestClose={() => choose(cancelIndex >= 0 ? cancelIndex : null)}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <Text style={styles.title}>{req?.title}</Text>
          {req?.message ? <Text style={styles.body}>{req.message}</Text> : null}
          {req?.buttons.map((b, i) => (
            <GoldButton key={i} variant={b.style === 'cancel' ? 'outline' : undefined} title={b.text} onPress={() => choose(i)} />
          ))}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', alignItems: 'center', justifyContent: 'center', padding: 20 },
  card: {
    width: '100%', maxWidth: 380, gap: 12, padding: 20, borderRadius: radius.lg, borderWidth: 2,
    borderColor: colors.goldBorder, backgroundColor: colors.bgTop,
  },
  title: { fontFamily: fonts.black, fontSize: 20, color: colors.goldLight, textAlign: 'center' },
  body: { fontFamily: fonts.regular, fontSize: 16, color: colors.text, textAlign: 'center', marginBottom: 4 },
});
