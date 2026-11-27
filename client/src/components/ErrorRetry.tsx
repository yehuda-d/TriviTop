import { StyleSheet, Text, View } from 'react-native';
import { strings } from '@/strings/he';
import { colors, fonts } from '@/theme';
import { GoldButton } from './GoldButton';

export function ErrorRetry({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <View style={styles.wrap}>
      <Text style={styles.icon}>📡</Text>
      <Text style={styles.text}>{message}</Text>
      <GoldButton title={strings.retry} onPress={onRetry} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 24 },
  icon: { fontSize: 48 },
  text: { fontFamily: fonts.bold, fontSize: 18, color: colors.text, textAlign: 'center' },
});
