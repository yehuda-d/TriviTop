import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, Text, View } from 'react-native';
import { avatarTier, type AvatarTier } from '@/avatars';

// Frame colours by rarity: plain, silver, gold, and a cyan "diamond" frame for the rarest avatars.
const FRAMES: Record<AvatarTier, readonly [string, string] | null> = {
  common: null,
  silver: ['#f1f5f9', '#94a3b8'],
  gold: ['#fde68a', '#d97706'],
  diamond: ['#a5f3fc', '#6366f1'],
};

export function AvatarBadge({ avatar, size = 44, dim = false }: { avatar?: string | null; size?: number; dim?: boolean }) {
  const frame = FRAMES[avatarTier(avatar)];
  const inner = size - (frame ? 6 : 0);
  const face = (
    <View style={[styles.inner, { width: inner, height: inner, borderRadius: inner / 2 }]}>
      <Text style={{ fontSize: inner * 0.62, opacity: dim ? 0.35 : 1 }}>{avatar ?? '❔'}</Text>
    </View>
  );
  if (!frame) return <View style={[styles.plain, { width: size, height: size, borderRadius: size / 2 }]}>{face}</View>;
  return (
    <LinearGradient colors={frame} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.frame, { width: size, height: size, borderRadius: size / 2 }]}>
      {face}
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  plain: { alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: 'rgba(251,191,36,0.3)' },
  frame: { alignItems: 'center', justifyContent: 'center' },
  inner: { alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(11,31,77,0.92)' },
});
