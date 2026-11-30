import { Redirect, useLocalSearchParams } from 'expo-router';

// Deep link trivitop://invite/CODE (from the shared invite page) → join the friend's room.
export default function InviteLink() {
  const { code } = useLocalSearchParams<{ code: string }>();
  return <Redirect href={{ pathname: '/duel/room', params: { action: 'join', code: String(code || '') } }} />;
}
