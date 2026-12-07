import { useState } from 'react';
import { StyleSheet, Switch, Text, View } from 'react-native';
import { enableNotifications } from '@/notifications';
import { setSetting, useSettings, type Settings } from '@/settings';
import { strings } from '@/strings/he';
import { colors, fonts, radius } from '@/theme';

const ROWS: { key: keyof Settings; label: string }[] = [
  { key: 'sound', label: strings.settingSound },
  { key: 'music', label: strings.settingMusic },
  { key: 'haptics', label: strings.settingHaptics },
  { key: 'notifications', label: strings.settingNotifications },
];

export function SettingsPanel() {
  const settings = useSettings();
  const [blocked, setBlocked] = useState(false);

  const toggle = async (key: keyof Settings, value: boolean) => {
    setBlocked(false);
    if (key === 'notifications' && value) {
      // The phone may block notifications for the app; then the switch stays off.
      if (!(await enableNotifications())) { setBlocked(true); return; }
    }
    setSetting(key, value);
  };

  return (
    <View style={styles.card}>
      <Text style={styles.title}>{`⚙️ ${strings.settingsTitle}`}</Text>
      {ROWS.map(r => (
        <View key={r.key} style={styles.row}>
          <Text style={styles.label}>{r.label}</Text>
          <Switch
            value={settings[r.key]}
            onValueChange={v => toggle(r.key, v)}
            trackColor={{ true: colors.goldDark, false: 'rgba(255,255,255,0.2)' }}
            thumbColor={colors.goldLight}
          />
        </View>
      ))}
      {blocked ? <Text style={styles.note}>{strings.notificationsBlocked}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: 4, padding: 14, borderRadius: radius.md, borderWidth: 1, borderColor: 'rgba(251,191,36,0.3)',
    backgroundColor: 'rgba(30,58,138,0.45)', marginTop: 8,
  },
  title: { fontFamily: fonts.black, fontSize: 18, color: colors.goldLight, marginBottom: 4 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  label: { fontFamily: fonts.bold, fontSize: 16, color: colors.white },
  note: { fontFamily: fonts.regular, fontSize: 13, color: colors.error, textAlign: 'center' },
});
