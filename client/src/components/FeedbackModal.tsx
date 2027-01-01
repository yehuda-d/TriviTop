import * as Application from 'expo-application';
import * as Device from 'expo-device';
import { useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, StyleSheet, Text, TextInput, View } from 'react-native';
import { ApiError, api } from '@/api/client';
import { browserName } from '@/browserName';
import { GoldButton } from '@/components/GoldButton';
import { strings } from '@/strings/he';
import { colors, fonts, radius } from '@/theme';

// Free-text feedback to the developers; the app version and phone model go along to help with bugs.
export function FeedbackModal({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);

  const close = () => { setStatus(null); onClose(); };
  const send = async () => {
    setBusy(true);
    setStatus(null);
    try {
      await api.sendFeedback({
        message: text.trim(),
        appVersion: `${Application.nativeApplicationVersion ?? '?'} (${Application.nativeBuildVersion ?? '?'})`,
        device: Platform.OS === 'web'
          ? `web ${browserName((globalThis as { navigator?: { userAgent?: string } }).navigator?.userAgent)}`
          : [Device.manufacturer, Device.modelName, Device.osVersion && `${Platform.OS} ${Device.osVersion}`].filter(Boolean).join(' '),
      });
      setText('');
      setStatus({ ok: true, text: strings.feedbackThanks });
      setTimeout(close, 1200);
    } catch (e) {
      setStatus({ ok: false, text: e instanceof ApiError ? e.userMessage : strings.errorGeneric });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={close}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.backdrop}>
        <View style={styles.card}>
          <Text style={styles.title}>{strings.feedbackTitle}</Text>
          <Text style={styles.hint}>{strings.feedbackHint}</Text>
          <TextInput
            value={text}
            onChangeText={setText}
            multiline
            maxLength={2000}
            style={styles.input}
            textAlignVertical="top"
            placeholderTextColor={colors.textMuted}
          />
          {status ? <Text style={[styles.status, { color: status.ok ? colors.success : colors.error }]}>{status.text}</Text> : null}
          <GoldButton title={strings.feedbackSend} onPress={send} disabled={busy || text.trim().length < 2} />
          <GoldButton variant="outline" title={strings.cancel} onPress={close} />
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'center', padding: 20 },
  card: {
    gap: 10, padding: 18, borderRadius: radius.lg, borderWidth: 2, borderColor: colors.goldBorder, backgroundColor: colors.bgTop,
  },
  title: { fontFamily: fonts.black, fontSize: 20, color: colors.goldLight, textAlign: 'center' },
  hint: { fontFamily: fonts.regular, fontSize: 14, color: colors.textMuted, textAlign: 'center' },
  input: {
    minHeight: 120, fontFamily: fonts.regular, fontSize: 16, color: colors.white, textAlign: 'right',
    borderWidth: 1, borderColor: 'rgba(251,191,36,0.4)', borderRadius: radius.md, padding: 12, backgroundColor: 'rgba(30,58,138,0.45)',
  },
  status: { fontFamily: fonts.bold, textAlign: 'center' },
});
