import { StyleSheet, Text, View } from 'react-native';
import { colors, fonts, radius } from '@/theme';

export function DiamondCounter({ value, coins }: { value: number; coins?: number }) {
  return (
    <View style={styles.pill}>
      <Text style={styles.text}>💎 {value}</Text>
      {coins !== undefined ? <Text style={styles.text}>  🪙 {coins}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 12, paddingVertical: 5, borderRadius: radius.pill,
    borderWidth: 1, borderColor: colors.goldBorder, backgroundColor: 'rgba(251,191,36,0.12)',
  },
  text: { fontFamily: fonts.bold, fontSize: 14, color: colors.goldBorder },
});
