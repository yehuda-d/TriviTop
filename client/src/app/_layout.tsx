import { Heebo_400Regular, Heebo_700Bold, Heebo_900Black, useFonts } from '@expo-google-fonts/heebo';
import { LinearGradient } from 'expo-linear-gradient';
import { DarkTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { colors } from '@/theme';
import { useWorldGradient } from '@/worldTheme';
import { recoverPurchases } from '@/store/iap';

SplashScreen.preventAutoHideAsync();

// The navigator paints its own background; make it transparent so the gradient shows through.
const theme = {
  ...DarkTheme,
  colors: { ...DarkTheme.colors, background: 'transparent', card: colors.bgTop, primary: colors.goldDark, text: colors.goldLight },
};

export default function RootLayout() {
  const [loaded] = useFonts({ Heebo_400Regular, Heebo_700Bold, Heebo_900Black });
  const gradient = useWorldGradient();

  useEffect(() => {
    if (loaded) SplashScreen.hideAsync();
  }, [loaded]);

  useEffect(() => {
    if (Platform.OS === 'web') document.documentElement.dir = 'rtl';
    // Recover unfinished purchases / restore "no ads"; harmless if the store is unavailable.
    recoverPurchases().catch(() => {});
  }, []);

  if (!loaded) return null;

  return (
    <ThemeProvider value={theme}>
      <View style={styles.root}>
        <LinearGradient colors={gradient} style={StyleSheet.absoluteFill} />
        <StatusBar style="light" />
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: 'transparent' }, animation: 'fade' }} />
      </View>
    </ThemeProvider>
  );
}

const styles = StyleSheet.create({
  // direction: 'rtl' keeps native layout right-to-left in Expo Go too, where the
  // expo-localization forcesRTL build setting may not apply. Web uses <html dir="rtl"> instead.
  root: { flex: 1, backgroundColor: colors.bgBottom, ...(Platform.OS === 'web' ? null : { direction: 'rtl' as const }) },
});
