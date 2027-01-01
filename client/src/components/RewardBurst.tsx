import { type ComponentRef, type RefObject, useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { rewardCue } from '@/sound/cues';
import { colors, fonts } from '@/theme';
import { requestSignInNudge } from '@/web/nudges';

// "+15 💎" in the middle of the screen, then the icons fly into the balance they were added to.
// Screens register where their balance is shown (useRewardTarget); the latest mounted one wins,
// so a screen on top of the stack takes over from the home screen below it.

export type RewardKind = 'diamonds' | 'coins';
type Point = { x: number; y: number };
type Measure = () => Promise<Point | null>;

const ICON: Record<RewardKind, string> = { diamonds: '💎', coins: '🪙' };
const targets: { kind: RewardKind; measure: Measure }[] = [];
let listener: ((b: Burst) => void) | null = null;

type Burst = { id: number; kind: RewardKind; amount: number; target: Point | null };
let nextId = 1;

export function showReward(kind: RewardKind, amount: number) {
  if (!(amount > 0)) return;
  // Diamonds worth keeping: on web, a good moment to suggest signing in.
  if (kind === 'diamonds') requestSignInNudge('diamonds');
  const t = [...targets].reverse().find(x => x.kind === kind);
  (t ? t.measure() : Promise.resolve(null))
    .catch(() => null)
    .then(target => listener?.({ id: nextId++, kind, amount, target }));
}

export type TargetRef = RefObject<ComponentRef<typeof View> | null>;

// Marks a view as the place where this balance is shown.
export function useRewardTarget(kind: RewardKind, ref: TargetRef) {
  useEffect(() => {
    const entry = {
      kind,
      measure: () => new Promise<Point | null>((resolve) => {
        const v = ref.current;
        if (!v) { resolve(null); return; }
        v.measureInWindow((x, y, w, h) => resolve(w || h ? { x: x + w / 2, y: y + h / 2 } : null));
      }),
    };
    targets.push(entry);
    return () => { const i = targets.indexOf(entry); if (i >= 0) targets.splice(i, 1); };
  }, [kind, ref]);
}

const FLYERS = 8;
const ICON_SIZE = 30;

function BurstView({ burst, onDone }: { burst: Burst; onDone: () => void }) {
  const { width, height } = useWindowDimensions();
  const center = { x: width / 2, y: height / 2 };
  // No balance on screen: fly to the top corner where the home screen shows it.
  const target = burst.target ?? { x: width - 70, y: 40 };
  const [flyers] = useState(() => Array.from({ length: FLYERS }, (_, i) => {
    const angle = (i / FLYERS) * Math.PI * 2;
    return { pos: new Animated.ValueXY({ x: 0, y: 0 }), fade: new Animated.Value(0), spread: { x: Math.cos(angle) * 70, y: Math.sin(angle) * 70 } };
  }));
  const [label] = useState(() => new Animated.Value(0));

  useEffect(() => {
    const dx = target.x - center.x;
    const dy = target.y - center.y;
    let landed = false;
    const land = () => { if (!landed) { landed = true; rewardCue(); } };
    Animated.sequence([
      Animated.spring(label, { toValue: 1, friction: 5, useNativeDriver: true }),
      Animated.delay(700),
      Animated.timing(label, { toValue: 2, duration: 300, useNativeDriver: true }),
    ]).start();
    Animated.stagger(60, flyers.map(f => Animated.sequence([
      Animated.parallel([
        Animated.timing(f.fade, { toValue: 1, duration: 120, useNativeDriver: true }),
        Animated.timing(f.pos, { toValue: f.spread, duration: 260, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      ]),
      Animated.delay(250),
      Animated.timing(f.pos, { toValue: { x: dx, y: dy }, duration: 550, easing: Easing.in(Easing.cubic), useNativeDriver: true }),
      Animated.timing(f.fade, { toValue: 0, duration: 80, useNativeDriver: true }),
    ]))).start(onDone);
    // The first icon lands after ~1.2s: that's when the clink plays.
    const t = setTimeout(land, 1150);
    return () => clearTimeout(t);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Animated.View style={[styles.labelWrap, { top: center.y - 90, opacity: label.interpolate({ inputRange: [0, 0.3, 1, 2], outputRange: [0, 1, 1, 0] }),
        transform: [
          { scale: label.interpolate({ inputRange: [0, 1, 2], outputRange: [0.4, 1, 1.1] }) },
          { translateY: label.interpolate({ inputRange: [0, 1, 2], outputRange: [20, 0, -30] }) },
        ] }]}>
        <Text style={styles.label}>{`+${burst.amount} ${ICON[burst.kind]}`}</Text>
      </Animated.View>
      {flyers.map((f, i) => (
        <Animated.Text
          key={i}
          style={[styles.flyer, { left: center.x - ICON_SIZE / 2, top: center.y - ICON_SIZE / 2, opacity: f.fade, transform: f.pos.getTranslateTransform() }]}
        >
          {ICON[burst.kind]}
        </Animated.Text>
      ))}
    </View>
  );
}

// Mount once, at the root, above every screen.
export function RewardBurstHost() {
  const [bursts, setBursts] = useState<Burst[]>([]);
  useEffect(() => {
    listener = b => setBursts(list => [...list, b]);
    return () => { listener = null; };
  }, []);
  return (
    <>
      {bursts.map(b => (
        <BurstView key={b.id} burst={b} onDone={() => setBursts(list => list.filter(x => x.id !== b.id))} />
      ))}
    </>
  );
}

const styles = StyleSheet.create({
  labelWrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  label: {
    fontFamily: fonts.black, fontSize: 40, color: colors.goldLight, overflow: 'hidden',
    paddingHorizontal: 22, paddingVertical: 6, borderRadius: 999, borderWidth: 2, borderColor: colors.goldBorder,
    backgroundColor: 'rgba(8,16,48,0.92)',
    textShadowColor: 'rgba(0,0,0,0.6)', textShadowOffset: { width: 0, height: 2 }, textShadowRadius: 8,
  },
  flyer: { position: 'absolute', fontSize: ICON_SIZE, width: ICON_SIZE + 8, textAlign: 'center' },
});
