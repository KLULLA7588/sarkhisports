'use client';

import { useEffect, useState } from 'react';
import { pad2, zonedParts } from '@/lib/dates';

export function Clock({ className = '' }: { className?: string }) {
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    setNow(new Date());
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  if (!now) return <span className={className}>--/--/---- --:--:--</span>;

  const { y, m, d } = zonedParts(now);
  const hh = now.getHours();
  const mm = now.getMinutes();
  const ss = now.getSeconds();
  // local browser time for the ticking clock display
  void pad2;

  return (
    <span className={className} suppressHydrationWarning>
      {pad2(d)}/{pad2(m)}/{y} {pad2(hh)}:{pad2(mm)}:{pad2(ss)}
    </span>
  );
}
