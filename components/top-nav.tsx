'use client';

import Link from 'next/link';
import { ChevronDown, UserCircle } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

type Item = { label: string; href: string };
type Menu = { label: string; items: Item[] };

export const NAV_MENUS: Menu[] = [
  {
    label: 'Master',
    items: [
      { label: 'Account', href: '/account' },
      { label: 'Master copy', href: '/master' },
    ],
  },
  {
    label: 'Utility',
    items: [
      { label: 'Sales', href: '/sales' },
      { label: 'Sales Register', href: '/sales-register' },
    ],
  },
  {
    label: 'Copies',
    items: [
      { label: 'Garage/gate copy', href: '/garage-copy' },
      { label: 'Garage/gate history', href: '/garage-history' },
    ],
  },
  {
    label: 'Receipt',
    items: [
      { label: 'Receipt', href: '/receipt' },
      { label: 'Receipt history', href: '/receipt-history' },
    ],
  },
];

export default function TopNav() {
  const [open, setOpen] = useState<string | null>(null);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(null);
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, []);

  return (
    <header className="sticky top-0 z-50 border-b border-zinc-800 bg-zinc-900/95 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between px-4">
        <Link href="/home" className="text-lg font-bold tracking-wide text-cyan-400">
          SARTHI SPORTS WEAR
        </Link>
        <div className="flex items-center gap-1" ref={ref}>
          <nav className="flex items-center">
            {NAV_MENUS.map((m) => (
              <div key={m.label} className="relative">
                <button
                  onClick={() => setOpen(open === m.label ? null : m.label)}
                  className="flex items-center gap-1 rounded px-3 py-2 text-sm text-zinc-300 transition-colors hover:bg-zinc-800 hover:text-white"
                >
                  {m.label}
                  <ChevronDown className={`h-3.5 w-3.5 transition-transform ${open === m.label ? 'rotate-180' : ''}`} />
                </button>
                {open === m.label && (
                  <div className="absolute right-0 mt-1 w-48 overflow-hidden rounded-md border border-zinc-700 bg-zinc-900 py-1 shadow-xl">
                    {m.items.map((it) => (
                      <Link
                        key={it.href}
                        href={it.href}
                        onClick={() => setOpen(null)}
                        className="block px-4 py-2 text-sm text-zinc-300 hover:bg-zinc-800 hover:text-cyan-300"
                      >
                        {it.label}
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </nav>
          <Link
            href="/account"
            title="Account"
            className="ml-2 rounded-full p-1.5 text-zinc-300 transition-colors hover:bg-zinc-800 hover:text-cyan-300"
          >
            <UserCircle className="h-7 w-7" />
          </Link>
        </div>
      </div>
    </header>
  );
}
