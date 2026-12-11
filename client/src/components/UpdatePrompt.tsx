import * as Application from 'expo-application';
import { useEffect, useState } from 'react';
import { Linking, Modal, Platform, StyleSheet, Text, View } from 'react-native';
import { api, type AppVersion } from '@/api/client';
import { strings } from '@/strings/he';
import { colors, fonts, radius } from '@/theme';
import { GoldButton } from './GoldButton';

// This app's Android versionCode (null on web and in dev clients without one).
export const currentBuild = (): number | null => {
  const n = Number(Application.nativeBuildVersion);
  return Number.isInteger(n) && n > 0 ? n : null;
};

// Pure: offer the update only when the store has a newer build than the one running.
export const needsUpdate = (latest: number | undefined, build: number | null) =>
  build !== null && typeof latest === 'number' && latest > build;

// Once per app launch: if Google Play has a newer build, ask the player to update.
export function UpdatePrompt() {
  const [info, setInfo] = useState<AppVersion | null>(null);

  useEffect(() => {
    if (Platform.OS === 'web') return;
    api.appVersion()
      .then(v => { if (needsUpdate(v.latest, currentBuild())) setInfo(v); })
      .catch(() => {});
  }, []);

  const update = () => {
    if (!info) return;
    setInfo(null);
    Linking.openURL(info.storeUrl).catch(() => {});
  };

  return (
    <Modal visible={!!info} transparent animationType="fade" onRequestClose={() => setInfo(null)}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <Text style={styles.icon}>🎉</Text>
          <Text style={styles.title}>{strings.updateTitle}</Text>
          {info ? <Text style={styles.body}>{info.message}</Text> : null}
          <GoldButton title={strings.updateNow} onPress={update} />
          <GoldButton variant="outline" title={strings.updateLater} onPress={() => setInfo(null)} />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  card: {
    width: '100%', maxWidth: 380, gap: 12, padding: 22, borderRadius: radius.lg, alignItems: 'stretch',
    backgroundColor: colors.bgTop, borderWidth: 1, borderColor: colors.goldBorder,
  },
  icon: { fontSize: 52, textAlign: 'center' },
  title: { fontFamily: fonts.black, fontSize: 24, color: colors.goldLight, textAlign: 'center' },
  body: { fontFamily: fonts.bold, fontSize: 17, color: colors.text, textAlign: 'center' },
});
