import * as Sharing from 'expo-sharing';
import type { ComponentRef, RefObject } from 'react';
import { Platform, Share, View } from 'react-native';
import { captureRef } from 'react-native-view-shot';
import { strings } from '@/strings/he';

const STORE_URL = 'https://play.google.com/store/apps/details?id=com.trivitop.app';
const WEB_URL = 'https://trivitop.com/play';

type WebNav = { share?: (data: { text: string; url: string }) => Promise<void>; clipboard?: { writeText: (t: string) => Promise<void> } };

// Browser sharing: the phone's share sheet where the browser has one (iPhone Safari), otherwise copy
// the text and link. A share sheet the player closed is not an error and does not copy anything.
export async function shareText(text: string, url: string, nav: WebNav | undefined = (globalThis as { navigator?: WebNav }).navigator): Promise<'shared' | 'copied' | 'failed'> {
  if (nav?.share) {
    try {
      await nav.share({ text, url });
      return 'shared';
    } catch (e) {
      if ((e as { name?: string })?.name === 'AbortError') return 'failed';
    }
  }
  if (nav?.clipboard) {
    try {
      await nav.clipboard.writeText(`${text}\n${url}`);
      return 'copied';
    } catch {
      return 'failed';
    }
  }
  return 'failed';
}

const webAlert = (m: string) => (globalThis as { alert?: (m: string) => void }).alert?.(m);

// Duel invite. The message already contains the link; on web the link is passed on its own too, so
// browsers without a share sheet copy both (react-native-web's Share just fails there).
export async function shareInvite(message: string, url: string) {
  if (Platform.OS === 'web') {
    const res = await shareText(message.replace(url, '').trim(), url);
    if (res === 'copied') webAlert(strings.linkCopied);
    return;
  }
  await Share.share({ message }).catch(() => {});
}

// Shares a picture of the given view (WhatsApp, Instagram…). Falls back to text where images can't be shared.
export async function shareView(ref: RefObject<ComponentRef<typeof View> | null>, fallbackText: string) {
  if (Platform.OS === 'web') {
    const res = await shareText(`${fallbackText}\n${strings.shareFooterWeb}`, WEB_URL);
    // react-native-web's Alert does nothing, so use the browser's own.
    if (res === 'copied') webAlert(strings.linkCopied);
    return;
  }
  try {
    if (ref.current && (await Sharing.isAvailableAsync())) {
      const uri = await captureRef(ref, { format: 'png', quality: 0.95, result: 'tmpfile' });
      await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: strings.shareResult });
      return;
    }
  } catch {
    // fall through to text
  }
  await Share.share({ message: `${fallbackText}\n${strings.shareFooter}\n${STORE_URL}` }).catch(() => {});
}
