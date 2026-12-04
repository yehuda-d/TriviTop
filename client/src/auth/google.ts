import { GoogleSignin } from '@react-native-google-signin/google-signin';

let configured = false;
const configure = () => {
  if (!configured) {
    GoogleSignin.configure({ webClientId: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID });
    configured = true;
  }
};

// Returns a Google ID token, or null if the player cancelled.
export async function getGoogleIdToken(): Promise<string | null> {
  configure();
  await GoogleSignin.hasPlayServices();
  const res = await GoogleSignin.signIn();
  return res.type === 'success' ? res.data.idToken : null;
}

// Forgets the Google account on this device, so the next sign-in shows the account picker again.
export async function signOutGoogle(): Promise<void> {
  try { configure(); await GoogleSignin.signOut(); } catch { /* not signed in */ }
}
