import { StyleSheet, Text, View } from 'react-native';
import { colors, fonts } from '@/theme';
import { strings } from '@/strings/he';

export default function Home() {
  return (
    <View style={styles.center}>
      <Text style={styles.logo}>{strings.appName}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  logo: { fontFamily: fonts.black, fontSize: 36, color: colors.goldLight },
});
