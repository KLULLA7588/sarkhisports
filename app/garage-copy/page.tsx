'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Printer, RotateCcw, Check, ClipboardList } from 'lucide-react';
import TopNav from '@/components/top-nav';
import { Clock } from '@/components/clock';
import { useDialog } from '@/components/dialog-provider';
import { GARAGE_COPY_HEADER, SHOP_NAME } from '@/lib/constants';
import { todayISO, toDMYDash, pad } from '@/lib/dates';
import { savePrintHistory } from '@/app/actions';
import { openPrintWindow } from '@/lib/print-window';

const inputCls =
  'w-full rounded-lg border-2 border-zinc-600 bg-zinc-800 px-5 py-4 text-xl text-white outline-none focus:border-cyan-500 max-sm:min-h-12 max-sm:min-w-0 max-sm:border max-sm:px-3 max-sm:py-2.5 max-sm:text-base';

const labelCls = 'mb-2 block text-base font-semibold uppercase tracking-wide text-white max-sm:mb-1.5 max-sm:text-[11px] max-sm:tracking-wider max-sm:text-zinc-400';

export default function GarageCopyPage() {
  const dialog = useDialog();
  const [gcDigits, setGcDigits] = useState('');
  const [date, setDate] = useState('');
  const [partyName, setPartyName] = useState('');
  const [garageName, setGarageName] = useState('');
  const [parcelNo, setParcelNo] = useState('');
  const [copyName, setCopyName] = useState<'Garage Copy' | 'Gate Pass'>('Garage Copy');

  useEffect(() => {
    setDate(todayISO());
    setGcDigits(String(Math.floor(1000 + Math.random() * 9000)));
  }, []);

  const gcNo = `GC-${pad(Number(gcDigits || 0), 4)}`;

    const saved = useRef(new Set<string>());

  const record = async (type: 'garage' | 'gatepass', anyType = false) => {
    const details = JSON.stringify([gcNo, date, partyName, garageName, parcelNo]);
    const key = type + details;
    if (saved.current.has(key)) return true;
    if (anyType && (saved.current.has('garage' + details) || saved.current.has('gatepass' + details))) return true;
    saved.current.add(key);
    const res = await savePrintHistory({
      type,
      date: toDMYDash(date),
      no: gcNo,
      party_name: partyName,
      parcel_no: parcelNo,
      garage_name: garageName,
    });
    if (!res.ok) saved.current.delete(key);
    return res.ok;
  };

  const doPrint = async (type: 'garage' | 'gatepass') => {
    printSheet(type);
    if (!(await record(type))) {
      await dialog.alert('Save Failed', 'Could not record the print in history.', 'warn');
    }
  };
  const printSheet = (type: 'garage' | 'gatepass') => {
    const win = openPrintWindow();
    if (!win) return;
    const title = type === 'garage' ? 'GARAGE COPY' : 'GATE PASS';
    win.document.write(`<!DOCTYPE html><html><head><title>${title}</title><style>
      @page{margin:0}
      *{box-sizing:border-box}
      body{font-family:Arial,Helvetica,sans-serif;color:#000;margin:0;padding:12mm;font-size:13px}
      .page{border:2px solid #000;padding:20px 26px;position:relative;min-height:225mm}
      .wm{position:absolute;top:42%;left:50%;transform:translate(-50%,-50%) rotate(-25deg);font-size:120px;font-weight:bold;color:rgba(0,0,0,0.05);z-index:0;pointer-events:none}
      .in{position:relative;z-index:1}
      .hdr{text-align:center;padding-bottom:10px;border-bottom:3px double #000}
      .hdr h1{margin:0;font-size:26px;letter-spacing:1px}
      .hdr p{margin:4px 0 0;font-size:12px}
      .title{background:#000;color:#fff;text-align:center;font-size:20px;font-weight:bold;letter-spacing:3px;padding:8px;margin:18px 0}
      .meta{display:flex;border:1px solid #000;margin-bottom:18px}
      .meta div{flex:1;padding:10px 14px}
      .meta div+div{border-left:1px solid #000}
      .lbl{font-size:10px;color:#444;text-transform:uppercase;letter-spacing:1px}
      .val{font-size:18px;font-weight:bold;margin-top:3px}
      table{width:100%;border-collapse:collapse}
      td{border:1px solid #000;padding:14px 16px;font-size:16px}
      td.k{width:34%;font-weight:bold;background:#eee;text-transform:uppercase;font-size:13px;letter-spacing:1px}
      .sigs{display:flex;justify-content:space-between;gap:30px;margin-top:90px}
      .sig{flex:1;text-align:center;font-size:12px}
      .sig .line{border-top:1px solid #000;padding-top:6px}
      .foot{margin-top:40px;text-align:center;font-size:11px;color:#444;border-top:1px solid #999;padding-top:8px}
    </style></head><body>
    <div class="page">
      <div class="wm">Sarthi</div>
      <div class="in">
        <div class="hdr"><h1>${SHOP_NAME}</h1><p>${GARAGE_COPY_HEADER}</p></div>
        <div class="title">${title}</div>
        <div class="meta">
          <div><div class="lbl">No.</div><div class="val">${gcNo}</div></div>
          <div><div class="lbl">Date</div><div class="val">${toDMYDash(date)}</div></div>
        </div>
        <table>
          <tr><td class="k">Party Name</td><td>${partyName}</td></tr>
          <tr><td class="k">Garage Name</td><td>${garageName}</td></tr>
          <tr><td class="k">Parcel No.</td><td>${parcelNo}</td></tr>
        </table>
        <div class="sigs">
          <div class="sig"><div class="line">Receiver's Signature</div></div>
          <div class="sig"><div class="line">Authorised Signature</div></div>
        </div>
        <div class="foot">This document must be presented at the time of goods collection/delivery.</div>
      </div>
    </div>
    </body></html>`);
    win.document.close();
    setTimeout(() => { win.focus(); win.print(); }, 300);
  };

  const clearFields = () => {
    setPartyName('');
    setParcelNo('');
    setGarageName('');
  };

  const done = async () => {
    if (!partyName && !parcelNo && !garageName) {
      await dialog.alert('MISSING DATA', 'Party Name, Parcel No. and Garage Name are all empty. Fill at least one before saving.', 'warn');
      return;
    }
        const ok = await record(copyName === 'Garage Copy' ? 'garage' : 'gatepass', true);
    if (!ok) {
      await dialog.alert('Save Failed', 'Could not save the record.', 'warn');
      return;
    }
    await dialog.alert('RECORD SAVED', `${copyName} ${gcNo} saved successfully.`, 'ok');
    clearFields();
  };

  return (
    <div className="min-h-screen bg-zinc-950 font-barlow text-white">
      <TopNav />
      <main className="mx-auto max-w-5xl px-6 py-8 max-sm:px-3 max-sm:py-4">
        <div className="mb-6 flex items-center justify-between max-sm:mb-4 max-sm:gap-2">
          <h1 className="text-3xl font-bold text-cyan-300 max-sm:text-xl">Garage / Gate Copy</h1>
          <span className="font-tech rounded-full bg-zinc-800 px-5 py-2 text-lg text-white max-sm:shrink-0 max-sm:px-3 max-sm:py-1 max-sm:text-xs"><Clock /></span>
        </div>
        <div className="rounded-2xl border-2 border-zinc-700 bg-zinc-900 p-8 max-sm:border max-sm:p-4 max-sm:shadow-lg">
          <div className="mb-8 flex flex-wrap items-end gap-5 border-b-2 border-zinc-700 pb-8 max-sm:mb-5 max-sm:grid max-sm:grid-cols-1 max-sm:gap-4 max-sm:border-b max-sm:pb-5">
            <div className="rounded-xl bg-cyan-500/15 px-6 py-4 text-center max-sm:border max-sm:border-cyan-800 max-sm:py-3">
              <div className="text-sm font-semibold uppercase tracking-wide text-cyan-300">Garage Copy No.</div>
              <div className="font-tech text-4xl font-bold text-cyan-300 max-sm:text-3xl">{gcNo}</div>
            </div>
            <div className="flex items-end gap-2 max-sm:items-center">
              <span className="font-tech pb-4 text-2xl text-white max-sm:pb-0 max-sm:text-lg">GC-</span>
              <input
                value={gcDigits}
                onChange={(e) => setGcDigits(e.target.value.replace(/\D/g, '').slice(0, 4))}
                className={`${inputCls} font-tech w-36 max-sm:w-full`}
                placeholder="0000"
              />
            </div>
            <label className="max-sm:min-w-0">
              <span className={labelCls}>Date</span>
              <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={inputCls} />
            </label>
            <label className="max-sm:min-w-0">
              <span className={labelCls}>Copy Name</span>
              <select value={copyName} onChange={(e) => setCopyName(e.target.value as 'Garage Copy' | 'Gate Pass')} className={inputCls}>
                <option>Garage Copy</option>
                <option>Gate Pass</option>
              </select>
            </label>
          </div>
          <div className="grid gap-6 sm:grid-cols-3 max-sm:gap-4">
            <label className="max-sm:min-w-0">
              <span className={labelCls}>Party Name</span>
              <input value={partyName} onChange={(e) => setPartyName(e.target.value)} className={inputCls} />
            </label>
            <label className="max-sm:min-w-0">
              <span className={labelCls}>Garage Name</span>
              <input value={garageName} onChange={(e) => setGarageName(e.target.value)} className={inputCls} />
            </label>
            <label className="max-sm:min-w-0">
              <span className={labelCls}>Parcel No.</span>
              <input value={parcelNo} onChange={(e) => setParcelNo(e.target.value)} className={inputCls} />
            </label>
          </div>
          <div className="mt-8 flex flex-wrap gap-4 max-sm:mt-6 max-sm:grid max-sm:grid-cols-2 max-sm:gap-2">
            <button onClick={() => doPrint('garage')} className="inline-flex items-center gap-3 rounded-xl bg-cyan-500 px-8 py-4 text-lg font-bold text-black hover:bg-cyan-400 max-sm:justify-center max-sm:gap-2 max-sm:px-2 max-sm:py-3.5 max-sm:text-sm">
              <Printer className="h-6 w-6 max-sm:h-4 max-sm:w-4" /> GARAGE COPY
            </button>
            <button onClick={() => doPrint('gatepass')} className="inline-flex items-center gap-3 rounded-xl border-2 border-zinc-600 bg-zinc-800 px-8 py-4 text-lg font-bold text-white hover:bg-zinc-700 max-sm:justify-center max-sm:gap-2 max-sm:px-2 max-sm:py-3.5 max-sm:text-sm">
              <Printer className="h-6 w-6 max-sm:h-4 max-sm:w-4" /> GATE PASS
            </button>
            <button onClick={clearFields} className="inline-flex items-center gap-3 rounded-xl border-2 border-zinc-600 bg-zinc-800 px-8 py-4 text-lg font-bold text-white hover:bg-zinc-700 max-sm:justify-center max-sm:gap-2 max-sm:px-2 max-sm:py-3.5 max-sm:text-sm">
              <RotateCcw className="h-6 w-6 max-sm:h-4 max-sm:w-4" /> CLEAR
            </button>
            <button onClick={done} className="inline-flex items-center gap-3 rounded-xl bg-emerald-600 px-8 py-4 text-lg font-bold text-white hover:bg-emerald-500 max-sm:justify-center max-sm:gap-2 max-sm:px-2 max-sm:py-3.5 max-sm:text-sm">
              <Check className="h-6 w-6 max-sm:h-4 max-sm:w-4" /> DONE
            </button>
            <Link href="/garage-history" className="ml-auto inline-flex items-center gap-3 rounded-xl border-2 border-zinc-600 bg-zinc-800 px-8 py-4 text-lg font-bold text-cyan-300 hover:bg-zinc-700 max-sm:justify-center max-sm:gap-2 max-sm:px-2 max-sm:py-3.5 max-sm:text-sm max-sm:col-span-2 max-sm:ml-0">
              <ClipboardList className="h-6 w-6 max-sm:h-4 max-sm:w-4" /> VIEW HISTORY
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}