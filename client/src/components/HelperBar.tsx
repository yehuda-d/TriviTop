import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { HelperKind } from '@/api/types';
import { strings } from '@/strings/he';
import { colors, fonts, radius } from '@/theme';

type Props = {
  costs: Record<HelperKind, number>;
  limits: Record<HelperKind, number>;
  used: Record<HelperKind, number>;
  freeHints: number;
  disabled: boolean;
  hintDisabled?: boolean;
  onPress: (kind: HelperKind) => void;
};

const ITEMS: { kind: HelperKind; icon: string; label: string }[] = [
  { kind: 'hint', icon: '💡', label: strings.hint },
  { kind: 'skip', icon: '⏭', label: strings.skip },
  { kind: 'reveal', icon: '👁', label: strings.reveal },
];

export function HelperBar({ costs, limits, used, freeHints, disabled, hintDisabled, onPress }: Props) {
  return (
    <View style={styles.row}>
      {ITEMS.map(({ kind, icon, label }) => {
        const off = disabled || used[kind] >= limits[kind] || (kind === 'hint' && hintDisabled);
        const price = kind === 'hint' && freeHints > 0 ? strings.freeHint : `💎${costs[kind]}`;
        return (
          <Pressable
            key={kind}
            testID={`helper-${kind}`}
            accessibilityRole="button"
            accessibilityState={{ disabled: off }}
            disabled={off}
            onPress={() => onPress(kind)}
            style={[styles.btn, off && styles.off]}
          >
            <Text style={styles.icon}>{icon}</Text>
            <Text style={styles.label}>{label}</Text>
            <Text style={styles.price}>{price}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 8, justifyContent: 'center' },
  btn: {
    flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: radius.md,
    borderWidth: 1, borderColor: 'rgba(251,191,36,0.4)', backgroundColor: 'rgba(255,255,255,0.04)',
  },
  off: { opacity: 0.35 },
  icon: { fontSize: 20 },
  label: { fontFamily: fonts.bold, fontSize: 13, color: colors.goldLight },
  price: { fontFamily: fonts.regular, fontSize: 12, color: colors.textMuted },
});
