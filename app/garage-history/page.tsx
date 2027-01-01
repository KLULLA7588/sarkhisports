'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Search, Printer } from 'lucide-react';
import TopNav from '@/components/top-nav';
import { Clock } from '@/components/clock';
import { useDialog } from '@/components/dialog-provider';
import { todayISO, currentMonth, tsToISO } from '@/lib/dates';
import { deletePrintHistory } from '@/app/actions';
import { readCache, writeCache } from '@/lib/fast-list';
import { openPrintWindow } from '@/lib/print-window';

const inputCls =
  'w-full rounded-lg border-2 border-zinc-600 bg-zinc-800 px-4 py-3 text-lg text-white outline-none focus:border-cyan-500 max-sm:min-h-11 max-sm:min-w-0 max-sm:border max-sm:px-3 max-sm:py-2 max-sm:text-base';

type Row = {
  id: number;
  type: string;
  date: string | null;
  no: string | null;
  party_name: string | null;
  parcel_no: string | null;
  garage_name: string | null;
  created_at: string;
};

const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];

export default function GarageHistoryPage() {
  const dialog = useDialog();
  const router = useRouter();
  const [rows, setRows] = useState<Row[]>([]);
  const [view, setView] = useState<'all' | 'date' | 'month'>('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [month, setMonth] = useState(Number(currentMonth().slice(5, 7)));
  const [year, setYear] = useState(Number(currentMonth().slice(0, 4)));
  const [typeFilter, setTypeFilter] = useState<'all' | 'garage' | 'gatepass'>('all');
  const [search, setSearch] = useState('');
  const [bulk, setBulk] = useState(false);
  const [selected, setSelected] = useState<Set<number>>(new Set());

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/garage/list', { cache: 'no-store' });
      const data = await res.json();
      setRows(data.rows || []);
      writeCache('ssw_cache_garage', data.rows || []);
    } catch {
      setRows([]);
    }
  }, []);

  useEffect(() => {
    const t = todayISO();
    setFromDate(t);
    setToDate(t);
    const saved = readCache<Row[]>('ssw_cache_garage');
    if (saved) setRows(saved);
    load();
  }, [load]);

  const filtered = useMemo(() => {
    let out = rows;
    if (view === 'date' && fromDate && toDate) {
      out = out.filter((r) => {
        const d = tsToISO(r.created_at);
        return d >= fromDate && d <= toDate;
      });
    }
    if (view === 'month') {
      const prefix = `${year}-${String(month).padStart(2, '0')}`;
      out = out.filter((r) => tsToISO(r.created_at).startsWith(prefix));
    }
    if (typeFilter !== 'all') out = out.filter((r) => r.type === typeFilter);
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      out = out.filter(
        (r) =>
          (r.party_name || '').toLowerCase().includes(q) ||
          (r.no || '').toLowerCase().includes(q) ||
          (r.parcel_no || '').toLowerCase().includes(q) ||
          (r.garage_name || '').toLowerCase().includes(q)
      );
    }
    return out;
  }, [rows, view, fromDate, toDate, month, year, typeFilter, search]);

  const stats = useMemo(
    () => ({
      total: rows.length,
      garage: rows.filter((r) => r.type === 'garage').length,
      gatepass: rows.filter((r) => r.type === 'gatepass').length,
    }),
    [rows]
  );

  const rowDate = (r: Row) => {
    if (r.date && r.date !== '0000-00-00') return r.date;
    return tsToISO(r.created_at);
  };

  const delOne = async (id: number) => {
    const ok = await dialog.confirm('Delete', 'Delete this record? This cannot be undone.', 'Delete');
    if (!ok) return;
    await deletePrintHistory([id]);
    load();
  };

  const bulkDelete = async () => {
    if (!selected.size) return;
    const ok = await dialog.confirm('Delete Selected', `Delete ${selected.size} record(s)? This cannot be undone.`, 'Delete');
    if (!ok) return;
    await deletePrintHistory(Array.from(selected));
    setSelected(new Set());
    load();
  };

  const reprint = (r: Row) => {
    const win = openPrintWindow();
    if (!win) return;
    const title = r.type === 'garage' ? 'GARAGE COPY' : 'GATE PASS';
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
        <div class="hdr"><h1>Sarthi Sports Wear</h1><p>Ph: 7620425141 | Mob: 9422107750</p></div>
        <div class="title">${title}</div>
        <div class="meta">
          <div><div class="lbl">No.</div><div class="val">${r.no || ''}</div></div>
          <div><div class="lbl">Date</div><div class="val">${r.date || ''}</div></div>
        </div>
        <table>
          <tr><td class="k">Party Name</td><td>${r.party_name || ''}</td></tr>
          <tr><td class="k">Garage Name</td><td>${r.garage_name || ''}</td></tr>
          <tr><td class="k">Parcel No.</td><td>${r.parcel_no || ''}</td></tr>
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

  return (
    <div className="min-h-screen bg-zinc-950 font-barlow text-white">
      <TopNav />
      <main className="mx-auto max-w-[1500px] px-6 py-8 max-sm:px-3 max-sm:py-4">
        <div className="mb-6 flex items-center justify-between max-sm:mb-4 max-sm:gap-2">
          <h1 className="text-3xl font-bold text-cyan-300 max-sm:text-xl">Garage / Gate Pass History</h1>
          <span className="font-tech rounded-full bg-zinc-800 px-5 py-2 text-lg text-white max-sm:shrink-0 max-sm:px-3 max-sm:py-1 max-sm:text-xs"><Clock /></span>
        </div>

        <div className="mb-6 grid grid-cols-3 gap-5 max-sm:mb-4 max-sm:gap-2">
          {[
            { label: 'Total Records', value: stats.total },
            { label: 'Garage Copies', value: stats.garage },
            { label: 'Gate Passes', value: stats.gatepass },
          ].map((s) => (
            <div key={s.label} className="rounded-2xl border-2 border-zinc-700 bg-zinc-900 p-6 text-center max-sm:border max-sm:px-1 max-sm:py-3">
              <div className="font-tech text-4xl font-bold text-cyan-300 max-sm:text-2xl">{s.value}</div>
              <div className="mt-1 text-base font-semibold uppercase tracking-wide text-white max-sm:text-[10px] max-sm:tracking-normal max-sm:text-zinc-400">{s.label}</div>
            </div>
          ))}
        </div>

        <div className="mb-6 rounded-2xl border-2 border-zinc-700 bg-zinc-900 p-6 max-sm:mb-4 max-sm:border max-sm:p-3">
          <div className="flex flex-wrap items-center gap-4 max-sm:gap-3">
            <div className="flex gap-2 max-sm:grid max-sm:w-full max-sm:grid-cols-3">
              {(['all', 'date', 'month'] as const).map((v) => (
                <button key={v} onClick={() => setView(v)}
                  className={`rounded-lg px-5 py-2 text-lg max-sm:px-1 max-sm:py-2.5 max-sm:text-sm ${view === v ? 'bg-cyan-500 font-bold text-black' : 'border-2 border-zinc-600 bg-zinc-800 text-white hover:bg-zinc-700'}`}>
                  {v === 'all' ? 'All' : v === 'date' ? 'By Date' : 'By Month'}
                </button>
              ))}
            </div>
            {view === 'date' && (
              <div className="flex items-center gap-3 text-lg text-white max-sm:grid max-sm:w-full max-sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] max-sm:gap-2 max-sm:text-sm">
                <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className={inputCls} />
                <span>to</span>
                <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className={inputCls} />
              </div>
            )}
            {view === 'month' && (
              <div className="flex items-center gap-3 text-lg text-white max-sm:grid max-sm:w-full max-sm:grid-cols-2 max-sm:gap-2">
                <select value={month} onChange={(e) => setMonth(Number(e.target.value))} className={inputCls}>
                  {MONTHS.map((m, i) => (
                    <option key={m} value={i + 1}>{m}</option>
                  ))}
                </select>
                <input type="number" value={year} onChange={(e) => setYear(Number(e.target.value))} className={`${inputCls} w-32 max-sm:w-full`} />
              </div>
            )}
            <div className="ml-auto flex gap-2 max-sm:ml-0 max-sm:grid max-sm:w-full max-sm:grid-cols-3">
              {(['all', 'garage', 'gatepass'] as const).map((t) => (
                <button key={t} onClick={() => setTypeFilter(t)}
                  className={`rounded-lg px-5 py-2 text-lg max-sm:px-1 max-sm:py-2.5 max-sm:text-sm ${typeFilter === t ? 'bg-cyan-500 font-bold text-black' : 'border-2 border-zinc-600 bg-zinc-800 text-white hover:bg-zinc-700'}`}>
                  {t === 'all' ? 'All' : t === 'garage' ? 'Garage Copy' : 'Gate Pass'}
                </button>
              ))}
            </div>
            <div className="relative max-sm:min-w-0 max-sm:flex-1">
              <Search className="absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-zinc-300" />
              <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search…" className={`${inputCls} w-72 pl-11 max-sm:w-full max-sm:pl-11`} />
              {search && (
                <button onClick={() => setSearch('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-base text-zinc-300 hover:text-white">✕</button>
              )}
            </div>
            <button onClick={() => setBulk((b) => !b)} className={`rounded-lg px-5 py-2 text-lg max-sm:min-h-11 max-sm:px-4 ${bulk ? 'bg-cyan-500 font-bold text-black' : 'border-2 border-zinc-600 bg-zinc-800 text-white hover:bg-zinc-700'}`}>
              ⋯
            </button>
          </div>
          {bulk && (
            <div className="mt-4 flex flex-wrap items-center gap-3 text-base max-sm:grid max-sm:grid-cols-2 max-sm:gap-2 max-sm:text-sm">
              <button onClick={() => setSelected(new Set(filtered.map((r) => r.id)))} className="rounded-lg border-2 border-zinc-600 bg-zinc-800 px-4 py-2 hover:bg-zinc-700">Select All</button>
              <button onClick={() => setSelected(new Set())} className="rounded-lg border-2 border-zinc-600 bg-zinc-800 px-4 py-2 hover:bg-zinc-700">Deselect All</button>
              <span className="text-white max-sm:col-span-2 max-sm:row-start-1 max-sm:text-center">Selected: {selected.size}</span>
              <button onClick={bulkDelete} className="rounded-lg bg-red-600 px-4 py-2 font-semibold text-white hover:bg-red-500">Delete Selected</button>
              <button onClick={() => { setSelected(new Set()); setBulk(false); }} className="rounded-lg border-2 border-zinc-600 bg-zinc-800 px-4 py-2 hover:bg-zinc-700">Clear</button>
            </div>
          )}
        </div>

        <div className="overflow-x-auto rounded-2xl border-2 border-zinc-700 bg-zinc-900 max-sm:overflow-visible max-sm:border-0 max-sm:bg-transparent">
          <table className="w-full text-lg sm:min-w-[900px] max-sm:block max-sm:text-sm">
            <thead className="max-sm:hidden">
              <tr className="border-b-2 border-zinc-700 bg-zinc-800 text-left text-base font-semibold uppercase tracking-wide text-white">
                {bulk && <th className="w-12 px-3 py-4" />}
                <th className="w-14 px-4 py-4">#</th>
                <th className="px-4 py-4">Type</th>
                <th className="px-4 py-4">No.</th>
                <th className="px-4 py-4">Date</th>
                <th className="px-4 py-4">Party Name</th>
                <th className="px-4 py-4">Parcel No.</th>
                <th className="px-4 py-4">Garage Name</th>
                <th className="px-4 py-4">Action</th>
              </tr>
            </thead>
            <tbody className="max-sm:block">
              {filtered.length === 0 && (
                <tr className="max-sm:block"><td colSpan={9} className="max-sm:block px-4 py-10 text-center text-white">No records found.</td></tr>
              )}
              {filtered.map((r, i) => (
                <tr key={r.id} className={`border-b border-zinc-700 ${i % 2 ? 'bg-zinc-900' : 'bg-zinc-900/60'} max-sm:mb-3 max-sm:grid max-sm:grid-cols-2 max-sm:rounded-xl max-sm:border max-sm:bg-zinc-900 max-sm:py-1 max-sm:shadow-lg`}>
                  {bulk && (
                    <td className="px-3 py-3 max-sm:col-span-2 max-sm:order-[-2] max-sm:px-3 max-sm:py-2">
                      <input type="checkbox" className="h-5 w-5" checked={selected.has(r.id)} onChange={() => setSelected((cur) => { const n = new Set(cur); if (n.has(r.id)) n.delete(r.id); else n.add(r.id); return n; })} />
                    </td>
                  )}
                  <td className="px-4 py-3 font-tech text-zinc-200 max-sm:hidden">{i + 1}</td>
                  <td className="px-4 py-3 max-sm:order-[-1] max-sm:border-b max-sm:border-zinc-800 max-sm:px-3">
                    <span className={`rounded-lg px-3 py-1 text-base font-semibold ${r.type === 'garage' ? 'bg-amber-500/20 text-amber-300' : 'bg-sky-500/20 text-sky-300'}`}>
                      {r.type === 'garage' ? 'Garage Copy' : 'Gate Pass'}
                    </span>
                  </td>
                  <td className="px-4 py-3 font-tech font-semibold text-cyan-300 max-sm:order-[-1] max-sm:border-b max-sm:border-zinc-800 max-sm:px-3 max-sm:text-right max-sm:text-base">{r.no || '—'}</td>
                  <td className="px-4 py-3 max-sm:min-w-0 max-sm:break-words max-sm:px-3 max-sm:py-2 max-sm:before:block max-sm:before:font-barlow max-sm:before:text-[10px] max-sm:before:font-semibold max-sm:before:uppercase max-sm:before:text-zinc-500 max-sm:before:content-['Date']">{rowDate(r)}</td>
                  <td className="px-4 py-3 max-sm:min-w-0 max-sm:break-words max-sm:px-3 max-sm:py-2 max-sm:before:block max-sm:before:font-barlow max-sm:before:text-[10px] max-sm:before:font-semibold max-sm:before:uppercase max-sm:before:text-zinc-500 max-sm:before:content-['Party_Name']">{r.party_name || '—'}</td>
                  <td className="px-4 py-3 max-sm:min-w-0 max-sm:break-words max-sm:px-3 max-sm:py-2 max-sm:before:block max-sm:before:font-barlow max-sm:before:text-[10px] max-sm:before:font-semibold max-sm:before:uppercase max-sm:before:text-zinc-500 max-sm:before:content-['Parcel_No.']">{r.parcel_no || '—'}</td>
                  <td className="px-4 py-3 max-sm:min-w-0 max-sm:break-words max-sm:px-3 max-sm:py-2 max-sm:before:block max-sm:before:font-barlow max-sm:before:text-[10px] max-sm:before:font-semibold max-sm:before:uppercase max-sm:before:text-zinc-500 max-sm:before:content-['Garage_Name']">{r.garage_name || '—'}</td>
                  <td className="px-4 py-3 max-sm:col-span-2 max-sm:border-t max-sm:border-zinc-800 max-sm:px-3 max-sm:py-2">
                    <div className="flex gap-2">
                      <button onClick={() => reprint(r)} className="rounded-lg border-2 border-zinc-600 bg-zinc-800 px-3 py-2 hover:bg-zinc-700 max-sm:flex max-sm:flex-1 max-sm:justify-center max-sm:border max-sm:py-2.5" title="Reprint"><Printer className="h-5 w-5" /></button>
                      <button onClick={() => delOne(r.id)} className="rounded-lg bg-red-600/80 px-3 py-2 text-lg text-white hover:bg-red-500 max-sm:flex-1 max-sm:text-base" title="Delete">✕</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </main>
    </div>
  );
}