import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ApiError, api } from '@/api/client';
import type { PathLevel, PathResponse } from '@/api/types';
import { ErrorRetry } from '@/components/ErrorRetry';
import { GoldButton } from '@/components/GoldButton';
import { PathMap } from '@/components/PathMap';
import { ScreenHeader } from '@/components/ScreenHeader';
import { startQuizAndGo } from '@/quiz/startQuiz';
import { strings } from '@/strings/he';
import { setWorld } from '@/worldTheme';
import { colors, fonts } from '@/theme';

const messageOf = (e: unknown) => (e instanceof ApiError ? e.userMessage : strings.errorGeneric);

// The level tree: tap any open level, or continue from the current one.
export default function PathScreen() {
  const insets = useSafeAreaInsets();
  const [path, setPath] = useState<PathResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);

  const load = useCallback(() => {
    setError(null);
    api.getPath().then(setPath).catch(e => setError(messageOf(e)));
  }, []);
  // Coming back from a level: stars and the current level changed.
  useFocusEffect(load);

  // The background follows the world the player is in now.
  useEffect(() => {
    const at = path?.levels.find(l => l.id === path.currentLevelId);
    if (at) setWorld(at.world);
  }, [path]);

  const play = async (level: PathLevel) => {
    if (starting) return;
    setStarting(true);
    setNotice(null);
    try {
      await startQuizAndGo({ mode: 'path', levelId: level.id });
    } catch (e) {
      setNotice(messageOf(e));
    } finally {
      setStarting(false);
    }
  };

  if (error && !path) return <ErrorRetry message={error} onRetry={load} />;

  const current = path ? path.levels.find(l => l.id === path.currentLevelId) ?? path.levels[0] : null;

  return (
    <View style={[styles.screen, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 12 }]}>
      <View style={styles.header}><ScreenHeader title={strings.pathTitle} /></View>
      {!path || !current ? (
        <View style={styles.center}><ActivityIndicator color={colors.goldBorder} size="large" /></View>
      ) : (
        <>
          <View style={styles.map}>
            <PathMap levels={path.levels} currentLevelId={path.currentLevelId} onPressLevel={play} />
          </View>
          <View style={styles.actions}>
            {notice ? <Text style={styles.notice}>{notice}</Text> : null}
            <GoldButton
              title={`▶ ${strings.continue} · ${strings.level} ${(current.world - 1) * 20 + current.idx} · ${current.topic ? current.topic.name : strings.mix}`}
              onPress={() => play(current)}
              disabled={starting}
            />
          </View>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: { paddingHorizontal: 16, paddingBottom: 8 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  map: { flex: 1 },
  actions: { paddingHorizontal: 16, gap: 10 },
  notice: { fontFamily: fonts.bold, color: colors.error, textAlign: 'center' },
});
