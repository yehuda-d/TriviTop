import { GoogleSignin } from '@react-native-google-signin/google-signin';

let configured = false;

// Returns a Google ID token, or null if the player cancelled.
export async function getGoogleIdToken(): Promise<string | null> {
  if (!configured) {
    GoogleSignin.configure({ webClientId: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID });
    configured = true;
  }
  await GoogleSignin.hasPlayServices();
  const res = await GoogleSignin.signIn();
  return res.type === 'success' ? res.data.idToken : null;
}
