import { ApiError } from '@/api/client';
import { economy, type OtherProfile } from '@/api/economy';
import { setToken } from '@/api/session';
import type { User } from '@/api/types';

type Deps = {
  getIdToken: () => Promise<string | null>;
  choose: (other: OtherProfile) => Promise<'current' | 'other' | 'cancel'>;
};

export type LinkResult = { kind: 'linked' | 'switched'; user: User } | null;

// Links Google to this guest; on conflict the player chooses which profile to keep (spec 10).
export async function linkGoogleAccount({ getIdToken, choose }: Deps): Promise<LinkResult> {
  const idToken = await getIdToken();
  if (!idToken) return null;
  try {
    const { user } = await economy.linkGoogle(idToken);
    return { kind: 'linked', user };
  } catch (e) {
    if (!(e instanceof ApiError && e.code === 'google_conflict')) throw e;
    const keep = await choose((e.data as { other: OtherProfile }).other);
    if (keep === 'cancel') return null;
    const res = await economy.resolveGoogle(idToken, keep);
    if (keep === 'other' && res.token) {
      await setToken(res.token);
      return { kind: 'switched', user: res.user };
    }
    return { kind: 'linked', user: res.user };
  }
}
