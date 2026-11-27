import { Heebo_400Regular, Heebo_700Bold, Heebo_900Black, useFonts } from '@expo-google-fonts/heebo';
import { LinearGradient } from 'expo-linear-gradient';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { bgGradient } from '@/theme';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [loaded] = useFonts({ Heebo_400Regular, Heebo_700Bold, Heebo_900Black });

  useEffect(() => {
    if (loaded) SplashScreen.hideAsync();
  }, [loaded]);

  if (!loaded) return null;

  return (
    // direction: 'rtl' keeps the layout right-to-left in Expo Go too, where the
    // expo-localization forcesRTL build setting may not apply.
    <View style={styles.root}>
      <LinearGradient colors={bgGradient} style={StyleSheet.absoluteFill} />
      <StatusBar style="light" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: 'transparent' }, animation: 'fade' }} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, direction: 'rtl' },
});
