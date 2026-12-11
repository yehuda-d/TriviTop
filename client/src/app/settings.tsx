import { useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { API_URL } from '@/api/http';
import { FeedbackModal } from '@/components/FeedbackModal';
import { GoldButton } from '@/components/GoldButton';
import { ScreenHeader } from '@/components/ScreenHeader';
import { SettingsPanel } from '@/components/SettingsPanel';
import { strings } from '@/strings/he';
import { colors, fonts } from '@/theme';

// Sound, music, vibration and notification switches, plus feedback and the privacy policy.
export default function SettingsScreen() {
  const insets = useSafeAreaInsets();
  const [feedbackOpen, setFeedbackOpen] = useState(false);

  return (
    <ScrollView contentContainerStyle={[styles.screen, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 16 }]}>
      <ScreenHeader title={`⚙️ ${strings.settingsTitle}`} />
      <SettingsPanel />
      <GoldButton variant="outline" title={strings.feedbackButton} onPress={() => setFeedbackOpen(true)} />
      <Pressable onPress={() => Linking.openURL(`${API_URL}/privacy`)} style={styles.link}>
        <Text style={styles.linkText}>{strings.privacyPolicy}</Text>
      </Pressable>
      <FeedbackModal visible={feedbackOpen} onClose={() => setFeedbackOpen(false)} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flexGrow: 1, paddingHorizontal: 16, gap: 14 },
  link: { alignItems: 'center', marginTop: 12 },
  linkText: { fontFamily: fonts.bold, fontSize: 14, color: colors.textMuted, textDecorationLine: 'underline' },
});
