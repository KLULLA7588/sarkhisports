'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Eye, EyeOff, Lock, CheckCircle2 } from 'lucide-react';

export default function LoginPage() {
  const router = useRouter();
  const [hasPassword, setHasPassword] = useState<boolean | null>(null);
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [wrong, setWrong] = useState(false);
  const [stage, setStage] = useState<'login' | 'brand' | 'created'>('login');
  // Only auto-open the keyboard on laptops; on phones it makes the page jump.
  const [canAutoFocus, setCanAutoFocus] = useState(false);

  useEffect(() => {
    setCanAutoFocus(window.matchMedia('(hover: hover) and (pointer: fine)').matches);
  }, []);

  useEffect(() => {
    // Already unlocked in this session (e.g. pressed Back from Home) -> skip the password page
    try {
      if (sessionStorage.getItem('ssw_unlocked') === '1' && localStorage.getItem('softwarePassword')) {
        router.replace('/home');
        return;
      }
    } catch {}
    const saved = localStorage.getItem('softwarePassword');
    setHasPassword(Boolean(saved));
  }, [router]);

    useEffect(() => {
    if (stage === 'brand') {
      const t = setTimeout(() => router.replace('/home'), 2000);
      return () => clearTimeout(t);
    }
  }, [stage, router]);
  useEffect(() => {
    if (stage === 'created') {
      const t = setTimeout(() => window.location.reload(), 2200);
      return () => clearTimeout(t);
    }
  }, [stage]);

  const submit = () => {
    const saved = localStorage.getItem('softwarePassword');
    if (!saved) {
      localStorage.setItem('softwarePassword', password);
      setStage('created'); // styled success message, then reload (see effect below)
      return;
    }
    if (password === saved) {
      setWrong(false);
      try { sessionStorage.setItem('ssw_unlocked', '1'); } catch {}
      setStage('brand');
    } else {
      setWrong(true);
    }
  };

  if (hasPassword === null) return <main className="fixed inset-0 bg-zinc-950" />;

  return (
    <main className="fixed inset-0 overflow-y-auto overscroll-none bg-zinc-950 bg-[radial-gradient(ellipse_at_top,rgba(6,182,212,0.12),transparent_60%)] font-sans">
      <div className="flex min-h-full flex-col items-center justify-center px-4 py-6">
        {stage === 'login' && (
          <div className="w-full max-w-sm">
            <div className="mb-6 text-center">
              <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-cyan-500/30 bg-cyan-500/10">
                <Lock className="h-6 w-6 text-cyan-400" />
              </div>
              <p className="text-xs font-semibold uppercase tracking-[0.3em] text-cyan-400">Sarthi Sports Wear</p>
              <p className="mt-1 text-sm text-zinc-500">Order &amp; Billing Management</p>
            </div>

            <div className="rounded-2xl border border-zinc-800 bg-zinc-900/90 p-8 shadow-2xl max-sm:p-6">
              <h1 className="mb-1 text-center text-xl font-semibold tracking-wide text-zinc-100">
                {hasPassword ? 'Enter Password' : 'Create Password'}
              </h1>
              <p className="mb-6 text-center text-sm text-zinc-500">
                {hasPassword ? 'Enter your password to continue' : 'Set a password to protect your software'}
              </p>
              <div className="relative">
                <input
                  type={show ? 'text' : 'password'}
                  value={password}
                  autoFocus={canAutoFocus}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    setWrong(false);
                  }}
                  onKeyDown={(e) => e.key === 'Enter' && submit()}
                  placeholder="Password"
                  className="w-full rounded-lg border border-zinc-700 bg-zinc-800 px-4 py-3 pr-12 text-base text-zinc-100 placeholder-zinc-500 outline-none transition-colors focus:border-cyan-500 focus:ring-2 focus:ring-cyan-500/30"
                />
                <button
                  type="button"
                  onClick={() => setShow((v) => !v)}
                  className="absolute right-1 top-1/2 -translate-y-1/2 p-2.5 text-zinc-500 hover:text-zinc-300"
                  aria-label="Toggle password visibility"
                >
                  {show ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                </button>
              </div>
              {wrong && <p className="mt-3 text-center text-sm text-red-500">Wrong Password</p>}
              <button
                onClick={submit}
                className="mt-6 w-full rounded-lg bg-cyan-500 py-3.5 font-semibold text-black transition-colors hover:bg-cyan-400 active:bg-cyan-600"
              >
                {hasPassword ? 'Unlock' : 'Create'}
              </button>
            </div>
          </div>
        )}

        {stage === 'created' && (
          <div className="w-full max-w-sm animate-[fadeIn_0.5s_ease] rounded-2xl border border-zinc-800 bg-zinc-900/90 p-8 text-center shadow-2xl max-sm:p-6">
            <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-full border border-emerald-500/30 bg-emerald-500/10">
              <CheckCircle2 className="h-9 w-9 text-emerald-400" />
            </div>
            <h1 className="text-xl font-semibold tracking-wide text-zinc-100">Password Created</h1>
            <p className="mt-2 text-sm text-zinc-500">Your software is now protected. Taking you to the login page…</p>
            <div className="mx-auto mt-6 h-1 w-full max-w-[12rem] overflow-hidden rounded-full bg-zinc-800">
              <div className="h-full w-full origin-left animate-[grow_2.2s_linear_forwards] rounded-full bg-emerald-400" />
            </div>
          </div>
        )}

        {stage === 'brand' && (
          <h1 className="animate-[fadeIn_1.2s_ease] text-3xl font-bold tracking-[0.25em] text-cyan-400 sm:text-4xl max-sm:text-center max-sm:text-2xl max-sm:leading-relaxed">
            SARTHI SPORTS WEAR.
          </h1>
        )}
      </div>
    </main>
  );
}