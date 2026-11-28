import { StyleSheet, Text, View } from 'react-native';
import { strings } from '@/strings/he';
import { colors, fonts } from '@/theme';

// Placeholder until Task 12 builds the store.
export default function Store() {
  return (
    <View style={styles.center}><Text style={styles.text}>{strings.storeSoon}</Text></View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  text: { fontFamily: fonts.bold, fontSize: 18, color: colors.text },
});
