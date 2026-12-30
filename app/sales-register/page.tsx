'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { CalendarDays, CalendarRange, Search } from 'lucide-react';
import TopNav from '@/components/top-nav';
import { Clock } from '@/components/clock';
import { useDialog } from '@/components/dialog-provider';
import { todayISO, toDMY, currentMonth, moneyINR } from '@/lib/dates';
import { deleteOrders } from '@/app/actions';
import { readCache, writeCache } from '@/lib/fast-list';

const inputCls =
  'w-full rounded border border-zinc-700 bg-zinc-800 px-2 py-1.5 text-sm text-zinc-100 outline-none focus:border-cyan-500 max-sm:min-h-10 max-sm:min-w-0 max-sm:text-base';

type OrderRow = {
  id: number;
  invoice_no: string;
  customer_name: string;
  order_date: string | null;
  delivery_date: string | null;
  advance_date: string | null;
  product: string | null;
  size: string | null;
  pattern: string | null;
  fabric: string | null;
  color: string | null;
  quantity: number | null;
  price: number | null;
  total: number | null;
  gross_amount: number | null;
  net_amount: number | null;
  payment_mode: string | null;
  discount_pct: number | null;
  discount_flat: number | null;
  extra_charges: number | null;
  print_charges: number | null;
  bill_status: string | null;
  remarks: string | null;
  size_rate_json: { product?: string; sizes?: { size: string; qty: number }[] }[] | null;
};

const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];

export default function SalesRegisterPage() {
  const dialog = useDialog();
  const router = useRouter();
  const params = useSearchParams();
  const [rows, setRows] = useState<OrderRow[]>([]);
  const [tab, setTab] = useState<'date' | 'month'>((params.get('tab') as 'date' | 'month') || 'date');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [month, setMonth] = useState(Number(currentMonth().slice(5, 7)));
  const [year, setYear] = useState(Number(currentMonth().slice(0, 4)));
  const [flash, setFlash] = useState(params.get('msg') || '');
  const [bulk, setBulk] = useState(false);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [search, setSearch] = useState('');

  useEffect(() => {
    const t = todayISO();
    setFromDate(params.get('from') || t);
    setToDate(params.get('to') || t);
    const saved = readCache<OrderRow[]>('ssw_cache_orders');
    if (saved) setRows(saved);
    fetch('/api/orders/list', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : { rows: [] }))
      .then((d) => { setRows(d.rows || []); writeCache('ssw_cache_orders', d.rows || []); })
      .catch(() => { if (!saved) setRows([]); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filtered = useMemo(() => {
    let out = rows;
    if (tab === 'date' && fromDate && toDate) {
      out = out.filter((r) => (r.order_date || '') >= fromDate && (r.order_date || '') <= toDate);
    }
    if (tab === 'month') {
      const prefix = `${year}-${String(month).padStart(2, '0')}`;
      out = out.filter((r) => (r.order_date || '').startsWith(prefix));
    }
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      out = out.filter(
        (r) =>
          r.invoice_no?.toLowerCase().includes(q) ||
          r.customer_name?.toLowerCase().includes(q) ||
          r.product?.toLowerCase().includes(q)
      );
    }
    return out;
  }, [rows, tab, fromDate, toDate, month, year, search]);

  const rowGross = (r: OrderRow) => {
    if ((r.gross_amount ?? 0) > 0) return r.gross_amount!;
    if ((r.price ?? 0) > 0 && (r.quantity ?? 0) > 0) return r.price! * r.quantity!;
    return r.total ?? 0;
  };
  const rowNet = (r: OrderRow) => ((r.net_amount ?? 0) > 0 ? r.net_amount! : r.total ?? 0);

  const summary = useMemo(() => {
    let qty = 0, gross = 0, net = 0;
    filtered.forEach((r) => {
      qty += r.quantity || 0;
      gross += rowGross(r);
      net += rowNet(r);
    });
    return { qty, gross, disc: gross - net, net };
  }, [filtered]);

  const groups = useMemo(() => {
    const by = (key: (r: OrderRow) => string) => {
      const map = new Map<string, { orders: Set<string>; qty: number; net: number }>();
      filtered.forEach((r) => {
        const k = key(r) || '—';
        const g = map.get(k) || { orders: new Set<string>(), qty: 0, net: 0 };
        g.orders.add(r.invoice_no);
        g.qty += r.quantity || 0;
        g.net += rowNet(r);
        map.set(k, g);
      });
      return [...map.entries()].sort((a, b) => b[1].net - a[1].net);
    };
    return {
      product: by((r) => r.product || '—'),
      date: by((r) => r.order_date || '—'),
      customer: by((r) => r.customer_name || '—'),
    };
  }, [filtered]);

  const monthlyChart = useMemo(() => {
    const vals = Array.from({ length: 12 }, () => 0);
    rows.forEach((r) => {
      const d = r.order_date || '';
      if (d.startsWith(String(year))) {
        const m = Number(d.slice(5, 7));
        if (m >= 1 && m <= 12) vals[m - 1] += rowNet(r);
      }
    });
    return vals;
  }, [rows, year]);

  const sizesText = (r: OrderRow) => {
    const json = r.size_rate_json;
    if (Array.isArray(json) && json.length) {
      const sizes = json.flatMap((j) => j.sizes || []);
      if (sizes.length) return sizes.map((s) => `${s.size}×${s.qty}`).join(', ');
    }
    return r.size || '—';
  };

  const bulkDelete = async () => {
    if (!selected.size) return;
    const ok = await dialog.confirm('Delete Selected', `Delete ${selected.size} order row(s)? This cannot be undone.`, 'Delete');
    if (!ok) return;
    const res = await deleteOrders([...selected]);
    if (res.ok) {
      setSelected(new Set());
      const data = await fetch('/api/orders/list', { cache: 'no-store' }).then((r) => r.json()).catch(() => ({ rows: [] }));
      setRows(data.rows || []);
      writeCache('ssw_cache_orders', data.rows || []);
      setFlash('Deleted successfully');
    } else {
      setFlash(`Error: ${res.error}`);
    }
    setTimeout(() => setFlash(''), 5000);
  };

  const maxMonth = Math.max(...monthlyChart, 1);

  return (
    <div className="min-h-screen bg-zinc-950 font-barlow text-zinc-100">
      <TopNav />
      <main className="mx-auto max-w-[1500px] px-4 py-5 max-sm:px-2 max-sm:py-3">
        <div className="mb-4 flex items-center justify-between max-sm:flex-col max-sm:items-stretch max-sm:gap-2">
          <div className="flex gap-1 max-sm:grid max-sm:grid-cols-2">
            <button onClick={() => setTab('date')}
              className={`inline-flex items-center gap-1.5 max-sm:justify-center max-sm:px-2 rounded px-4 py-2 text-sm ${tab === 'date' ? 'bg-zinc-900 font-semibold text-cyan-300' : 'text-zinc-400 hover:bg-zinc-900'}`}>
              <CalendarDays className="h-4 w-4" /> 📅 By Date
            </button>
            <button onClick={() => setTab('month')}
              className={`inline-flex items-center gap-1.5 max-sm:justify-center max-sm:px-2 rounded px-4 py-2 text-sm ${tab === 'month' ? 'bg-zinc-900 font-semibold text-cyan-300' : 'text-zinc-400 hover:bg-zinc-900'}`}>
              <CalendarRange className="h-4 w-4" /> 📆 By Month
            </button>
          </div>
          <div className="flex items-center gap-2">
            <div className="relative max-sm:min-w-0 max-sm:flex-1">
              <Search className="absolute left-2 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
              <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search invoice, customer, product…" className={`${inputCls} w-64 pl-8 max-sm:w-full`} />
            </div>
            <span className="font-tech text-xs text-zinc-500"><Clock /></span>
          </div>
        </div>

        {flash && (
          <div className="mb-3 rounded-lg border border-cyan-800 bg-cyan-900/30 px-4 py-2 text-sm text-cyan-200">{flash}</div>
        )}

        <div className="mb-4 flex flex-wrap items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-900 p-4">
          {tab === 'date' ? (
            <div className="flex items-center gap-2 text-xs text-zinc-400 max-sm:grid max-sm:w-full max-sm:grid-cols-[auto_minmax(0,1fr)]">
              <span>From</span>
              <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className={inputCls} />
              <span>To</span>
              <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className={inputCls} />
            </div>
          ) : (
            <div className="flex items-center gap-2 text-xs text-zinc-400 max-sm:grid max-sm:w-full max-sm:grid-cols-[auto_minmax(0,1fr)]">
              <select value={month} onChange={(e) => setMonth(Number(e.target.value))} className={`${inputCls} max-sm:col-span-2`}>
                {MONTHS.map((m, i) => (
                  <option key={m} value={i + 1}>{m}</option>
                ))}
              </select>
              <select value={year} onChange={(e) => setYear(Number(e.target.value))} className={`${inputCls} max-sm:col-span-2`}>
                {Array.from({ length: 11 }, (_, i) => year - 5 + i).map((y) => (
                  <option key={y} value={y}>{y}</option>
                ))}
                <option value={year + 1}>{year + 1}</option>
              </select>
            </div>
          )}
          <div className="ml-auto flex flex-wrap gap-3 text-xs max-sm:grid max-sm:w-full max-sm:grid-cols-2 max-sm:gap-2">
            {[
              { label: 'Total Qty', value: String(summary.qty) },
              { label: 'Gross', value: moneyINR(summary.gross) },
              { label: 'Discount', value: moneyINR(summary.disc) },
              { label: 'Net', value: moneyINR(summary.net) },
            ].map((s) => (
              <div key={s.label} className="rounded bg-zinc-800/70 px-3 py-1.5 text-center">
                <div className="font-tech text-sm font-bold text-cyan-300">{s.value}</div>
                <div className="text-[10px] uppercase text-zinc-500">{s.label}</div>
              </div>
            ))}
          </div>
        </div>

        {tab === 'month' && (
          <div className="mb-4 rounded-xl border border-zinc-800 bg-zinc-900 p-4">
            <h3 className="mb-3 text-xs uppercase tracking-wide text-zinc-500">Net Amount by Month — {year}</h3>
            <div className="flex h-52 items-end gap-2 max-sm:gap-0.5">
              {monthlyChart.map((v, i) => (
                <div key={i} className="flex flex-1 flex-col items-center justify-end gap-1 max-sm:min-w-0">
                  <div
                    className="w-full rounded-t bg-cyan-400 transition-all hover:bg-cyan-300"
                    style={{ height: `${Math.round((v / maxMonth) * 140)}px`, minHeight: v > 0 ? '6px' : '0' }}
                    title={`${MONTHS[i]}: ${moneyINR(v)}`}
                  />
                  <span className="text-base font-semibold text-zinc-100 max-sm:text-[9px]">{MONTHS[i].slice(0, 3)}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {bulk && (
          <div className="mb-3 flex flex-wrap items-center gap-2 text-xs">
            <button onClick={() => setSelected(new Set(filtered.map((r) => r.id)))} className="rounded bg-zinc-800 px-2 py-1 max-sm:py-2.5 hover:bg-zinc-700">Select All</button>
            <button onClick={() => setSelected(new Set())} className="rounded bg-zinc-800 px-2 py-1 max-sm:py-2.5 hover:bg-zinc-700">Deselect All</button>
            <span className="text-zinc-400">Selected: {selected.size}</span>
            <button onClick={bulkDelete} className="rounded bg-red-600 px-2 py-1 max-sm:py-2.5 text-white hover:bg-red-500">Delete Selected</button>
            <button onClick={() => { setSelected(new Set()); setBulk(false); }} className="rounded bg-zinc-800 px-2 py-1 max-sm:py-2.5 hover:bg-zinc-700">Clear</button>
          </div>
        )}

        <div className="overflow-x-auto rounded-xl border border-zinc-800 bg-zinc-900 max-sm:overflow-visible">
          <table className="w-full text-xs sm:min-w-[1800px] max-sm:block">
            <thead className="max-sm:block">
              <tr className="border-b border-zinc-800 text-left uppercase text-zinc-500 max-sm:block">
                <th className="w-8 px-2 py-2 cursor-pointer select-none max-sm:block max-sm:w-full max-sm:px-3 max-sm:py-3 max-sm:after:content-['_Bulk_select']" onClick={() => setBulk((b) => !b)} title="Toggle bulk mode">☐</th>
                <th className="px-2 py-2 max-sm:hidden">#</th>
                <th className="px-2 py-2 max-sm:hidden">Invoice</th>
                <th className="px-2 py-2 max-sm:hidden">Customer</th>
                <th className="px-2 py-2 max-sm:hidden">Order Date</th>
                <th className="px-2 py-2 max-sm:hidden">Delivery</th>
                <th className="px-2 py-2 max-sm:hidden">Advance</th>
                <th className="px-2 py-2 max-sm:hidden">Product</th>
                <th className="px-2 py-2 max-sm:hidden">Sizes</th>
                <th className="px-2 py-2 max-sm:hidden">Pattern</th>
                <th className="px-2 py-2 max-sm:hidden">Fabric</th>
                <th className="px-2 py-2 max-sm:hidden">Color</th>
                <th className="px-2 py-2 text-right max-sm:hidden">Qty</th>
                <th className="px-2 py-2 text-right max-sm:hidden">Rate</th>
                <th className="px-2 py-2 text-right max-sm:hidden">Gross</th>
                <th className="px-2 py-2 text-right max-sm:hidden">Disc</th>
                <th className="px-2 py-2 text-right max-sm:hidden">Net</th>
                <th className="px-2 py-2 text-right max-sm:hidden">Print</th>
                <th className="px-2 py-2 max-sm:hidden">Payment</th>
                <th className="px-2 py-2 max-sm:hidden">Remarks</th>
              </tr>
            </thead>
            <tbody className="max-sm:block">
              {filtered.length === 0 && (
                <tr className="max-sm:block"><td colSpan={20} className="max-sm:block px-3 py-8 text-center text-zinc-500">No orders found for the selected period.</td></tr>
              )}
              {filtered.map((r, i) => (
                <tr key={r.id} className={`border-b border-zinc-800/60 ${i % 2 ? 'bg-zinc-900' : 'bg-zinc-900/60'} max-sm:grid max-sm:grid-cols-2 max-sm:py-2`}>
                  <td className="px-2 py-1.5 max-sm:col-span-2 max-sm:px-3 max-sm:empty:hidden">
                    {bulk && (
                      <input
                        className="max-sm:h-5 max-sm:w-5"
                        type="checkbox"
                        checked={selected.has(r.id)}
                        onChange={() => setSelected((cur) => { const n = new Set(cur); if (n.has(r.id)) n.delete(r.id); else n.add(r.id); return n; })}
                      />
                    )}
                  </td>
                  <td className="px-2 py-1.5 font-tech text-zinc-500 max-sm:min-w-0 max-sm:break-words max-sm:px-3 max-sm:text-left max-sm:before:block max-sm:before:text-[10px] max-sm:before:uppercase max-sm:before:text-zinc-500 max-sm:before:content-['#']">{i + 1}</td>
                  <td className="px-2 py-1.5 font-tech text-cyan-300 max-sm:min-w-0 max-sm:break-words max-sm:px-3 max-sm:text-left max-sm:before:block max-sm:before:text-[10px] max-sm:before:uppercase max-sm:before:text-zinc-500 max-sm:before:content-['Invoice']">{r.invoice_no}</td>
                  <td className="px-2 py-1.5 max-sm:min-w-0 max-sm:break-words max-sm:px-3 max-sm:text-left max-sm:before:block max-sm:before:text-[10px] max-sm:before:uppercase max-sm:before:text-zinc-500 max-sm:before:content-['Customer']">{r.customer_name}</td>
                  <td className="px-2 py-1.5 max-sm:min-w-0 max-sm:break-words max-sm:px-3 max-sm:text-left max-sm:before:block max-sm:before:text-[10px] max-sm:before:uppercase max-sm:before:text-zinc-500 max-sm:before:content-['Order_Date']">{toDMY(r.order_date)}</td>
                  <td className="px-2 py-1.5 max-sm:min-w-0 max-sm:break-words max-sm:px-3 max-sm:text-left max-sm:before:block max-sm:before:text-[10px] max-sm:before:uppercase max-sm:before:text-zinc-500 max-sm:before:content-['Delivery']">{r.delivery_date ? toDMY(r.delivery_date) : '—'}</td>
                  <td className="px-2 py-1.5 max-sm:min-w-0 max-sm:break-words max-sm:px-3 max-sm:text-left max-sm:before:block max-sm:before:text-[10px] max-sm:before:uppercase max-sm:before:text-zinc-500 max-sm:before:content-['Advance']">{r.advance_date ? toDMY(r.advance_date) : '—'}</td>
                  <td className="px-2 py-1.5 max-sm:min-w-0 max-sm:break-words max-sm:px-3 max-sm:text-left max-sm:before:block max-sm:before:text-[10px] max-sm:before:uppercase max-sm:before:text-zinc-500 max-sm:before:content-['Product']">{r.product}</td>
                  <td className="px-2 py-1.5 font-tech max-sm:min-w-0 max-sm:break-words max-sm:px-3 max-sm:text-left max-sm:before:block max-sm:before:text-[10px] max-sm:before:uppercase max-sm:before:text-zinc-500 max-sm:before:content-['Sizes']">{sizesText(r)}</td>
                  <td className="px-2 py-1.5 max-sm:min-w-0 max-sm:break-words max-sm:px-3 max-sm:text-left max-sm:before:block max-sm:before:text-[10px] max-sm:before:uppercase max-sm:before:text-zinc-500 max-sm:before:content-['Pattern']">{r.pattern || '—'}</td>
                  <td className="px-2 py-1.5 max-sm:min-w-0 max-sm:break-words max-sm:px-3 max-sm:text-left max-sm:before:block max-sm:before:text-[10px] max-sm:before:uppercase max-sm:before:text-zinc-500 max-sm:before:content-['Fabric']">{r.fabric || '—'}</td>
                  <td className="px-2 py-1.5 max-sm:min-w-0 max-sm:break-words max-sm:px-3 max-sm:text-left max-sm:before:block max-sm:before:text-[10px] max-sm:before:uppercase max-sm:before:text-zinc-500 max-sm:before:content-['Color']">{r.color || '—'}</td>
                  <td className="px-2 py-1.5 text-right font-tech max-sm:min-w-0 max-sm:break-words max-sm:px-3 max-sm:text-left max-sm:before:block max-sm:before:text-[10px] max-sm:before:uppercase max-sm:before:text-zinc-500 max-sm:before:content-['Qty']">{r.quantity ?? 0}</td>
                  <td className="px-2 py-1.5 text-right font-tech max-sm:min-w-0 max-sm:break-words max-sm:px-3 max-sm:text-left max-sm:before:block max-sm:before:text-[10px] max-sm:before:uppercase max-sm:before:text-zinc-500 max-sm:before:content-['Rate']">{(r.price ?? 0).toFixed(2)}</td>
                  <td className="px-2 py-1.5 text-right font-tech max-sm:min-w-0 max-sm:break-words max-sm:px-3 max-sm:text-left max-sm:before:block max-sm:before:text-[10px] max-sm:before:uppercase max-sm:before:text-zinc-500 max-sm:before:content-['Gross']">{rowGross(r).toFixed(2)}</td>
                  <td className="px-2 py-1.5 text-right font-tech text-red-300 max-sm:min-w-0 max-sm:break-words max-sm:px-3 max-sm:text-left max-sm:before:block max-sm:before:text-[10px] max-sm:before:uppercase max-sm:before:text-zinc-500 max-sm:before:content-['Disc']">{(rowGross(r) - rowNet(r)).toFixed(2)}</td>
                  <td className="px-2 py-1.5 text-right font-tech text-cyan-300 max-sm:min-w-0 max-sm:break-words max-sm:px-3 max-sm:text-left max-sm:before:block max-sm:before:text-[10px] max-sm:before:uppercase max-sm:before:text-zinc-500 max-sm:before:content-['Net']">{rowNet(r).toFixed(2)}</td>
                  <td className="px-2 py-1.5 text-right font-tech max-sm:min-w-0 max-sm:break-words max-sm:px-3 max-sm:text-left max-sm:before:block max-sm:before:text-[10px] max-sm:before:uppercase max-sm:before:text-zinc-500 max-sm:before:content-['Print']">{(r.print_charges ?? 0) > 0 ? (r.print_charges!).toFixed(2) : ''}</td>
                  <td className="px-2 py-1.5 max-sm:min-w-0 max-sm:break-words max-sm:px-3 max-sm:text-left max-sm:before:block max-sm:before:text-[10px] max-sm:before:uppercase max-sm:before:text-zinc-500 max-sm:before:content-['Payment']">{r.payment_mode || '—'}</td>
                  <td className="px-2 py-1.5 text-zinc-400 max-sm:min-w-0 max-sm:break-words max-sm:px-3 max-sm:text-left max-sm:before:block max-sm:before:text-[10px] max-sm:before:uppercase max-sm:before:text-zinc-500 max-sm:before:content-['Remarks']">{r.remarks || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* group summaries */}
        <div className="mt-5 grid gap-4 lg:grid-cols-3">
          {([
            { title: 'By Product', data: groups.product },
            { title: 'By Date', data: groups.date },
            { title: 'By Customer', data: groups.customer },
          ] as const).map((g) => (
            <div key={g.title} className="rounded-xl border border-zinc-800 bg-zinc-900 p-4">
              <h3 className="mb-2 text-xs uppercase tracking-wide text-zinc-500">{g.title}</h3>
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-left text-zinc-500">
                    <th className="pb-1">{g.title.replace('By ', '')}</th>
                    <th className="pb-1 text-right">Orders</th>
                    <th className="pb-1 text-right">Qty</th>
                    <th className="pb-1 text-right">Net</th>
                  </tr>
                </thead>
                <tbody>
                  {g.data.slice(0, 8).map(([k, v]) => (
                    <tr key={k} className="border-t border-zinc-800/60">
                      <td className="py-1">{g.title === 'By Date' ? toDMY(k) : k}</td>
                      <td className="py-1 text-right font-tech">{v.orders.size}</td>
                      <td className="py-1 text-right font-tech">{v.qty}</td>
                      <td className="py-1 text-right font-tech text-cyan-300">{v.net.toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}