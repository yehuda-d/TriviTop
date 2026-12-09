import * as Sharing from 'expo-sharing';
import type { ComponentRef, RefObject } from 'react';
import { Platform, Share, View } from 'react-native';
import { captureRef } from 'react-native-view-shot';
import { strings } from '@/strings/he';

const STORE_URL = 'https://play.google.com/store/apps/details?id=com.trivitop.app';

// Shares a picture of the given view (WhatsApp, Instagram…). Falls back to text where images can't be shared.
export async function shareView(ref: RefObject<ComponentRef<typeof View> | null>, fallbackText: string) {
  try {
    if (Platform.OS !== 'web' && ref.current && (await Sharing.isAvailableAsync())) {
      const uri = await captureRef(ref, { format: 'png', quality: 0.95, result: 'tmpfile' });
      await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: strings.shareResult });
      return;
    }
  } catch {
    // fall through to text
  }
  await Share.share({ message: `${fallbackText}\n${strings.shareFooter}\n${STORE_URL}` }).catch(() => {});
}
