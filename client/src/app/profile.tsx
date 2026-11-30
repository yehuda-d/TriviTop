import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ApiError, api } from '@/api/client';
import type { User } from '@/api/types';
import { AVATARS } from '@/avatars';
import { ErrorRetry } from '@/components/ErrorRetry';
import { GoldButton } from '@/components/GoldButton';
import { ScreenHeader } from '@/components/ScreenHeader';
import { strings } from '@/strings/he';
import { router } from 'expo-router';
import type { OtherProfile } from '@/api/economy';
import { getGoogleIdToken } from '@/auth/google';
import { linkGoogleAccount } from '@/auth/googleFlow';
import { GoogleConflictModal } from '@/components/GoogleConflictModal';
import { colors, fonts, radius } from '@/theme';

export default function Profile() {
  const insets = useSafeAreaInsets();
  const [me, setMe] = useState<User | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [nickname, setNickname] = useState('');
  const [avatar, setAvatar] = useState('');
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [conflict, setConflict] = useState<OtherProfile | null>(null);
  const conflictResolver = useRef<((k: 'current' | 'other' | 'cancel') => void) | null>(null);

  const signInGoogle = async () => {
    setStatus(null);
    try {
      const r = await linkGoogleAccount({
        getIdToken: getGoogleIdToken,
        choose: (other) => new Promise((resolve) => { conflictResolver.current = resolve; setConflict(other); }),
      });
      if (!r) return;
      if (r.kind === 'switched') { router.replace('/'); return; }
      setMe({ ...r.user, linked: true });
    } catch (e) {
      setStatus({ ok: false, text: e instanceof ApiError ? e.userMessage : strings.errorGeneric });
    }
  };
  const onConflictChoice = (keep: 'current' | 'other' | 'cancel') => {
    setConflict(null);
    conflictResolver.current?.(keep);
    conflictResolver.current = null;
  };

  const fetchMe = () => {
    api.getMe()
      .then(u => { setMe(u); setNickname(u.nickname); setAvatar(u.avatar); })
      .catch(e => setLoadError(e instanceof ApiError ? e.userMessage : strings.errorGeneric));
  };
  useEffect(() => { fetchMe(); }, []);
  const retry = () => { setLoadError(null); fetchMe(); };

  const save = async () => {
    setBusy(true);
    setStatus(null);
    try {
      const u = await api.updateMe({ nickname: nickname.trim(), avatar });
      setMe(u);
      setStatus({ ok: true, text: strings.saved });
    } catch (e) {
      const text = e instanceof ApiError && e.status === 400 ? strings.nicknameInvalid
        : e instanceof ApiError ? e.userMessage : strings.errorGeneric;
      setStatus({ ok: false, text });
    } finally {
      setBusy(false);
    }
  };

  if (loadError) return <ErrorRetry message={loadError} onRetry={retry} />;
  if (!me) return <View style={styles.center}><ActivityIndicator color={colors.goldBorder} size="large" /></View>;

  return (
    <ScrollView contentContainerStyle={[styles.screen, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 16 }]}>
      <ScreenHeader title={strings.profile} />
      <Text style={styles.bigAvatar}>{avatar}</Text>
      <View style={styles.stats}>
        <Text style={styles.stat}>{`💎 ${me.diamonds} ${strings.diamonds}`}</Text>
        <Text style={styles.stat}>{`🪙 ${me.coins ?? 0} ${strings.coins}`}</Text>
        <Text style={styles.stat}>{`⭐ ${me.xp} ${strings.xp}`}</Text>
      </View>
      <Text style={styles.label}>{strings.nickname}</Text>
      <TextInput
        value={nickname}
        onChangeText={setNickname}
        maxLength={16}
        style={styles.input}
        placeholderTextColor={colors.textMuted}
      />
      <Text style={styles.label}>{strings.avatar}</Text>
      <View style={styles.grid}>
        {AVATARS.map(a => (
          <Pressable key={a} onPress={() => setAvatar(a)} style={[styles.avatarCell, a === avatar && styles.selected]}>
            <Text style={styles.avatarText}>{a}</Text>
          </Pressable>
        ))}
      </View>
      {status ? <Text style={[styles.status, { color: status.ok ? colors.success : colors.error }]}>{status.text}</Text> : null}
      <GoldButton title={strings.save} onPress={save} disabled={busy} />
      {me.linked ? (
        <Text style={styles.linked}>{strings.googleLinked}</Text>
      ) : (
        <GoldButton variant="outline" title={`G  ${strings.googleSignIn}`} onPress={signInGoogle} />
      )}
      <GoogleConflictModal current={me} other={conflict} onChoose={onConflictChoice} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flexGrow: 1, paddingHorizontal: 16, gap: 12 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  bigAvatar: { fontSize: 72, textAlign: 'center' },
  stats: { flexDirection: 'row', justifyContent: 'center', gap: 20 },
  stat: { fontFamily: fonts.bold, fontSize: 16, color: colors.goldLight },
  label: { fontFamily: fonts.bold, fontSize: 16, color: colors.textMuted },
  input: {
    fontFamily: fonts.bold, fontSize: 18, color: colors.white, textAlign: 'right',
    borderWidth: 1, borderColor: 'rgba(251,191,36,0.4)', borderRadius: radius.md, paddingHorizontal: 14, paddingVertical: 12,
    backgroundColor: 'rgba(30,58,138,0.45)',
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' },
  avatarCell: {
    width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center',
    borderWidth: 1, borderColor: 'rgba(251,191,36,0.3)', backgroundColor: 'rgba(30,58,138,0.45)',
  },
  selected: { borderColor: colors.goldLight, borderWidth: 2, backgroundColor: 'rgba(245,158,11,0.25)' },
  avatarText: { fontSize: 28 },
  status: { fontFamily: fonts.bold, textAlign: 'center' },
  linked: { fontFamily: fonts.bold, fontSize: 15, color: colors.success, textAlign: 'center' },
});
