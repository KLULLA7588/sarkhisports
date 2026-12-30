'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useDialog } from '@/components/dialog-provider';
import { toD_M_Y, tsToISO, todayISO } from '@/lib/dates';

type McRow = { mc_no: string; order_date: string | null; party_no: string | null };

const ALARM_WAV =
  'data:audio/wav;base64,UklGRl9vT19XQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=';
// A short beep synthesized at runtime instead of a large embedded blob:
function buildAlarmUrl(): string {
  try {
    const ctx = new AudioContext();
    const sampleRate = 8000;
    const dur = 0.4;
    const buffer = ctx.createBuffer(1, sampleRate * dur, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      const t = i / sampleRate;
      const env = Math.sin(Math.PI * t / dur);
      data[i] = 0.6 * env * (Math.floor(t * 4) % 2 === 0 ? 1 : 0) * Math.sin(2 * Math.PI * 880 * t);
    }
    ctx.close();
    // encode WAV
    const numCh = 1, bytesPerSample = 2, blockAlign = numCh * bytesPerSample;
    const dataSize = data.length * bytesPerSample;
    const ab = new ArrayBuffer(44 + dataSize);
    const v = new DataView(ab);
    const wstr = (off: number, s: string) => { for (let i = 0; i < s.length; i++) v.setUint8(off + i, s.charCodeAt(i)); };
    wstr(0, 'RIFF'); v.setUint32(4, 36 + dataSize, true); wstr(8, 'WAVE');
    wstr(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, numCh, true);
    v.setUint32(24, sampleRate, true); v.setUint32(28, sampleRate * blockAlign, true); v.setUint16(32, blockAlign, true); v.setUint16(34, 16, true);
    wstr(36, 'data'); v.setUint32(40, dataSize, true);
    for (let i = 0; i < data.length; i++) v.setInt16(44 + i * bytesPerSample, data[i] * 0x7fff, true);
    return URL.createObjectURL(new Blob([ab], { type: 'audio/wav' }));
  } catch {
    return '';
  }
}

export default function McAlarmBox() {
  const dialog = useDialog();
  const [items, setItems] = useState<McRow[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [minimized, setMinimized] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [soundOn, setSoundOn] = useState(false);
  const [soundBlocked, setSoundBlocked] = useState(true);
  const [billMade, setBillMade] = useState<Record<string, boolean>>({});
  const [removing, setRemoving] = useState<string | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const urlRef = useRef<string>('');

  // fetch today's unbilled MCs
  useEffect(() => {
    (async () => {
      try {
        const [mcRes, billRes] = await Promise.all([
          fetch('/api/mc/today', { cache: 'no-store' }),
          fetch('/api/mc/billed', { cache: 'no-store' }),
        ]);
        const mcData = mcRes.ok ? await mcRes.json() : { rows: [] };
        const billedData = billRes.ok ? await billRes.json() : { mc_nos: [] };
        const billedSet = new Set<string>(billedData.mc_nos || []);
        const flagged: Record<string, boolean> = {};
        billedSet.forEach((n: string) => (flagged[n] = true));
        setBillMade(flagged);
        const open = (mcData.rows || []).filter((r: McRow) => !billedSet.has(r.mc_no));
        setItems(open);
      } catch {
        setItems([]);
      }
      setLoaded(true);
    })();
  }, []);

  // poll localStorage flags every 2s
  useEffect(() => {
    const t = setInterval(() => {
      setItems((cur) => {
        const next: Record<string, boolean> = { ...billMade };
        let changed = false;
        cur.forEach((r) => {
          if (!next[r.mc_no] && localStorage.getItem(`mc_bill_made_${r.mc_no}`) === '1') {
            next[r.mc_no] = true;
            changed = true;
          }
        });
        if (changed) setBillMade(next);
        return cur;
      });
    }, 2000);
    return () => clearInterval(t);
  }, [billMade]);

  const stopSound = useCallback(() => {
    audioRef.current?.pause();
    setSoundOn(false);
  }, []);

  const startSound = useCallback(() => {
    if (!urlRef.current) urlRef.current = buildAlarmUrl();
    if (!urlRef.current) return;
    if (!audioRef.current) {
      audioRef.current = new Audio(urlRef.current);
      audioRef.current.loop = true;
      audioRef.current.volume = 0.5;
    }
    audioRef.current.play().then(() => {
      setSoundOn(true);
      setSoundBlocked(false);
    }).catch(() => setSoundBlocked(true));
  }, []);

  // first interaction OR 400ms fallback
  useEffect(() => {
    if (!items.length || dismissed) return;
    const onInteract = () => startSound();
    const t = setTimeout(() => startSound(), 400);
    window.addEventListener('click', onInteract, { once: true });
    window.addEventListener('keydown', onInteract, { once: true });
    window.addEventListener('mousemove', onInteract, { once: true });
    window.addEventListener('touchstart', onInteract, { once: true });
    window.addEventListener('scroll', onInteract, { once: true });
    return () => {
      clearTimeout(t);
      window.removeEventListener('click', onInteract);
      window.removeEventListener('keydown', onInteract);
      window.removeEventListener('mousemove', onInteract);
      window.removeEventListener('touchstart', onInteract);
      window.removeEventListener('scroll', onInteract);
    };
  }, [items.length, dismissed, startSound]);

  // pause when tab hidden / unload
  useEffect(() => {
    const onVis = () => { if (document.hidden) stopSound(); else if (items.length && !dismissed) startSound(); };
    const onUnload = () => stopSound();
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('beforeunload', onUnload);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('beforeunload', onUnload);
      stopSound();
    };
  }, [items.length, dismissed, startSound, stopSound]);

  const dismissAll = () => {
    stopSound();
    setDismissed(true);
  };

  const removeItem = async (mcNo: string) => {
    setRemoving(mcNo);
    try {
      localStorage.setItem(`mc_bill_made_${mcNo}`, '1');
      await fetch('/api/mc/mark-billed', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mc_no: mcNo }),
      });
    } catch { /* keep local flag regardless */ }
    setTimeout(() => {
      setItems((cur) => {
        const left = cur.filter((r) => r.mc_no !== mcNo);
        if (!left.length) dismissAll();
        return left;
      });
      setRemoving(null);
    }, 400);
  };

  if (!loaded || dismissed || !items.length) return null;

  const allMade = items.every((r) => billMade[r.mc_no]);

  return (
    <div className="fixed bottom-4 left-4 z-[500] anim-slide-up max-sm:bottom-2 max-sm:left-2">
      {minimized ? (
        <button
          onClick={() => setMinimized(false)}
          className="anim-pulse-dot h-10 w-10 max-sm:h-12 max-sm:w-12 rounded-full border-2 border-orange-500 bg-orange-500/30 shadow-lg"
          title="Unbilled MCs — click to restore"
        />
      ) : (
        <div className="w-[380px] max-sm:w-[calc(100vw-1rem)] overflow-hidden rounded-lg border-2 border-orange-500 bg-zinc-900 shadow-2xl">
          <div className="flex items-center justify-between bg-orange-500/15 px-3 py-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-orange-300">
              <span className={`h-2 w-2 rounded-full bg-orange-500 ${allMade ? '' : 'anim-blink'}`} />
              {items.length} MC — No Bill Today
            </div>
            <button
              onClick={() => setMinimized(true)}
              className="rounded px-2 max-sm:px-4 max-sm:py-2 text-orange-300 hover:bg-orange-500/20"
              title="Minimize"
            >
              −
            </button>
          </div>
          <ul className="max-h-64 max-sm:max-h-[40dvh] divide-y divide-zinc-800 overflow-y-auto">
            {items.map((r) => {
              const made = billMade[r.mc_no];
              return (
                <li
                  key={r.mc_no}
                  className={`flex items-center justify-between gap-2 max-sm:flex-wrap px-3 py-2 text-sm transition-all duration-300 ${
                    made ? 'border-l-4 border-emerald-500 bg-emerald-500/10' : 'border-l-4 border-transparent'
                  } ${removing === r.mc_no ? 'opacity-0' : 'opacity-100'}`}
                >
                  <div>
                    <span className="font-tech rounded bg-cyan-500/20 px-1.5 py-0.5 text-xs text-cyan-300">{r.mc_no}</span>
                    <span className="ml-2 text-xs text-zinc-400">
                      {r.order_date === todayISO() ? 'Today' : toD_M_Y(r.order_date)}
                    </span>
                    {made ? (
                      <span className="ml-2 text-xs font-semibold text-emerald-400">✔ Bill Made</span>
                    ) : (
                      <span className="ml-2 text-xs font-semibold text-red-500">No Bill!</span>
                    )}
                  </div>
                  {made ? (
                    <button
                      onClick={() => removeItem(r.mc_no)}
                      className="rounded bg-emerald-600 px-2 py-1 text-xs text-white hover:bg-emerald-500 max-sm:w-full max-sm:py-2.5"
                    >
                      ✕ Bill Made — Remove
                    </button>
                  ) : (
                    <Link
                      href={`/sales?from_mc=${encodeURIComponent(r.mc_no)}&party=${encodeURIComponent(r.party_no || '')}`}
                      className="rounded bg-orange-500 px-2 py-1 text-xs font-semibold text-black hover:bg-orange-400 max-sm:px-4 max-sm:py-2.5"
                    >
                      Make Bill
                    </Link>
                  )}
                </li>
              );
            })}
          </ul>
          <div className="flex items-center justify-between gap-2 border-t border-zinc-800 bg-zinc-900 px-3 py-2 max-sm:flex-wrap">
            <div className="text-[11px] text-zinc-500">
              {soundBlocked ? 'Click anywhere to enable sound' : made0(allMade)}
            </div>
            <div className="flex gap-1">
              {soundOn ? (
                <button onClick={stopSound} className="rounded bg-zinc-800 px-2 py-1 text-[11px] text-zinc-300 hover:bg-zinc-700 max-sm:px-3 max-sm:py-2.5">
                  Mute
                </button>
              ) : (
                <button onClick={startSound} className="rounded bg-zinc-800 px-2 py-1 text-[11px] text-zinc-300 hover:bg-zinc-700 max-sm:px-3 max-sm:py-2.5">
                  Unmute
                </button>
              )}
              <button onClick={dismissAll} className="rounded bg-zinc-800 px-2 py-1 text-[11px] text-zinc-300 hover:bg-zinc-700 max-sm:px-3 max-sm:py-2.5">
                Dismiss All
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function made0(allMade: boolean): string {
  return allMade ? 'All bills made ✔' : 'Alarm active';
}