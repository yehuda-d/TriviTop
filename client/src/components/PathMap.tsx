import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useMemo, useRef } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions, type ScrollViewInstance } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import type { PathLevel } from '@/api/types';
import { strings } from '@/strings/he';
import { colors, fonts, goldGradient } from '@/theme';

const ROW = 92;
const BANNER = 64;
const NODE = 58;
const CURRENT = 72;
const PAD = 40;
const LEVELS_PER_WORLD = 20;
// Zigzag across three columns (fractions of the width).
const COLUMNS = [0.5, 0.78, 0.5, 0.22];

type Props = {
  levels: PathLevel[];
  currentLevelId: number | null;
  onPressLevel: (level: PathLevel) => void;
};

export function PathMap({ levels, currentLevelId, onPressLevel }: Props) {
  const { width } = useWindowDimensions();
  const scrollRef = useRef<ScrollViewInstance>(null);
  const worlds = Math.ceil(levels.length / LEVELS_PER_WORLD);
  const height = worlds * (LEVELS_PER_WORLD * ROW + BANNER) + PAD * 2;

  // Level 1 sits at the bottom; y is measured from the top for layout.
  const points = useMemo(() => levels.map((_, i) => {
    const w = Math.floor(i / LEVELS_PER_WORLD);
    const j = i % LEVELS_PER_WORLD;
    const fromBottom = PAD + w * (LEVELS_PER_WORLD * ROW + BANNER) + BANNER + j * ROW + ROW / 2;
    return { x: COLUMNS[i % COLUMNS.length] * width, y: height - fromBottom };
  }), [levels, width, height]);

  const banners = Array.from({ length: worlds }, (_, w) => ({
    world: w + 1,
    y: height - (PAD + w * (LEVELS_PER_WORLD * ROW + BANNER) + BANNER),
  }));

  const d = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');

  const currentIndex = levels.findIndex(l => l.id === currentLevelId);
  useEffect(() => {
    if (currentIndex < 0) return;
    const y = Math.max(0, points[currentIndex].y - 320);
    const t = setTimeout(() => scrollRef.current?.scrollTo({ y, animated: false }), 0);
    return () => clearTimeout(t);
  }, [currentIndex, points]);

  return (
    <ScrollView ref={scrollRef} contentContainerStyle={{ height }} showsVerticalScrollIndicator={false}>
      <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
        <Path d={d} stroke={colors.goldDark} strokeWidth={3} strokeDasharray="8 10" fill="none" opacity={0.7} />
      </Svg>
      {banners.map(b => (
        <View key={b.world} style={[styles.banner, { top: b.y, width }]}>
          <Text style={styles.bannerText}>{`${strings.world} ${b.world}`}</Text>
        </View>
      ))}
      {levels.map((level, i) => (
        <LevelNode
          key={level.id}
          level={level}
          isCurrent={level.id === currentLevelId}
          x={points[i].x}
          y={points[i].y}
          onPress={() => level.unlocked && onPressLevel(level)}
        />
      ))}
    </ScrollView>
  );
}

function LevelNode({ level, isCurrent, x, y, onPress }: {
  level: PathLevel; isCurrent: boolean; x: number; y: number; onPress: () => void;
}) {
  const size = isCurrent ? CURRENT : NODE;
  const done = level.stars > 0;
  const n = (level.world - 1) * LEVELS_PER_WORLD + level.idx;
  const label = level.isBoss ? '👑' : !level.unlocked ? '🔒' : done && !isCurrent ? '✓' : String(n);
  const box = { left: x - size / 2, top: y - size / 2, width: size, height: size, borderRadius: size / 2 };

  return (
    <View style={[styles.nodeWrap, { left: box.left, top: box.top, width: size }]}>
      <Pressable
        testID={`level-${level.id}`}
        accessibilityRole="button"
        accessibilityState={{ disabled: !level.unlocked }}
        disabled={!level.unlocked}
        onPress={onPress}
        style={[{ width: size, height: size, borderRadius: size / 2 }, isCurrent && styles.glow]}
      >
        {isCurrent ? (
          <LinearGradient colors={goldGradient} style={[styles.node, { borderRadius: size / 2 }]}>
            <Text style={[styles.label, styles.currentLabel]}>{label}</Text>
          </LinearGradient>
        ) : (
          <View style={[styles.node, { borderRadius: size / 2 }, done ? styles.done : level.unlocked ? styles.open : styles.locked]}>
            <Text style={[styles.label, !level.unlocked && styles.lockedLabel]}>{label}</Text>
          </View>
        )}
      </Pressable>
      {done ? <Text style={styles.stars}>{'★'.repeat(level.stars)}</Text> : null}
      {level.masterDone ? <Text style={styles.crown}>👑</Text> : null}
      {level.isReverse ? <Text style={styles.reverse}>🔄</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  banner: { position: 'absolute', left: 0, height: BANNER, alignItems: 'center', justifyContent: 'center' },
  bannerText: {
    fontFamily: fonts.black, fontSize: 16, color: colors.goldLight, letterSpacing: 1,
    paddingHorizontal: 18, paddingVertical: 6, borderRadius: 999, borderWidth: 1, borderColor: 'rgba(251,191,36,0.4)',
    backgroundColor: 'rgba(11,31,77,0.85)', overflow: 'hidden',
  },
  nodeWrap: { position: 'absolute', alignItems: 'center' },
  node: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  done: { backgroundColor: colors.nodeDone, borderWidth: 3, borderColor: colors.goldBorder },
  open: { backgroundColor: colors.nodeDone, borderWidth: 2, borderColor: colors.goldLight },
  locked: { backgroundColor: colors.nodeLocked, borderWidth: 2, borderColor: colors.nodeLockedBorder },
  glow: { shadowColor: colors.goldDark, shadowOpacity: 0.9, shadowRadius: 16, shadowOffset: { width: 0, height: 0 }, elevation: 12 },
  label: { fontFamily: fonts.black, fontSize: 18, color: colors.goldBorder },
  currentLabel: { color: colors.navy, fontSize: 22 },
  lockedLabel: { opacity: 0.6, fontSize: 16 },
  crown: { position: 'absolute', top: -14, fontSize: 16 },
  reverse: { position: 'absolute', top: -6, right: -10, fontSize: 15 },
  stars: { marginTop: 2, fontSize: 12, color: colors.goldBorder, letterSpacing: 1 },
});
