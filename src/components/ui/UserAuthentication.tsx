import { useState } from 'react';
import { signInWithPopup, type User } from 'firebase/auth';
import { ShieldCheck, Sparkles, UserCheck } from 'lucide-react';
import { auth, googleProvider } from '../../services/firebase';
import { createPlayerRegistration } from '../../services/firestoreService';
import type { PrivateAccount, PublicProfile } from '../../types/game';

interface UserAuthenticationProps {
  firebaseUser: User | null;
  needsRegistration: boolean;
  onRegistered: (pub: PublicProfile, priv: PrivateAccount) => void;
}

export function UserAuthentication({
  firebaseUser,
  needsRegistration,
  onRegistered,
}: UserAuthenticationProps) {
  const [username, setUsername] = useState(
    firebaseUser?.displayName?.replace(/[^a-zA-Z0-9_ ]/g, '').slice(0, 20) || '',
  );
  const [birthYear, setBirthYear] = useState('1998');
  const [adultConfirmed, setAdultConfirmed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleGoogleSignIn = async () => {
    setError('');
    setLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in was cancelled or failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleCompleteRegistration = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) return;
    setError('');

    const yearNum = parseInt(birthYear, 10);
    const currentYear = new Date().getFullYear();
    if (!Number.isFinite(yearNum) || yearNum < 1900 || currentYear - yearNum < 18) {
      setError('VICEVERSE is strictly an 18+ social and dating world.');
      return;
    }
    if (!adultConfirmed) {
      setError('Please confirm that you are at least 18 years old and agree to the community safety rules.');
      return;
    }
    const cleanName = username.trim();
    if (cleanName.length < 2 || cleanName.length > 24) {
      setError('Display name must be 2–24 characters (letters, numbers, spaces, underscores).');
      return;
    }

    setLoading(true);
    try {
      const res = await createPlayerRegistration({
        uid: firebaseUser.uid,
        email: firebaseUser.email || '',
        username: cleanName,
        birthYear: yearNum,
      });
      onRegistered(res.publicProfile, res.privateAccount);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create player profile.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-gradient-to-t from-[#070913]/92 via-[#070913]/75 to-[#070913]/60">
      <div className="w-full max-w-md rounded-2xl bg-[#0b1020]/95 border border-cyan-400/25 p-7 shadow-2xl">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-cyan-400 to-fuchsia-500 flex items-center justify-center text-slate-950 font-display font-bold text-lg">
            V
          </div>
          <div>
            <h1 className="font-display text-2xl font-bold tracking-wide text-white">VICEVERSE</h1>
            <p className="text-xs text-slate-400">Vice City Bay · Adults-Only 18+ Open World</p>
          </div>
        </div>

        {!firebaseUser ? (
          <div className="mt-6 space-y-5">
            <p className="text-sm text-slate-300 leading-relaxed">
              Step into Vice City Bay — a real-time 3D coastal city where verified players explore,
              drive, meet by mutual consent, and share interactive dates.
            </p>

            <div className="rounded-xl bg-slate-900/80 border border-white/10 p-4 space-y-2 text-xs text-slate-300">
              <div className="flex items-center gap-2 text-cyan-300 font-medium">
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span>Authenticated Multiplayer &amp; Safety</span>
              </div>
              <p className="text-slate-400">
                Every human avatar belongs to an authenticated account. Private contact details and
                exact locations are never shared publicly.
              </p>
            </div>

            {error && (
              <div className="rounded-lg bg-rose-950/70 border border-rose-500/40 px-3.5 py-2.5 text-xs text-rose-200">
                {error}
              </div>
            )}

            <button
              onClick={handleGoogleSignIn}
              disabled={loading}
              className="w-full py-3 px-5 rounded-xl bg-gradient-to-r from-cyan-400 to-sky-400 text-slate-950 font-semibold text-sm hover:from-cyan-300 hover:to-sky-300 transition-colors disabled:opacity-60 cursor-pointer"
            >
              {loading ? 'Connecting...' : 'Sign in with Google'}
            </button>
          </div>
        ) : needsRegistration ? (
          <form onSubmit={handleCompleteRegistration} className="mt-6 space-y-4">
            <div className="flex items-center gap-2 text-sm font-medium text-cyan-300">
              <UserCheck className="w-4 h-4" />
              <span>18+ Age Assurance &amp; Citizen Setup</span>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                In-Game Name
              </label>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="e.g. Elena_Bay"
                maxLength={24}
                required
                className="w-full px-3.5 py-2.5 rounded-lg bg-slate-900 border border-white/15 text-sm text-white focus:outline-none focus:border-cyan-400"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Birth Year (Must be 18+)
              </label>
              <input
                type="number"
                value={birthYear}
                onChange={(e) => setBirthYear(e.target.value)}
                min={1900}
                max={2008}
                required
                className="w-full px-3.5 py-2.5 rounded-lg bg-slate-900 border border-white/15 text-sm text-white font-mono-tabular focus:outline-none focus:border-cyan-400"
              />
            </div>

            <label className="flex items-start gap-2.5 text-xs text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={adultConfirmed}
                onChange={(e) => setAdultConfirmed(e.target.checked)}
                className="mt-0.5 rounded border-white/20 bg-slate-900 text-cyan-400"
              />
              <span>
                I confirm I am 18 years or older, and I agree to consensual, respectful social
                conduct in Vice City Bay.
              </span>
            </label>

            {error && (
              <div className="rounded-lg bg-rose-950/70 border border-rose-500/40 px-3.5 py-2.5 text-xs text-rose-200">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 px-5 rounded-xl bg-gradient-to-r from-cyan-400 to-fuchsia-400 text-slate-950 font-semibold text-sm hover:opacity-95 transition-opacity disabled:opacity-60 flex items-center justify-center gap-2 cursor-pointer"
            >
              <Sparkles className="w-4 h-4" />
              <span>{loading ? 'Creating Citizen Profile...' : 'Enter Vice City Bay'}</span>
            </button>
          </form>
        ) : null}
      </div>
    </div>
  );
}
