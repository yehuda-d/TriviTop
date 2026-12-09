import { useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import Svg, { G, Path, Text as SvgText } from 'react-native-svg';
import type { WheelPrize } from '@/api/economy';
import { colors } from '@/theme';

// Rotation (degrees, clockwise) that brings the centre of segment `index` under the top pointer.
// Segment i spans [i*seg, (i+1)*seg] clockwise from 12 o'clock.
// Each slice shows the number on top and its icon underneath.
export const prizeLabel = (p: WheelPrize): { value: string; icon: string } =>
  p.type === 'diamonds' ? { value: `${p.amount}`, icon: '💎' }
  : p.type === 'coins' ? { value: `${p.amount}`, icon: '🪙' }
  : p.type === 'hint' ? { value: `${p.amount ?? 1}`, icon: '💡' }
  : { value: 'x2', icon: '⚡' };

export function angleFor(index: number, count: number, turns = 5): number {
  const seg = 360 / count;
  return turns * 360 - (index + 0.5) * seg;
}

function slicePath(i: number, n: number, r: number) {
  const a0 = ((i * 360) / n - 90) * (Math.PI / 180);
  const a1 = (((i + 1) * 360) / n - 90) * (Math.PI / 180);
  const x0 = r + r * Math.cos(a0), y0 = r + r * Math.sin(a0);
  const x1 = r + r * Math.cos(a1), y1 = r + r * Math.sin(a1);
  return `M ${r} ${r} L ${x0} ${y0} A ${r} ${r} 0 0 1 ${x1} ${y1} Z`;
}

type Props = { prizes: WheelPrize[]; targetIndex: number | null; size?: number; onDone: () => void };

export function Wheel({ prizes, targetIndex, size = 300, onDone }: Props) {
  const [rotation] = useState(() => new Animated.Value(0));
  const r = size / 2;
  const n = prizes.length;

  useEffect(() => {
    if (targetIndex === null) return;
    rotation.setValue(0);
    Animated.timing(rotation, {
      toValue: angleFor(targetIndex, n),
      duration: 4000,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start(() => onDone());
  }, [targetIndex, n, rotation, onDone]);

  const rotate = rotation.interpolate({ inputRange: [0, 3600], outputRange: ['0deg', '3600deg'] });

  return (
    <View style={{ width: size, height: size + 20, alignItems: 'center' }}>
      <Text style={styles.pointer}>▼</Text>
      <Animated.View style={{ width: size, height: size, transform: [{ rotate }] }}>
        <Svg width={size} height={size}>
          {prizes.map((p, i) => {
            const mid = ((i + 0.5) * 360) / n;
            const label = prizeLabel(p);
            return (
              <G key={i}>
                <Path d={slicePath(i, n, r)} fill={i % 2 ? colors.nodeDone : colors.navy} stroke={colors.goldBorder} strokeWidth={2} />
                <G transform={`rotate(${mid} ${r} ${r})`}>
                  <SvgText x={r} y={r * 0.25} fill={colors.goldLight} fontSize={18} fontWeight="bold" textAnchor="middle">
                    {label.value}
                  </SvgText>
                  <SvgText x={r} y={r * 0.25 + 22} fontSize={18} textAnchor="middle">
                    {label.icon}
                  </SvgText>
                </G>
              </G>
            );
          })}
        </Svg>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  pointer: { fontSize: 28, color: colors.goldDark, marginBottom: -8, zIndex: 2 },
});
