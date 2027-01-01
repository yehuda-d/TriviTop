// A question with a few buttons (confirm a deletion, pick a report reason). In the app this is the
// native alert. react-native-web's Alert does nothing, so on web the DialogHost modal shows it; the
// app uses DialogHost too when there are more than three buttons (an Android alert shows at most three).
import { Alert, Platform } from 'react-native';

export type DialogButton = { text: string; style?: 'default' | 'cancel' | 'destructive' };
export type DialogRequest = { title: string; message: string; buttons: DialogButton[]; resolve: (index: number | null) => void };

let listener: ((req: DialogRequest) => void) | null = null;

export function onDialog(fn: (req: DialogRequest) => void) {
  listener = fn;
  return () => { if (listener === fn) listener = null; };
}

// Resolves with the index of the tapped button, or null when dismissed.
export function askChoice(title: string, message: string, buttons: DialogButton[], os: string = Platform.OS): Promise<number | null> {
  return new Promise((resolve) => {
    if (os === 'web' || (buttons.length > 3 && listener)) {
      if (listener) listener({ title, message, buttons, resolve }); else resolve(null);
      return;
    }
    Alert.alert(
      title,
      message,
      buttons.map((b, i) => ({ text: b.text, style: b.style, onPress: () => resolve(i) })),
      { cancelable: true, onDismiss: () => resolve(null) },
    );
  });
}
