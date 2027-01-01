import { Heebo_400Regular, Heebo_700Bold, Heebo_900Black, useFonts } from '@expo-google-fonts/heebo';
import * as Sentry from '@sentry/react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { DarkTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { colors } from '@/theme';
import { useWorldGradient } from '@/worldTheme';
import { recoverPurchases } from '@/store/iap';
import { setupNotifications } from '@/notifications';
import { markFirstSeen } from '@/review';
import { startAudio } from '@/sound/sound';
import { UpdatePrompt } from '@/components/UpdatePrompt';
import { RewardBurstHost } from '@/components/RewardBurst';
import { SignInNudge } from '@/components/SignInNudge';
import { HomeScreenGuide } from '@/components/HomeScreenGuide';
import { DialogHost } from '@/components/DialogHost';

SplashScreen.preventAutoHideAsync();

// Crash reports (including native crashes on startup), traces and logs. Off when no DSN is set,
// and off in development so local testing never shows up in the reports.
const SENTRY_DSN = process.env.EXPO_PUBLIC_SENTRY_DSN;
Sentry.init({
  dsn: SENTRY_DSN,
  enabled: !!SENTRY_DSN && !__DEV__,
  environment: 'production',
  // Players are anonymous: no IP address or other personal data.
  sendDefaultPii: false,
  // A sample of real players.
  tracesSampleRate: 0.1,
  enableLogs: true,
});

// The navigator paints its own background; make it transparent so the gradient shows through.
const theme = {
  ...DarkTheme,
  colors: { ...DarkTheme.colors, background: 'transparent', card: colors.bgTop, primary: colors.goldDark, text: colors.goldLight },
};

function RootLayout() {
  const [loaded] = useFonts({ Heebo_400Regular, Heebo_700Bold, Heebo_900Black });
  const gradient = useWorldGradient();

  useEffect(() => {
    if (loaded) SplashScreen.hideAsync();
  }, [loaded]);

  useEffect(() => {
    if (Platform.OS === 'web') {
      document.documentElement.dir = 'rtl';
      document.body.style.backgroundColor = '#0a1638';
    }
    // Recover unfinished purchases / restore "no ads"; harmless if the store is unavailable.
    recoverPurchases().catch(() => {});
    startAudio();
    setupNotifications();
    markFirstSeen();
  }, []);

  if (!loaded) return null;

  return (
    <ThemeProvider value={theme}>
      <View style={styles.root}>
        <LinearGradient colors={gradient} style={StyleSheet.absoluteFill} />
        <StatusBar style="light" />
        <View style={styles.column}>
          <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: 'transparent' }, animation: 'fade' }} />
          <UpdatePrompt />
          <RewardBurstHost />
          {Platform.OS === 'web' ? <SignInNudge /> : null}
          {Platform.OS === 'web' ? <HomeScreenGuide /> : null}
          {Platform.OS === 'web' ? <DialogHost /> : null}
        </View>
      </View>
    </ThemeProvider>
  );
}

const styles = StyleSheet.create({
  // direction: 'rtl' keeps native layout right-to-left in Expo Go too, where the
  // expo-localization forcesRTL build setting may not apply. Web uses <html dir="rtl"> instead.
  root: { flex: 1, backgroundColor: colors.bgBottom, ...(Platform.OS === 'web' ? null : { direction: 'rtl' as const }) },
  // On a desktop browser the game keeps a phone-like column in the middle; the gradient behind it
  // still fills the whole window. On phones the column is simply full width.
  column: Platform.OS === 'web' ? { flex: 1, width: '100%', maxWidth: 700, alignSelf: 'center' } : { flex: 1 },
});

export default Sentry.wrap(RootLayout);
