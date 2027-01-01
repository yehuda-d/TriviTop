import { router, usePathname } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Modal, StyleSheet, Text, View } from 'react-native';
import { ApiError, api } from '@/api/client';
import type { OtherProfile } from '@/api/economy';
import type { User } from '@/api/types';
import { getGoogleIdToken } from '@/auth/google';
import { linkGoogleAccount } from '@/auth/googleFlow';
import { strings } from '@/strings/he';
import { colors, fonts, radius } from '@/theme';
import { SIGNIN_KEY, isBusyScreen, onSignInNudge, readTime, session, shouldNudgeSignIn, writeTime } from '@/web/nudges';
import { GoldButton } from './GoldButton';
import { GoogleConflictModal } from './GoogleConflictModal';

// Let the result or reward animation play before asking.
const SHOW_DELAY_MS = 1200;

// Web only: suggests signing in with Google at a good moment, at most once a day (see web/nudges.ts).
export function SignInNudge() {
  const [me, setMe] = useState<User | null>(null);
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [conflict, setConflict] = useState<OtherProfile | null>(null);
  const conflictResolver = useRef<((k: 'current' | 'other' | 'cancel') => void) | null>(null);
  const checking = useRef(false);
  // Due but not shown yet: waits for the delay and for a screen without a running question.
  const [pending, setPending] = useState(false);
  const pathname = usePathname();

  useEffect(() => {
    if (!pending || isBusyScreen(pathname)) return;
    // Leaving this screen before the delay clears the timer, and the effect runs again for the next one.
    const t = setTimeout(() => {
      setPending(false);
      setVisible(true);
    }, SHOW_DELAY_MS);
    return () => clearTimeout(t);
  }, [pending, pathname]);

  useEffect(() => onSignInNudge(async () => {
    if (checking.current || session.nudgeShown || session.guideShown) return;
    checking.current = true;
    try {
      const user = await api.getMe();
      if (!shouldNudgeSignIn({ linked: !!user.linked, lastShownAt: readTime(SIGNIN_KEY), now: Date.now() })) return;
      session.nudgeShown = true;
      writeTime(SIGNIN_KEY, Date.now());
      setMe(user);
      setPending(true);
    } catch {
      // offline or signed out: try again at the next moment
    } finally {
      checking.current = false;
    }
  }), []);

  const signIn = async () => {
    setBusy(true);
    setError(null);
    try {
      const r = await linkGoogleAccount({
        getIdToken: getGoogleIdToken,
        choose: (other) => new Promise((resolve) => { conflictResolver.current = resolve; setConflict(other); }),
      });
      if (!r) return;
      setVisible(false);
      if (r.kind === 'switched') router.replace('/');
    } catch (e) {
      const code = e instanceof ApiError ? (e.code ?? String(e.status)) : String((e as { message?: unknown })?.message ?? 'unknown');
      setError(strings.googleSignInFailed(code));
    } finally {
      setBusy(false);
    }
  };

  const onConflictChoice = (keep: 'current' | 'other' | 'cancel') => {
    setConflict(null);
    conflictResolver.current?.(keep);
    conflictResolver.current = null;
  };

  return (
    <>
      <Modal visible={visible && !conflict} transparent animationType="fade" onRequestClose={() => setVisible(false)}>
        <View style={styles.backdrop}>
          <View style={styles.card}>
            <Text style={styles.title}>{strings.signInNudgeTitle}</Text>
            <Text style={styles.body}>{strings.signInNudgeBody}</Text>
            {error ? <Text style={styles.error}>{error}</Text> : null}
            <GoldButton title={strings.signInNudgeGoogle} onPress={signIn} disabled={busy} />
            <GoldButton variant="outline" title={strings.later} onPress={() => setVisible(false)} disabled={busy} />
          </View>
        </View>
      </Modal>
      <GoogleConflictModal current={me} other={conflict} onChoose={onConflictChoice} />
    </>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', alignItems: 'center', justifyContent: 'center', padding: 20 },
  card: {
    width: '100%', maxWidth: 380, gap: 12, padding: 20, borderRadius: radius.lg, borderWidth: 2,
    borderColor: colors.goldBorder, backgroundColor: colors.bgTop,
  },
  title: { fontFamily: fonts.black, fontSize: 21, color: colors.goldLight, textAlign: 'center' },
  body: { fontFamily: fonts.regular, fontSize: 16, color: colors.text, textAlign: 'center', marginBottom: 4 },
  error: { fontFamily: fonts.bold, color: colors.error, textAlign: 'center' },
});
