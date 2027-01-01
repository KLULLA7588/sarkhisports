'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Eye, EyeOff } from 'lucide-react';

export default function LoginPage() {
  const router = useRouter();
  const [hasPassword, setHasPassword] = useState<boolean | null>(null);
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [wrong, setWrong] = useState(false);
  const [stage, setStage] = useState<'login' | 'brand'>('login');

  useEffect(() => {
    const saved = localStorage.getItem('softwarePassword');
    setHasPassword(Boolean(saved));
  }, []);

    useEffect(() => {
    if (stage === 'brand') {
      const t = setTimeout(() => router.push('/home'), 2000);
      return () => clearTimeout(t);
    }
  }, [stage, router]);
  const submit = () => {
    const saved = localStorage.getItem('softwarePassword');
    if (!saved) {
      localStorage.setItem('softwarePassword', password);
      window.alert('Password Created Successfully!');
      window.location.reload();
      return;
    }
    if (password === saved) {
      setWrong(false);
      setStage('brand');
    } else {
      setWrong(true);
    }
  };

  if (hasPassword === null) return <main className="flex min-h-screen items-center justify-center bg-zinc-950 max-sm:min-h-dvh" />;

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-zinc-950 font-sans max-sm:min-h-dvh max-sm:px-4">
      {stage === 'login' && (
        <div className="w-full max-w-sm rounded-xl border border-zinc-800 bg-zinc-900 p-8 shadow-2xl max-sm:rounded-2xl max-sm:p-6">
          <h1 className="mb-6 text-center text-xl font-semibold tracking-wide text-zinc-100">
            {hasPassword ? 'Enter Password' : 'Create Password'}
          </h1>
          <div className="relative">
            <input
              type={show ? 'text' : 'password'}
              value={password}
              autoFocus
              onChange={(e) => {
                setPassword(e.target.value);
                setWrong(false);
              }}
              onKeyDown={(e) => e.key === 'Enter' && submit()}
              placeholder="Password"
              className="w-full rounded-lg border border-zinc-700 bg-zinc-800 px-4 py-3 pr-11 text-zinc-100 placeholder-zinc-500 outline-none focus:border-cyan-500 max-sm:text-base"
            />
            <button
              type="button"
              onClick={() => setShow((v) => !v)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-300 max-sm:right-1 max-sm:p-2.5"
              aria-label="Toggle password visibility"
            >
              {show ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
            </button>
          </div>
          {wrong && <p className="mt-3 text-center text-sm text-red-500">Wrong Password</p>}
          <button
            onClick={submit}
            className="mt-6 w-full rounded-lg bg-cyan-500 py-3 font-semibold text-black transition-colors hover:bg-cyan-400 max-sm:py-3.5"
          >
            {hasPassword ? 'Unlock' : 'Create'}
          </button>
        </div>
      )}

      {stage === 'brand' && (
        <h1 className="animate-[fadeIn_1.2s_ease] text-3xl font-bold tracking-[0.25em] text-cyan-400 sm:text-4xl max-sm:text-center max-sm:text-2xl max-sm:leading-relaxed">
          SARTHI SPORTS WEAR.
        </h1>
      )}
    </main>
  );
}