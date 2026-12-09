import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Linking, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ApiError, api } from '@/api/client';
import type { User } from '@/api/types';
import { AVATAR_LIST } from '@/avatars';
import { AvatarBadge } from '@/components/AvatarBadge';
import { ErrorRetry } from '@/components/ErrorRetry';
import { GoldButton } from '@/components/GoldButton';
import { ScreenHeader } from '@/components/ScreenHeader';
import { strings } from '@/strings/he';
import { router } from 'expo-router';
import type { OtherProfile } from '@/api/economy';
import { getGoogleIdToken, signOutGoogle } from '@/auth/google';
import { clearToken } from '@/api/session';
import { API_URL } from '@/api/http';
import { linkGoogleAccount } from '@/auth/googleFlow';
import { GoogleConflictModal } from '@/components/GoogleConflictModal';
import { FeedbackModal } from '@/components/FeedbackModal';
import { SettingsPanel } from '@/components/SettingsPanel';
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
  const [feedbackOpen, setFeedbackOpen] = useState(false);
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
      // Show the reason so a failed sign-in can be diagnosed (e.g. code 10 = app signature not registered).
      const code = e instanceof ApiError ? (e.code ?? String(e.status)) : String((e as { code?: unknown })?.code ?? 'unknown');
      setStatus({ ok: false, text: strings.googleSignInFailed(code) });
    }
  };
  const onConflictChoice = (keep: 'current' | 'other' | 'cancel') => {
    setConflict(null);
    conflictResolver.current?.(keep);
    conflictResolver.current = null;
  };

  const deleteAccount = async () => {
    setBusy(true);
    try {
      await api.deleteMe();
      await clearToken();
      await signOutGoogle();
      router.replace('/');
    } catch (e) {
      setStatus({ ok: false, text: e instanceof ApiError ? e.userMessage : strings.errorGeneric });
      setBusy(false);
    }
  };
  // Two confirmations: deleting is final.
  const askDelete = () => {
    Alert.alert(strings.deleteAccountTitle, strings.deleteAccountBody, [
      { text: strings.cancel, style: 'cancel' },
      {
        text: strings.deleteAccount, style: 'destructive', onPress: () => Alert.alert(
          strings.deleteAccountConfirmTitle, strings.deleteAccountConfirmBody, [
            { text: strings.cancel, style: 'cancel' },
            { text: strings.deleteAccountYes, style: 'destructive', onPress: deleteAccount },
          ]),
      },
    ]);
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
      <View style={styles.bigAvatar}><AvatarBadge avatar={avatar} size={110} /></View>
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
      <Text style={styles.unlockNote}>{strings.avatarsUnlockNote}</Text>
      <View style={styles.grid}>
        {AVATAR_LIST.map(a => {
          // Locked until the player has enough points; the current avatar always stays selectable.
          const locked = me.xp < a.xp && a.emoji !== me.avatar;
          return (
            <Pressable key={a.emoji} disabled={locked} onPress={() => setAvatar(a.emoji)} style={[styles.avatarCell, a.emoji === avatar && styles.selected]}>
              <AvatarBadge avatar={a.emoji} size={54} dim={locked} />
              {locked ? <Text style={styles.lock}>{`🔒 ${a.xp}`}</Text> : null}
            </Pressable>
          );
        })}
      </View>
      {status ? <Text style={[styles.status, { color: status.ok ? colors.success : colors.error }]}>{status.text}</Text> : null}
      <GoldButton title={strings.save} onPress={save} disabled={busy} />
      {me.linked ? (
        <Text style={styles.linked}>{strings.googleLinked}</Text>
      ) : (
        <>
          <Text style={styles.note}>{strings.googleSignInNote}</Text>
          <GoldButton variant="outline" title={strings.googleSignIn} onPress={signInGoogle} />
        </>
      )}
      <SettingsPanel />
      <GoldButton variant="outline" title={strings.feedbackButton} onPress={() => setFeedbackOpen(true)} />
      <View style={styles.footer}>
        <Pressable onPress={() => Linking.openURL(`${API_URL}/privacy`)}>
          <Text style={styles.footerLink}>{strings.privacyPolicy}</Text>
        </Pressable>
        <Pressable onPress={askDelete} disabled={busy}>
          <Text style={[styles.footerLink, styles.danger]}>{strings.deleteAccount}</Text>
        </Pressable>
      </View>
      <GoogleConflictModal current={me} other={conflict} onChoose={onConflictChoice} />
      <FeedbackModal visible={feedbackOpen} onClose={() => setFeedbackOpen(false)} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flexGrow: 1, paddingHorizontal: 16, gap: 12 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  bigAvatar: { alignItems: 'center' },
  stats: { flexDirection: 'row', justifyContent: 'center', gap: 20 },
  stat: { fontFamily: fonts.bold, fontSize: 16, color: colors.goldLight },
  label: { fontFamily: fonts.bold, fontSize: 16, color: colors.textMuted },
  input: {
    fontFamily: fonts.bold, fontSize: 18, color: colors.white, textAlign: 'right',
    borderWidth: 1, borderColor: 'rgba(251,191,36,0.4)', borderRadius: radius.md, paddingHorizontal: 14, paddingVertical: 12,
    backgroundColor: 'rgba(30,58,138,0.45)',
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' },
  avatarCell: { width: 64, alignItems: 'center', paddingVertical: 4, borderRadius: radius.md, borderWidth: 2, borderColor: 'transparent' },
  selected: { borderColor: colors.goldLight, backgroundColor: 'rgba(245,158,11,0.2)' },
  unlockNote: { fontFamily: fonts.regular, fontSize: 13, color: colors.textMuted },
  lock: { fontFamily: fonts.bold, fontSize: 11, color: colors.textMuted, marginTop: 2 },
  status: { fontFamily: fonts.bold, textAlign: 'center' },
  footer: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 24, paddingHorizontal: 4 },
  footerLink: { fontFamily: fonts.bold, fontSize: 14, color: colors.textMuted, textDecorationLine: 'underline' },
  danger: { color: colors.error },
  note: { fontFamily: fonts.bold, fontSize: 15, color: colors.textMuted, textAlign: 'center', marginTop: 8 },
  linked: { fontFamily: fonts.bold, fontSize: 15, color: colors.success, textAlign: 'center' },
});
