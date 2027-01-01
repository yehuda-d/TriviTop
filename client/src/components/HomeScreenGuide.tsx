import { useEffect, useState } from 'react';
import { Image, Modal, StyleSheet, Text, View } from 'react-native';
import { api } from '@/api/client';
import { strings } from '@/strings/he';
import { colors, fonts, radius } from '@/theme';
import {
  HOMEGUIDE_KEY, SIGNIN_KEY, isIosSafari, readTime, session, shouldNudgeSignIn, shouldShowHomeGuide, writeTime,
} from '@/web/nudges';
import { GoldButton } from './GoldButton';

type WebNavigator = { userAgent?: string; maxTouchPoints?: number; standalone?: boolean };

function isStandalone() {
  const nav = (globalThis as { navigator?: WebNavigator }).navigator;
  const mm = (globalThis as { matchMedia?: (q: string) => { matches: boolean } }).matchMedia;
  return nav?.standalone === true || !!mm?.('(display-mode: standalone)').matches;
}

// Web only: on iPhone Safari, shows how to add the game to the home screen, where it opens full
// screen and Safari keeps its data. Checked once at start-up; gives way to a due sign-in nudge.
export function HomeScreenGuide() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const nav = (globalThis as { navigator?: WebNavigator }).navigator;
    const now = Date.now();
    const show = shouldShowHomeGuide({
      iosSafari: isIosSafari(nav?.userAgent ?? '', nav?.maxTouchPoints ?? 0),
      standalone: isStandalone(),
      dismissedAt: readTime(HOMEGUIDE_KEY),
      now,
    });
    if (!show) return;
    let cancelled = false;
    api.getMe()
      .then((user) => {
        const nudgeDue = shouldNudgeSignIn({ linked: !!user.linked, lastShownAt: readTime(SIGNIN_KEY), now });
        if (cancelled || nudgeDue || session.nudgeShown) return;
        session.guideShown = true;
        setVisible(true);
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, []);

  const dismiss = () => {
    writeTime(HOMEGUIDE_KEY, Date.now());
    setVisible(false);
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={dismiss}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <Text style={styles.title}>{strings.homeGuideTitle}</Text>
          <View style={styles.stepRow}>
            <Text style={styles.step}>{strings.homeGuideStep1}</Text>
            <Image source={require('../../assets/images/a2hs-share.png')} style={styles.icon} accessibilityIgnoresInvertColors />
          </View>
          <Text style={styles.step}>{strings.homeGuideStep2}</Text>
          <Text style={styles.step}>{strings.homeGuideStep3}</Text>
          <GoldButton title={strings.gotIt} onPress={dismiss} />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', alignItems: 'center', justifyContent: 'center', padding: 20 },
  card: {
    width: '100%', maxWidth: 380, gap: 12, padding: 20, borderRadius: radius.lg, borderWidth: 2,
    borderColor: colors.goldBorder, backgroundColor: colors.bgTop,
  },
  title: { fontFamily: fonts.black, fontSize: 21, color: colors.goldLight, textAlign: 'center', marginBottom: 4 },
  stepRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  step: { fontFamily: fonts.bold, fontSize: 17, color: colors.text, textAlign: 'right' },
  icon: { width: 26, height: 26 },
});
