'use client';

import { useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import TopNav from '@/components/top-nav';
import McAlarmBox from '@/components/mc-alarm-box';
import { Clock } from '@/components/clock';

export default function HomePage() {
  const params = useSearchParams();
  const [name, setName] = useState<string | null | undefined>(undefined); // undefined = still loading

  useEffect(() => {
    const qName = params.get('name');
    if (qName) {
      document.cookie = `ssw_owner=${encodeURIComponent(qName)}; path=/; max-age=${60 * 60 * 24 * 365}`;
      setName(qName);
      return;
    }
    const m = document.cookie.match(/(?:^|;\s*)ssw_owner=([^;]*)/);
    if (m) {
      setName(decodeURIComponent(m[1]));
      return;
    }
    fetch('/api/account', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        const n = d?.owner_name || null;
        if (n) document.cookie = `ssw_owner=${encodeURIComponent(n)}; path=/; max-age=${60 * 60 * 24 * 365}`;
        setName(n);
      })
      .catch(() => setName(null));
  }, [params]);

  return (
    <div className="min-h-screen bg-zinc-950">
      <TopNav />
      <main className="mx-auto max-w-7xl px-4 py-10 max-sm:py-6">
        <div className="max-sm:rounded-2xl max-sm:border max-sm:border-zinc-800 max-sm:bg-gradient-to-br max-sm:from-zinc-900 max-sm:to-zinc-950 max-sm:p-5 max-sm:shadow-lg">
          <p className="text-sm uppercase tracking-[0.3em] text-cyan-400 max-sm:text-xs">Hello,</p>
          <h1 className="mt-2 break-words text-4xl font-bold text-zinc-100 sm:text-5xl max-sm:text-3xl max-sm:leading-tight">
            {name === undefined ? <span className="invisible">&nbsp;</span> : name || <span className="text-zinc-500 max-sm:text-xl">No name set — go to Master → Account</span>}
          </h1>
          <p className="mt-3 max-w-lg text-zinc-400 max-sm:text-sm max-sm:leading-relaxed">
            Manage orders, bills, master copies and receipts for Sarthi Sports Wear, Nagpur.
          </p>
          <p className="mt-10 font-tech text-sm text-zinc-500 max-sm:mt-5 max-sm:border-t max-sm:border-zinc-800 max-sm:pt-4">
            <Clock />
          </p>
        </div>
      </main>
      <McAlarmBox />
    </div>
  );
}