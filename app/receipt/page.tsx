'use client';

import { useEffect, useMemo, useState } from 'react';
import { Printer, Check, RotateCcw } from 'lucide-react';
import TopNav from '@/components/top-nav';
import { Clock } from '@/components/clock';
import { useDialog } from '@/components/dialog-provider';
import { RECEIPT_MODES } from '@/lib/constants';
import { pad, toDMYDash, zonedParts, TIMEZONE } from '@/lib/dates';
import { saveReceiptRecord, printReceipt } from '@/lib/receipt';
import type { ReceiptPayment, ReceiptRecord } from '@/lib/receipt';

const inputCls =
  'w-full rounded border border-zinc-700 bg-zinc-800 px-2 py-1.5 text-sm text-zinc-100 outline-none focus:border-cyan-500';

export default function ReceiptPage() {
  const dialog = useDialog();
  const [date, setDate] = useState('');
  const [seq, setSeq] = useState('');
  const [customer, setCustomer] = useState('');
  const [netAmount, setNetAmount] = useState('');
  const [pays, setPays] = useState<ReceiptPayment[]>([{ mode: 'Cash', amt: '' }]);
  const [summary, setSummary] = useState<string | null>(null);

  const billNo = useMemo(() => {
    const n = Number(seq);
    if (!seq || n < 1) return '';
    const y = date ? date.slice(0, 4) : String(zonedParts(new Date(), TIMEZONE).y);
    return `INV-${y}-${pad(n, 3)}`;
  }, [seq, date]);

  const paid = pays.reduce((s, p) => s + (p.mode && Number(p.amt) > 0 ? Number(p.amt) : 0), 0);
  const balance = Math.max(0, (Number(netAmount) || 0) - paid);

  const initCounters = () => {
    const seqStore = Number(localStorage.getItem('ssw_receipt_no') || localStorage.getItem('ssw_bill_no') || '0') + 1;
    setSeq(String(seqStore));
    localStorage.setItem('ssw_receipt_no', String(seqStore));
    localStorage.setItem('ssw_bill_no', String(seqStore));
  };

  useEffect(() => {
    setDate(todayISOLocal());
    initCounters();
  }, []);

  const bumpCounter = () => {
    const next = Number(localStorage.getItem('ssw_receipt_no') || '0') + 1;
    localStorage.setItem('ssw_receipt_no', String(next));
    localStorage.setItem('ssw_bill_no', String(next));
    setSeq(String(next));
  };

  const buildRecord = (savedVia: 'print' | 'done'): ReceiptRecord => {
    const { y, m, d } = zonedParts(new Date(), TIMEZONE);
    return {
      receiptNo: pad(Number(seq) || 0, 3),
      billNo,
      date,
      dateFormatted: toDMYDash(date),
      customer,
      payments: pays.filter((p) => p.mode && Number(p.amt) > 0).map((p) => ({ mode: p.mode, amt: Number(p.amt) })),
      amountPaid: paid,
      netAmount: Number(netAmount) || 0,
      balance,
      printedAt: `${pad(d, 2)}-${pad(m, 2)}-${y}`,
      savedAt: new Date().toISOString(),
      savedVia,
    };
  };

  const validate = async (): Promise<boolean> => {
    const errors: string[] = [];
    if (!billNo) errors.push('Bill No. is required');
    if (!date) errors.push('Date is required');
    if (!customer.trim()) errors.push('Customer Name is required');
    if ((Number(netAmount) || 0) <= 0) errors.push('Total Amount must be greater than 0');
    if (!pays.some((p) => p.mode && Number(p.amt) > 0)) errors.push('PAYMENT REQUIRED — add at least one payment mode with an amount');
    if (errors.length) {
      await dialog.alert(
        'VALIDATION ERROR',
        <ul className="list-disc pl-4">{errors.map((e) => <li key={e}>{e}</li>)}</ul>,
        'warn'
      );
      return false;
    }
    return true;
  };

  const doPrint = async () => {
    if (!(await validate())) return;
    const rec = buildRecord('print');
    printReceipt(rec);
    try {
      await saveReceiptRecord(rec);
    } catch (e) {
      await dialog.alert('NOT SAVED', e instanceof Error ? e.message : 'Save failed', 'warn');
    }
  };

  const doDone = async () => {
    if (!(await validate())) return;
    const rec = buildRecord('done');
    try {
      await saveReceiptRecord(rec);
    } catch (e) {
      await dialog.alert('NOT SAVED', e instanceof Error ? e.message : 'Save failed', 'warn');
      return;
    }
    const modes = rec.payments.map((p) => p.mode).join(', ');
    await dialog.alert(
      'Receipt Saved',
      <div className="space-y-1">
        <div className="font-tech text-cyan-300">{rec.billNo}</div>
        <div>{rec.customer}</div>
        <div className="text-zinc-400">{modes}</div>
        <div>Total: ₹ {rec.netAmount.toFixed(2)} · Due: ₹ {rec.balance.toFixed(2)}</div>
      </div>,
      'ok'
    );
    setSummary(`${rec.billNo} | ${rec.customer}`);
    startFresh();
  };

  const startFresh = () => {
    setCustomer('');
    setNetAmount('');
    setPays([{ mode: 'Cash', amt: '' }]);
    bumpCounter();
  };

  const clearAll = async () => {
    const ok = await dialog.confirm('Clear All Fields?', 'All entered data will be erased.', 'Clear');
    if (!ok) return;
    startFresh();
  };

  return (
    <div className="min-h-screen bg-zinc-950 font-barlow text-zinc-100">
      <TopNav />
      <main className="mx-auto max-w-3xl px-4 py-6" style={{ zoom: 1.2 }}>
        <div className="mb-4 flex items-center justify-between">
          <h1 className="text-lg font-semibold text-cyan-300">Payment Receipt</h1>
          <span className="font-tech text-xs text-zinc-500"><Clock /></span>
        </div>
        {summary && (
          <div className="mb-3 rounded-lg border border-emerald-700 bg-emerald-900/40 px-4 py-2 text-sm text-emerald-300">
            Saved: {summary}
          </div>
        )}
        <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-5">
          <div className="grid gap-3 sm:grid-cols-2">
            <label>
              <span className="mb-1 block text-[10px] uppercase text-zinc-500">Bill No.</span>
              <input value={billNo} readOnly className={`${inputCls} font-tech text-cyan-300`} placeholder="—" />
            </label>
            <label>
              <span className="mb-1 block text-[10px] uppercase text-zinc-500">Date</span>
              <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={inputCls} />
            </label>
            <label>
              <span className="mb-1 block text-[10px] uppercase text-zinc-500">Customer Name</span>
              <input value={customer} onChange={(e) => setCustomer(e.target.value)} className={inputCls} />
            </label>
            <label>
              <span className="mb-1 block text-[10px] uppercase text-zinc-500">Total Amount ₹ (net_amount)</span>
              <input type="number" min="0" value={netAmount} onChange={(e) => setNetAmount(e.target.value)} className={`${inputCls} text-right`} />
            </label>
          </div>

          <h3 className="mb-2 mt-5 text-xs uppercase tracking-wide text-zinc-500">Payment Modes</h3>
          {pays.map((p, i) => (
            <div key={i} className="mb-2 flex items-center gap-2">
              <select
                value={p.mode}
                onChange={(e) => setPays((cur) => cur.map((x, j) => (j === i ? { ...x, mode: e.target.value } : x)))}
                className={`${inputCls} w-40`}
              >
                <option value="">Mode…</option>
                {RECEIPT_MODES.map((m) => (
                  <option key={m} value={m}>{m}</option>
                ))}
              </select>
              <input
                type="number"
                min="0"
                value={p.amt}
                onChange={(e) => setPays((cur) => cur.map((x, j) => (j === i ? { ...x, amt: e.target.value } : x)))}
                placeholder="0.00"
                className={`${inputCls} text-right`}
              />
              {pays.length > 1 && (
                <button onClick={() => setPays((cur) => cur.filter((_, j) => j !== i))} className="rounded p-1 text-zinc-500 hover:bg-red-500/20 hover:text-red-400">✕</button>
              )}
            </div>
          ))}
          <button
            onClick={() => setPays((cur) => [...cur, { mode: '', amt: '' }])}
            className="text-xs text-cyan-400 hover:text-cyan-300"
          >
            + Add Payment Mode
          </button>

          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            <div className="flex justify-between rounded bg-zinc-800/60 px-3 py-2 text-sm">
              <span className="text-zinc-400">Amount Paid</span>
              <span className="font-tech font-bold text-emerald-400">₹ {paid.toFixed(2)}</span>
            </div>
            <div className="flex justify-between rounded bg-zinc-800/60 px-3 py-2 text-sm">
              <span className="text-zinc-400">Balance Due</span>
              <span className={`font-tech font-bold ${balance > 0 ? 'text-red-400' : 'text-emerald-400'}`}>₹ {balance.toFixed(2)}</span>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap gap-2">
            <button onClick={doPrint} className="inline-flex items-center gap-1.5 rounded bg-cyan-500 px-4 py-2 text-xs font-semibold text-black hover:bg-cyan-400">
              <Printer className="h-4 w-4" /> 🖨 PRINT
            </button>
            <button onClick={doDone} className="inline-flex items-center gap-1.5 rounded bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500">
              <Check className="h-4 w-4" /> ✔ DONE
            </button>
            <button onClick={clearAll} className="inline-flex items-center gap-1.5 rounded bg-zinc-800 px-4 py-2 text-xs font-semibold text-zinc-100 hover:bg-zinc-700">
              <RotateCcw className="h-4 w-4" /> ↺ CLEAR
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}

function todayISOLocal(): string {
  const { y, m, d } = zonedParts(new Date(), TIMEZONE);
  return `${y}-${pad(m, 2)}-${pad(d, 2)}`;
}