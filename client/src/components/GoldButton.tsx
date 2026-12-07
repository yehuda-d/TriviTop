import { LinearGradient } from 'expo-linear-gradient';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { playSfx } from '@/sound/sound';
import { colors, fonts, goldGradient, radius } from '@/theme';

type Props = {
  title: string;
  onPress: () => void;
  disabled?: boolean;
  subtitle?: string;
  variant?: 'gold' | 'outline';
};

export function GoldButton({ title, onPress, disabled = false, subtitle, variant = 'gold' }: Props) {
  const content = (
    <View style={styles.inner}>
      <Text style={[styles.title, variant === 'outline' && styles.outlineText]}>{title}</Text>
      {subtitle ? <Text style={[styles.subtitle, variant === 'outline' && styles.outlineText]}>{subtitle}</Text> : null}
    </View>
  );
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={() => { playSfx('tap'); onPress(); }}
      style={({ pressed }) => [styles.wrap, disabled && styles.disabled, pressed && !disabled && styles.pressed]}
    >
      {variant === 'gold' ? (
        <LinearGradient colors={goldGradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.fill}>
          {content}
        </LinearGradient>
      ) : (
        <View style={[styles.fill, styles.outline]}>{content}</View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { borderRadius: radius.md, overflow: 'hidden' },
  fill: { paddingVertical: 14, paddingHorizontal: 18, borderRadius: radius.md },
  outline: { borderWidth: 1, borderColor: 'rgba(251,191,36,0.4)', backgroundColor: 'rgba(255,255,255,0.03)' },
  inner: { alignItems: 'center' },
  title: { fontFamily: fonts.black, fontSize: 17, color: colors.navy, textAlign: 'center' },
  subtitle: { fontFamily: fonts.regular, fontSize: 12, color: colors.navy, opacity: 0.8 },
  outlineText: { color: colors.text },
  disabled: { opacity: 0.4 },
  pressed: { transform: [{ scale: 0.97 }] },
});
