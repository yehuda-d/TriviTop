import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useState } from 'react';
import { Animated, StyleSheet } from 'react-native';

// Red glow pulsing in from the screen edges while time is running out. Purely decorative: it lets
// touches through and sits above the content (render it last, inside a flex:1 container).
const GLOW = ['rgba(239,68,68,0.85)', 'rgba(239,68,68,0)'] as const;
const SIZE = 34;

export function TimeWarning({ active }: { active: boolean }) {
  const [opacity] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (!active) {
      opacity.stopAnimation();
      Animated.timing(opacity, { toValue: 0, duration: 150, useNativeDriver: true }).start();
      return;
    }
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(opacity, { toValue: 1, duration: 300, useNativeDriver: true }),
      Animated.timing(opacity, { toValue: 0.2, duration: 700, useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [active, opacity]);

  return (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity }]}>
      <LinearGradient colors={GLOW} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }} style={[styles.h, { top: 0 }]} />
      <LinearGradient colors={GLOW} start={{ x: 0, y: 1 }} end={{ x: 0, y: 0 }} style={[styles.h, { bottom: 0 }]} />
      <LinearGradient colors={GLOW} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={[styles.v, { left: 0 }]} />
      <LinearGradient colors={GLOW} start={{ x: 1, y: 0 }} end={{ x: 0, y: 0 }} style={[styles.v, { right: 0 }]} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  h: { position: 'absolute', left: 0, right: 0, height: SIZE },
  v: { position: 'absolute', top: 0, bottom: 0, width: SIZE },
});
