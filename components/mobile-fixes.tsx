'use client';

import { useEffect } from 'react';

// Keeps the focused input visible above the phone keyboard (mainly for iPhone,
// where the page does not resize by itself). Does nothing on laptops.
export function MobileFixes() {
  useEffect(() => {
    const isTouch = window.matchMedia('(pointer: coarse)').matches;
    if (!isTouch) return;

    const onFocusIn = (e: FocusEvent) => {
      const el = e.target as HTMLElement | null;
      if (!el || !/^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName)) return;
      setTimeout(() => {
        if (document.activeElement !== el) return;
        const vv = window.visualViewport;
        const r = el.getBoundingClientRect();
        const viewH = vv ? vv.height : window.innerHeight;
        if (r.bottom > viewH - 8 || r.top < 8) {
          el.scrollIntoView({ block: 'center', behavior: 'smooth' });
        }
      }, 350);
    };

    document.addEventListener('focusin', onFocusIn);
    return () => document.removeEventListener('focusin', onFocusIn);
  }, []);

  return null;
}