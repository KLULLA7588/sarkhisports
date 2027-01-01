'use client';

import Link from 'next/link';
import { ChevronDown, Menu as MenuIcon, UserCircle, X } from 'lucide-react';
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
  const [mobileOpen, setMobileOpen] = useState(false);
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(null);
        setMobileOpen(false);
      }
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, []);

  return (
    <header ref={ref} className="sticky top-0 z-50 border-b border-zinc-800 bg-zinc-900/95 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-2 px-3 md:px-4">
        <Link
          href="/home"
          onClick={() => setMobileOpen(false)}
          className="truncate text-base font-bold tracking-wide text-cyan-400 md:text-lg"
        >
          SARTHI SPORTS WEAR
        </Link>
        <div className="flex shrink-0 items-center gap-1">
          {/* Laptop / tablet menu */}
          <nav className="hidden items-center md:flex">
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
            className="rounded-full p-2 text-zinc-300 hover:bg-zinc-800 hover:text-cyan-300 md:ml-2"
          >
            <UserCircle className="h-7 w-7" />
          </Link>
          {/* Phone menu button */}
          <button
            onClick={() => setMobileOpen((v) => !v)}
            className="rounded p-2 text-zinc-200 hover:bg-zinc-800 md:hidden"
            aria-label="Menu"
            aria-expanded={mobileOpen}
          >
            {mobileOpen ? <X className="h-7 w-7" /> : <MenuIcon className="h-7 w-7" />}
          </button>
        </div>
      </div>

      {/* Phone menu */}
      {mobileOpen && (
        <nav className="max-h-[calc(100vh-3.5rem)] max-sm:max-h-[calc(100dvh-3.5rem)] overflow-y-auto border-t border-zinc-800 bg-zinc-900 px-3 pb-4 md:hidden">
          {NAV_MENUS.map((m) => (
            <div key={m.label} className="pt-3">
              <p className="mb-1 text-xs font-semibold uppercase tracking-widest text-cyan-400">{m.label}</p>
              <div className="grid grid-cols-2 gap-2">
                {m.items.map((it) => (
                  <Link
                    key={it.href}
                    href={it.href}
                    onClick={() => setMobileOpen(false)}
                    className="flex min-h-[48px] items-center rounded-lg bg-zinc-800 px-3 py-2 text-sm text-zinc-100 active:bg-zinc-700"
                  >
                    {it.label}
                  </Link>
                ))}
              </div>
            </div>
          ))}
        </nav>
      )}
    </header>
  );
}