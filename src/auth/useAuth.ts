/**
 * Google sign-in through Supabase Auth (build plan D8). Only Together needs
 * an account: appearing on the map, and circles.
 *
 * Flow: Supabase gives a Google sign-in URL → it opens in the system's secure
 * sign-in browser → Google and Supabase redirect to tahajjud://auth-callback
 * with a one-time code → the app swaps the code for a session.
 */
import type { User } from '@supabase/supabase-js';
import * as WebBrowser from 'expo-web-browser';
import { create } from 'zustand';
import { useSettings } from '../store/settings';
import { whenSigningOut } from './signOut';
import { redirectParams } from './redirect';
import { supabase } from './supabase';

/** Must also be listed in Supabase → Authentication → URL Configuration → Redirect URLs. */
export const AUTH_REDIRECT = 'tahajjud://auth-callback';

export type Profile = { id: string; name: string; email?: string; avatarUrl?: string };

type AuthState = {
  /** False until the saved session (if any) has been read. */
  ready: boolean;
  profile: Profile | null;
  busy: boolean;
  error: string | null;
};

export const useAuth = create<AuthState>(() => ({ ready: false, profile: null, busy: false, error: null }));

export const isAuthConfigured = () => supabase !== null;

function toProfile(user: User | null | undefined): Profile | null {
  if (!user) return null;
  const m = user.user_metadata ?? {};
  const name: string = m.full_name || m.name || user.email?.split('@')[0] || 'You';
  return { id: user.id, name, email: user.email ?? undefined, avatarUrl: m.avatar_url || m.picture || undefined };
}

let started = false;

/** Read the saved session and follow sign-in changes. Call once at app start. */
export function startAuth() {
  if (started) return;
  started = true;
  if (!supabase) {
    useAuth.setState({ ready: true });
    return;
  }
  supabase.auth
    .getSession()
    .then(({ data }) => useAuth.setState({ profile: toProfile(data.session?.user), ready: true }))
    .catch(() => useAuth.setState({ ready: true }));
  // Keep this callback synchronous: Supabase warns against awaiting its own calls in here.
  supabase.auth.onAuthStateChange((_event, session) => {
    useAuth.setState({ profile: toProfile(session?.user), ready: true });
  });
}

/** Sign in with Google. Resolves true when signed in, false if the user closed the sign-in page. */
export async function signInWithGoogle(): Promise<boolean> {
  if (!supabase) {
    useAuth.setState({ error: 'Sign-in isn’t set up in this build.' });
    return false;
  }
  useAuth.setState({ busy: true, error: null });
  try {
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: AUTH_REDIRECT, skipBrowserRedirect: true, queryParams: { prompt: 'select_account' } },
    });
    if (error || !data.url) throw error ?? new Error('No sign-in page');

    const res = await WebBrowser.openAuthSessionAsync(data.url, AUTH_REDIRECT);
    if (res.type !== 'success') return false;

    const p = redirectParams(res.url);
    if (p.error) throw new Error(p.error_description || p.error);
    if (p.code) {
      const { error: e } = await supabase.auth.exchangeCodeForSession(p.code);
      if (e) throw e;
    } else if (p.access_token && p.refresh_token) {
      const { error: e } = await supabase.auth.setSession({ access_token: p.access_token, refresh_token: p.refresh_token });
      if (e) throw e;
    } else {
      throw new Error('Sign-in didn’t finish');
    }
    return true;
  } catch (e) {
    if (__DEV__) console.warn('[auth] sign-in failed', e);
    useAuth.setState({ error: 'Couldn’t sign in. Check your connection and try again.' });
    return false;
  } finally {
    useAuth.setState({ busy: false });
  }
}

export async function signOut() {
  if (!supabase) return;
  // Leave the map and the circles' notifications first, while the session can still prove who we are.
  await whenSigningOut();
  await supabase.rpc('leave_presence').then(
    () => {},
    () => {},
  );
  await supabase.auth.signOut().catch(() => {});
}

/**
 * Delete the account for good (App Store 5.1.1(v)): the server removes the
 * sign-in record and the map presence with it, then this phone signs out.
 * What was prayed stays on the phone; it was never sent. False if it failed.
 */
export async function deleteAccount(): Promise<boolean> {
  if (!supabase) return false;
  const { error } = await supabase.rpc('delete_account');
  if (error) {
    if (__DEV__) console.warn('[auth] delete failed', error);
    return false;
  }
  useSettings.getState().set({ showOnMap: false });
  await whenSigningOut();
  // The account is gone, so only the copy on this phone is left to clear.
  await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
  return true;
}
