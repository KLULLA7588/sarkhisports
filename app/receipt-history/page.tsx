'use client';

import { useEffect, useMemo, useState } from 'react';
import { Printer, Search } from 'lucide-react';
import TopNav from '@/components/top-nav';
import { Clock } from '@/components/clock';
import { useDialog } from '@/components/dialog-provider';
import { RECEIPT_MODES } from '@/lib/constants';
import { moneyINR, currentMonth } from '@/lib/dates';
import { loadReceiptHistory, deleteReceiptRecords, printReceipt, type ReceiptRecord } from '@/lib/receipt';

const inputCls =
  'w-full rounded border border-zinc-700 bg-zinc-800 px-2 py-1.5 text-sm text-zinc-100 outline-none focus:border-cyan-500 max-sm:min-h-11 max-sm:min-w-0 max-sm:rounded-lg max-sm:text-base';

const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];

const MODE_COLORS: Record<string, string> = {
  Cash: 'bg-emerald-500/20 text-emerald-300',
  UPI: 'bg-sky-500/20 text-sky-300',
  Card: 'bg-violet-500/20 text-violet-300',
  Cheque: 'bg-amber-500/20 text-amber-300',
  Online: 'bg-cyan-500/20 text-cyan-300',
  'NEFT/RTGS': 'bg-orange-500/20 text-orange-300',
  Other: 'bg-zinc-500/20 text-zinc-300',
};

export default function ReceiptHistoryPage() {
  const dialog = useDialog();
  const [rows, setRows] = useState<ReceiptRecord[]>([]);
  const [view, setView] = useState<'all' | 'date' | 'month'>('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [month, setMonth] = useState(Number(currentMonth().slice(5, 7)));
  const [year, setYear] = useState(Number(currentMonth().slice(0, 4)));
  const [modeFilter, setModeFilter] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [selectMode, setSelectMode] = useState(false);
  const [selected, setSelected] = useState<Set<number>>(new Set());

  useEffect(() => {
    loadReceiptHistory()
      .then(setRows)
      .catch((e) => dialog.alert('COULD NOT LOAD', e.message, 'warn'));
  }, []);

  const filtered = useMemo(() => {
    let out = rows;
    if (view === 'date' && fromDate && toDate) {
      out = out.filter((r) => r.date >= fromDate && r.date <= toDate);
    }
    if (view === 'month') {
      const prefix = `${year}-${String(month).padStart(2, '0')}`;
      out = out.filter((r) => r.date.startsWith(prefix));
    }
    if (modeFilter !== 'all') {
      out = out.filter((r) => r.payments.some((p) => p.mode === modeFilter));
    }
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      out = out.filter(
        (r) =>
          r.billNo.toLowerCase().includes(q) ||
          r.customer.toLowerCase().includes(q) ||
          r.receiptNo.toLowerCase().includes(q) ||
          String(r.netAmount).includes(q) ||
          String(r.amountPaid).includes(q) ||
          r.dateFormatted.includes(q)
      );
    }
    return out;
  }, [rows, view, fromDate, toDate, month, year, modeFilter, search]);

  const totalCollected = useMemo(() => rows.reduce((s, r) => s + (r.amountPaid || 0), 0), [rows]);

  const removeRows = async (list: ReceiptRecord[]) => {
    try {
      await deleteReceiptRecords(list.map((r) => r.id!));
      setRows(await loadReceiptHistory());
      setSelected(new Set());
    } catch (e) {
      await dialog.alert('NOT DELETED', e instanceof Error ? e.message : 'Delete failed', 'warn');
    }
  };

  const delOne = async (idx: number) => {
    const ok = await dialog.confirm('Delete', 'Delete this receipt record? This cannot be undone.', 'Delete');
    if (!ok) return;
    await removeRows([rows[idx]]);
  };

  const delSelected = async () => {
    if (!selected.size) return;
    const ok = await dialog.confirm('Delete Selected', `Delete ${selected.size} receipt(s)? This cannot be undone.`, 'Delete');
    if (!ok) return;
    await removeRows(rows.filter((_, i) => selected.has(i)));
  };

  const clearAll = async () => {
    const ok = await dialog.confirm('Clear All History', 'Delete ALL receipt history? This cannot be undone.', 'Delete All');
    if (!ok) return;
    await removeRows(rows);
  };

  const reprint = (r: ReceiptRecord) => printReceipt(r);

  return (
    <div className="min-h-screen bg-zinc-950 font-barlow text-zinc-100">
      <TopNav />
      <main className="mx-auto max-w-7xl px-4 py-5 max-sm:px-3 max-sm:py-4">
        <div className="mb-4 flex items-center justify-between">
          <h1 className="text-lg font-semibold text-cyan-300 max-sm:text-xl max-sm:tracking-tight">Receipt History</h1>
          <span className="font-tech text-xs text-zinc-500"><Clock /></span>
        </div>

        <div className="mb-4 grid grid-cols-3 gap-3 max-sm:grid-cols-2 max-sm:gap-2">
          <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-4 text-center max-sm:p-3">
            <div className="font-tech text-2xl font-bold text-cyan-300">{rows.length}</div>
            <div className="text-xs uppercase text-zinc-500">Total Records</div>
          </div>
          <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-4 text-center max-sm:order-first max-sm:col-span-2 max-sm:p-4">
            <div className="font-tech text-2xl font-bold text-emerald-300">{moneyINR(totalCollected)}</div>
            <div className="text-xs uppercase text-zinc-500">Total Collected</div>
          </div>
          <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-4 text-center max-sm:p-3">
            <div className="font-tech text-2xl font-bold text-cyan-300">{filtered.length}</div>
            <div className="text-xs uppercase text-zinc-500">Filtered Count</div>
          </div>
        </div>

        <div className="mb-4 rounded-xl border border-zinc-800 bg-zinc-900 p-4">
          <div className="flex flex-wrap items-center gap-2 max-sm:gap-3">
            <div className="flex gap-1 max-sm:grid max-sm:w-full max-sm:grid-cols-3">
              {(['all', 'date', 'month'] as const).map((v) => (
                <button key={v} onClick={() => setView(v)}
                  className={`rounded px-3 py-1 max-sm:rounded-lg max-sm:py-2.5 text-xs ${view === v ? 'bg-cyan-500 font-semibold text-black' : 'bg-zinc-800 text-zinc-300 hover:bg-zinc-700'}`}>
                  {v === 'all' ? 'All' : v === 'date' ? 'By Date' : 'By Month'}
                </button>
              ))}
            </div>
            {view === 'date' && (
              <div className="flex items-center gap-2 text-xs text-zinc-400 max-sm:grid max-sm:w-full max-sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
                <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className={inputCls} />
                <span>to</span>
                <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className={inputCls} />
              </div>
            )}
            {view === 'month' && (
              <div className="flex items-center gap-2 text-xs text-zinc-400 max-sm:grid max-sm:w-full max-sm:grid-cols-2">
                <select value={month} onChange={(e) => setMonth(Number(e.target.value))} className={inputCls}>
                  {MONTHS.map((m, i) => (
                    <option key={m} value={i + 1}>{m}</option>
                  ))}
                </select>
                <input type="number" value={year} onChange={(e) => setYear(Number(e.target.value))} className={`${inputCls} w-24 max-sm:w-full`} />
              </div>
            )}
            <select value={modeFilter} onChange={(e) => setModeFilter(e.target.value)} className={`${inputCls} w-40 max-sm:w-full`}>
              <option value="all">All payment types</option>
              {RECEIPT_MODES.map((m) => (
                <option key={m} value={m}>{m}</option>
              ))}
            </select>
            <div className="relative ml-auto max-sm:ml-0 max-sm:min-w-0 max-sm:flex-1">
              <Search className="absolute left-2 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
              <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search…" className={`${inputCls} w-56 pl-8 max-sm:w-full`} />
            </div>
            <button onClick={() => setSelectMode((s) => !s)} className={`rounded px-3 py-1.5 max-sm:min-h-11 max-sm:rounded-lg max-sm:px-4 text-xs ${selectMode ? 'bg-cyan-500 font-semibold text-black' : 'bg-zinc-800 text-zinc-300 hover:bg-zinc-700'}`}>
              Select
            </button>
          </div>
          {selectMode && (
            <div className="mt-3 flex flex-wrap items-center gap-2 text-xs max-sm:grid max-sm:grid-cols-2">
              <button onClick={() => setSelected(new Set(filtered.map((_, i) => rows.indexOf(filtered[i]))))} className="rounded bg-zinc-800 px-2 py-1 hover:bg-zinc-700 max-sm:rounded-lg max-sm:py-2.5">Select All</button>
              <button onClick={() => setSelected(new Set())} className="rounded bg-zinc-800 px-2 py-1 hover:bg-zinc-700 max-sm:rounded-lg max-sm:py-2.5">Deselect All</button>
              <span className="text-zinc-400 max-sm:col-span-2 max-sm:row-start-1 max-sm:text-center">Selected: {selected.size}</span>
              <button onClick={delSelected} className="rounded bg-red-600 px-2 py-1 text-white hover:bg-red-500 max-sm:rounded-lg max-sm:py-2.5">Delete Selected</button>
              <button onClick={clearAll} className="rounded bg-red-900 px-2 py-1 text-red-200 hover:bg-red-800 max-sm:rounded-lg max-sm:py-2.5">Clear all history</button>
            </div>
          )}
        </div>

        <p className="mb-2 text-xs text-zinc-500">
          {view === 'all' && modeFilter === 'all' && !search
            ? 'Showing all records'
            : `Filters active — showing ${filtered.length} of ${rows.length} records`}
        </p>

        <div className="overflow-x-auto rounded-xl border border-zinc-800 bg-zinc-900 max-sm:overflow-visible max-sm:border-0 max-sm:bg-transparent">
          <table className="w-full text-sm sm:min-w-[860px] max-sm:block">
            <thead className="max-sm:hidden">
              <tr className="border-b border-zinc-800 text-left text-[11px] uppercase text-zinc-500">
                {selectMode && <th className="w-10 px-2 py-2" />}
                <th className="w-10 px-3 py-2">#</th>
                <th className="px-3 py-2">Receipt</th>
                <th className="px-3 py-2">Bill No.</th>
                <th className="px-3 py-2">Date</th>
                <th className="px-3 py-2">Customer</th>
                <th className="px-3 py-2">Modes</th>
                <th className="px-3 py-2 text-right">Net</th>
                <th className="px-3 py-2 text-right">Paid</th>
                <th className="px-3 py-2 text-right">Due</th>
                <th className="px-3 py-2">Action</th>
              </tr>
            </thead>
            <tbody className="max-sm:block">
              {filtered.length === 0 && (
                <tr className="max-sm:block"><td colSpan={11} className="max-sm:block px-3 py-8 text-center text-zinc-500">No receipts found.</td></tr>
              )}
              {filtered.map((r) => {
                const idx = rows.indexOf(r);
                return (
                  <tr key={r.savedAt + r.billNo} className="border-b border-zinc-800/60 max-sm:mb-3 max-sm:grid max-sm:grid-cols-6 max-sm:rounded-xl max-sm:border max-sm:border-zinc-800 max-sm:bg-zinc-900 max-sm:p-1 max-sm:shadow-lg">
                    {selectMode && (
                      <td className="px-2 py-2 max-sm:col-span-6 max-sm:order-[-2] max-sm:px-2">
                        <input
                          type="checkbox"
                          className="max-sm:h-5 max-sm:w-5"
                          checked={selected.has(idx)}
                          onChange={() => setSelected((cur) => { const n = new Set(cur); if (n.has(idx)) n.delete(idx); else n.add(idx); return n; })}
                        />
                      </td>
                    )}
                    <td className="px-3 py-2 font-tech text-zinc-500 max-sm:min-w-0 max-sm:break-words max-sm:px-2 max-sm:col-span-2 max-sm:text-xs max-sm:before:block max-sm:before:font-barlow max-sm:before:text-[10px] max-sm:before:font-semibold max-sm:before:uppercase max-sm:before:text-zinc-500 max-sm:before:content-['Receipt']">{r.receiptNo}</td>
                    <td className="px-3 py-2 font-tech text-cyan-300 max-sm:min-w-0 max-sm:break-words max-sm:px-2 max-sm:col-span-2 max-sm:text-xs max-sm:before:block max-sm:before:font-barlow max-sm:before:text-[10px] max-sm:before:font-semibold max-sm:before:uppercase max-sm:before:text-zinc-500 max-sm:before:content-['Bill_No.']">{r.billNo}</td>
                    <td className="px-3 py-2 font-tech text-cyan-300 max-sm:hidden">{r.billNo}</td>
                    <td className="px-3 py-2 max-sm:min-w-0 max-sm:break-words max-sm:px-2 max-sm:col-span-2 max-sm:text-xs max-sm:before:block max-sm:before:font-barlow max-sm:before:text-[10px] max-sm:before:font-semibold max-sm:before:uppercase max-sm:before:text-zinc-500 max-sm:before:content-['Date']">{r.dateFormatted}</td>
                    <td className="px-3 py-2 max-sm:col-span-6 max-sm:order-[-1] max-sm:border-b max-sm:border-zinc-800 max-sm:px-2 max-sm:text-base max-sm:font-semibold max-sm:break-words">{r.customer}</td>
                    <td className="px-3 py-2 max-sm:col-span-6 max-sm:px-2">
                      <div className="flex flex-wrap gap-1">
                        {r.payments.map((p, i) => (
                          <span key={i} className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${MODE_COLORS[p.mode] || MODE_COLORS.Other}`}>
                            {p.mode} ₹{p.amt.toFixed(0)}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="px-3 py-2 text-right font-tech max-sm:min-w-0 max-sm:break-words max-sm:px-2 max-sm:col-span-2 max-sm:text-left max-sm:before:block max-sm:before:font-barlow max-sm:before:text-[10px] max-sm:before:font-semibold max-sm:before:uppercase max-sm:before:text-zinc-500 max-sm:before:content-['Net']">{r.netAmount.toFixed(2)}</td>
                    <td className="px-3 py-2 text-right font-tech text-emerald-300 max-sm:min-w-0 max-sm:break-words max-sm:px-2 max-sm:col-span-2 max-sm:text-left max-sm:before:block max-sm:before:font-barlow max-sm:before:text-[10px] max-sm:before:font-semibold max-sm:before:uppercase max-sm:before:text-zinc-500 max-sm:before:content-['Paid']">{r.amountPaid.toFixed(2)}</td>
                    <td className="px-3 py-2 text-right font-tech text-red-300 max-sm:min-w-0 max-sm:break-words max-sm:px-2 max-sm:col-span-2 max-sm:text-left max-sm:before:block max-sm:before:font-barlow max-sm:before:text-[10px] max-sm:before:font-semibold max-sm:before:uppercase max-sm:before:text-zinc-500 max-sm:before:content-['Due']">{r.balance.toFixed(2)}</td>
                    <td className="px-3 py-2 max-sm:col-span-6 max-sm:border-t max-sm:border-zinc-800 max-sm:px-2">
                      <div className="flex gap-1 max-sm:gap-2">
                        <button onClick={() => reprint(r)} className="rounded bg-zinc-800 px-2 py-1 text-xs hover:bg-zinc-700 max-sm:flex max-sm:flex-1 max-sm:justify-center max-sm:rounded-lg max-sm:py-3" title="Reprint"><Printer className="h-3.5 w-3.5" /></button>
                        <button onClick={() => delOne(idx)} className="rounded bg-red-600/80 px-2 py-1 text-xs text-white hover:bg-red-500 max-sm:flex-1 max-sm:rounded-lg max-sm:py-2.5" title="Delete">✕</button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </main>
    </div>
  );
}