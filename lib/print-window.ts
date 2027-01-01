// Opens the window the bill / receipt is written into before printing.
//
// Laptop / desktop : hidden frame (same as before, nothing changes).
// Phone / tablet   : a normal new tab. Phone browsers print a real tab far more
//                    reliably than a hidden frame, and the phone's own print screen
//                    then lists the Wi-Fi printers. If the browser blocks the new
//                    tab we quietly fall back to the hidden frame.

function isPhoneOrTablet(): boolean {
  try {
    return window.matchMedia('(pointer: coarse)').matches && window.matchMedia('(hover: none)').matches;
  } catch {
    return false;
  }
}

// Small on-screen tip so the user knows what to do on the phone's print screen.
function showPrintHint() {
  try {
    const old = document.getElementById('print-hint');
    if (old) old.remove();
    const el = document.createElement('div');
    el.id = 'print-hint';
    el.textContent =
      'Choose your Wi-Fi printer on the print screen. If no printer is listed, check that the printer is ON and on the same Wi-Fi as this phone.';
    el.style.cssText =
      'position:fixed;left:12px;right:12px;bottom:16px;z-index:99999;padding:14px 16px;border-radius:14px;' +
      'background:#0e7490;color:#fff;font:600 16px/1.4 system-ui,sans-serif;box-shadow:0 8px 30px rgba(0,0,0,.5);text-align:center';
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 7000);
  } catch {
    /* hint is optional */
  }
}

function openHiddenFrame(): Window | null {
  const old = document.getElementById('print-frame');
  if (old) old.remove();
  const iframe = document.createElement('iframe');
  iframe.id = 'print-frame';
  iframe.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
  document.body.appendChild(iframe);
  return iframe.contentWindow;
}

export function openPrintWindow(): Window | null {
  if (isPhoneOrTablet()) {
    const tab = window.open('', '_blank');
    if (tab) {
      showPrintHint();
      return tab;
    }
  }
  return openHiddenFrame();
}