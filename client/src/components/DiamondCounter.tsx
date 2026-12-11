import { type ComponentRef, useRef } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useRewardTarget } from '@/components/RewardBurst';
import { colors, fonts, radius } from '@/theme';

export function DiamondCounter({ value, coins }: { value: number; coins?: number }) {
  const diamondsRef = useRef<ComponentRef<typeof View>>(null);
  const coinsRef = useRef<ComponentRef<typeof View>>(null);
  // Rewards fly into these.
  useRewardTarget('diamonds', diamondsRef);
  useRewardTarget('coins', coinsRef);
  return (
    <View style={styles.pill}>
      <View ref={diamondsRef} collapsable={false}><Text style={styles.text}>💎 {value}</Text></View>
      {coins !== undefined ? <View ref={coinsRef} collapsable={false}><Text style={styles.text}>  🪙 {coins}</Text></View> : null}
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
