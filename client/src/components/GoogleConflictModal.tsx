import { Modal, StyleSheet, Text, View } from 'react-native';
import type { OtherProfile } from '@/api/economy';
import { strings } from '@/strings/he';
import { colors, fonts, radius } from '@/theme';
import { GoldButton } from './GoldButton';

type Profile = { nickname: string; avatar: string; diamonds: number; xp: number };
type Props = { current: Profile | null; other: OtherProfile | null; onChoose: (keep: 'current' | 'other' | 'cancel') => void };

function ProfileCard({ p, label }: { p: Profile; label: string }) {
  return (
    <View style={styles.profile}>
      <Text style={styles.label}>{label}</Text>
      <Text style={styles.avatar}>{p.avatar}</Text>
      <Text style={styles.name}>{p.nickname}</Text>
      <Text style={styles.stat}>{`💎 ${p.diamonds}  ⭐ ${p.xp}`}</Text>
    </View>
  );
}

export function GoogleConflictModal({ current, other, onChoose }: Props) {
  return (
    <Modal visible={!!other} transparent animationType="fade" onRequestClose={() => onChoose('cancel')}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <Text style={styles.title}>{strings.googleConflictTitle}</Text>
          <View style={styles.row}>
            {current ? <ProfileCard p={current} label={strings.thisDevice} /> : null}
            {other ? <ProfileCard p={other} label={strings.savedProfile} /> : null}
          </View>
          <GoldButton title={strings.switchToSaved} onPress={() => onChoose('other')} />
          <GoldButton variant="outline" title={strings.keepCurrent} onPress={() => onChoose('current')} />
          <GoldButton variant="outline" title={strings.cancel} onPress={() => onChoose('cancel')} />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', alignItems: 'center', justifyContent: 'center', padding: 20 },
  card: { width: '100%', maxWidth: 400, gap: 12, padding: 20, borderRadius: radius.lg, backgroundColor: colors.bgTop, borderWidth: 1, borderColor: colors.goldBorder },
  title: { fontFamily: fonts.black, fontSize: 20, color: colors.goldLight, textAlign: 'center' },
  row: { flexDirection: 'row', gap: 10 },
  profile: { flex: 1, alignItems: 'center', gap: 4, padding: 12, borderRadius: radius.md, backgroundColor: 'rgba(30,58,138,0.5)' },
  label: { fontFamily: fonts.bold, fontSize: 12, color: colors.textMuted },
  avatar: { fontSize: 36 },
  name: { fontFamily: fonts.bold, fontSize: 16, color: colors.white },
  stat: { fontFamily: fonts.regular, fontSize: 13, color: colors.goldLight },
});
