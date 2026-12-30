'use client';

import { Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import { Save, Printer, RotateCcw, Plus, X, Trash2, Search, ChevronDown, EllipsisVertical } from 'lucide-react';
import TopNav from '@/components/top-nav';
import { Clock } from '@/components/clock';
import { useDialog } from '@/components/dialog-provider';
import { MASTER_PRODUCTS, MASTER_PATTERNS, MASTER_COLORS, MASTER_FABRICS } from '@/lib/constants';
import { todayISO, toDMY, tsToISO, isoDaysAgo, pad, zonedParts, TIMEZONE } from '@/lib/dates';
import { saveMasterCopy, deleteMasterCopies } from '@/app/actions';
import { readCache, writeCache } from '@/lib/fast-list';
import { printMasterCopy, printAllHistory } from '@/lib/print-master';
import type { HistoryRow } from '@/lib/print-master';

const inputCls =
  'w-full rounded border border-zinc-700 bg-zinc-800 px-2 py-1.5 text-sm text-zinc-100 outline-none focus:border-cyan-500 max-sm:min-h-10 max-sm:min-w-0 max-sm:text-base';

type SizeEntry = { id: number; size: string; qty: string; color: string; fabric: string; colorCustom: string; fabricCustom: string };
type McProduct = { id: number; product: string; pattern: string; note: string; sizes: SizeEntry[]; sizesOpen: boolean };

let mid = 1;
const nid = () => mid++;
const emptySize = (): SizeEntry => ({ id: nid(), size: '', qty: '', color: '', fabric: '', colorCustom: '', fabricCustom: '' });
const emptyProduct = (): McProduct => ({ id: nid(), product: '', pattern: '', note: '', sizes: [], sizesOpen: false });
const threeRows = () => [emptyProduct(), emptyProduct(), emptyProduct()];

// type HistoryRow = {
//   id: number;
//   mc_no: string;
//   party_no: string | null;
//   order_date: string | null;
//   delivery_date: string | null;
//   items_json: McItemJson[] | null;
//   remarks: string | null;
//   created_at: string;
// };

// type McItemJson = {
//   product: string;
//   color?: string;
//   fabric?: string;
//   pattern?: string;
//   note?: string;
//   sizes: { size: string; qty: number; color?: string; fabric?: string }[];
//   totalQty?: number;
// };

export default function MasterPage() {
  const dialog = useDialog();
  const [tab, setTab] = useState<'form' | 'history'>('form');

  // ---- form state ----
  const [mcNo, setMcNo] = useState('MC-0001');
  const [mcDigits, setMcDigits] = useState('0001');
  const [date, setDate] = useState('');
  const [partyNo, setPartyNo] = useState('');
  const [deliveryDate, setDeliveryDate] = useState('');
  const [remarks, setRemarks] = useState('');
  const [rows, setRows] = useState<McProduct[]>(threeRows);
  const [banner, setBanner] = useState('');

  // ---- history state ----
  const [history, setHistory] = useState<HistoryRow[]>([]);
  const [search, setSearch] = useState('');
  const [bulk, setBulk] = useState(false);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [expanded, setExpanded] = useState<number | null>(null);
  const [filter, setFilter] = useState<{ kind: 'year' | 'month' | 'day'; value: string } | null>(null);
  const [dateTab, setDateTab] = useState<'year' | 'month' | 'day'>('year');
  const [calMonth, setCalMonth] = useState(() => {
    const { y, m } = zonedParts(new Date(), TIMEZONE);
    return { y, m };
  });

  const loadHistory = useCallback(async () => {
    try {
      const res = await fetch('/api/master/list', { cache: 'no-store' });
      const data = await res.json();
      setHistory(data.rows || []);
      writeCache('ssw_cache_master', data.rows || []);
    } catch {
      setHistory([]);
    }
  }, []);

  const nextMcFromCount = useCallback((count: number) => {
    const n = pad(count + 1, 4);
    setMcNo(`MC-${n}`);
    setMcDigits(n);
  }, []);

  useEffect(() => {
    setDate(todayISO());
    const saved = readCache<HistoryRow[]>('ssw_cache_master');
    if (saved) setHistory(saved);
    loadHistory();
    (async () => {
      try {
        const res = await fetch('/api/master/count', { cache: 'no-store' });
        const data = await res.json();
        nextMcFromCount(data.count || 0);
      } catch {
        nextMcFromCount(0);
      }
    })();
  }, [loadHistory, nextMcFromCount]);

  const syncMC = (digits: string) => {
    const clean = digits.replace(/\D/g, '').slice(0, 8);
    setMcDigits(clean);
    setMcNo(`MC-${pad(Number(clean || 0) || 1, 4)}`);
  };

  const collectData = () => {
    const items = rows
      .filter((r) => r.product)
      .map((r) => {
        const sizes = r.sizes.filter((s) => s.size.trim()).map((s) => ({
          size: s.size.trim(),
          qty: Number(s.qty) || 0,
          color: s.colorCustom || s.color,
          fabric: s.fabricCustom || s.fabric,
        }));
        return {
          product: r.product,
          color: '',
          fabric: '',
          pattern: r.pattern,
          note: r.note,
          sizes,
          totalQty: sizes.reduce((sum, s) => sum + s.qty, 0),
        };
      });
    return items;
  };

  const doSave = async (doPrint: boolean): Promise<boolean> => {
    const items = collectData();
    if (!items.length) {
      await dialog.alert('Nothing To Save', 'Please add at least one product.', 'warn');
      return false;
    }
    const res = await saveMasterCopy({
      mc_no: mcNo,
      party_no: partyNo,
      order_date: date,
      delivery_date: deliveryDate || null,
      items_json: items,
      remarks,
    });
    if (!res.ok) {
      await dialog.alert('Save Failed', res.error || 'Could not save.', 'warn');
      return false;
    }
    setBanner(`Saved: ${mcNo} — View History →`);
    setTimeout(() => setBanner(''), 6000);
    const count = await fetch('/api/master/count', { cache: 'no-store' }).then((r) => r.json()).catch(() => ({ count: 0 }));
    if (!doPrint) nextMcFromCount(count.count || 0);
    await loadHistory();
    if (doPrint) {
      sessionStorage.setItem('mc_print_data', JSON.stringify({ mc_no: mcNo, party_no: partyNo, order_date: date, delivery_date: deliveryDate, items_json: items, remarks }));
      window.location.href = '/master?page=form&do_print=1';
    }
    return true;
  };

  // auto-print after redirect
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('do_print') === '1') {
      const raw = sessionStorage.getItem('mc_print_data');
      if (raw) {
        const data = JSON.parse(raw);
        printMasterCopy(data);
        sessionStorage.removeItem('mc_print_data');
        window.history.replaceState({}, '', '/master');
      }
    }
  }, []);

  const clearForm = async () => {
    const ok = await dialog.confirm('Clear Form', 'Clear the party, delivery date, remarks and all product rows?', 'Clear');
    if (!ok) return;
    setPartyNo('');
    setDeliveryDate('');
    setRemarks('');
    setRows(threeRows());
  };

  const patchRow = (id: number, patch: Partial<McProduct>) =>
    setRows((cur) => cur.map((r) => (r.id === id ? { ...r, ...patch } : r)));

  const onProductPick = (id: number, product: string) => {
    setRows((cur) =>
      cur.map((r) => {
        if (r.id !== id) return r;
        const patterns = MASTER_PATTERNS[product] || [];
        return { ...r, product, pattern: patterns[0] || '', sizesOpen: true };
      })
    );
  };

  // ---- history filtering ----
  const yearCounts = useMemo(() => {
    const map = new Map<string, number>();
    history.forEach((h) => {
      const y = (h.order_date || '').slice(0, 4);
      if (y) map.set(y, (map.get(y) || 0) + 1);
    });
    return [...map.entries()].sort((a, b) => b[0].localeCompare(a[0]));
  }, [history]);

  const monthCounts = useMemo(() => {
    const out: { key: string; label: string; year: string; count: number }[] = [];
    const names = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const now = new Date();
    for (let i = 0; i < 12; i++) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${pad(d.getMonth() + 1, 2)}`;
      const count = history.filter((h) => (h.order_date || '').startsWith(key)).length;
      out.push({ key, label: names[d.getMonth()], year: String(d.getFullYear()), count });
    }
    return out;
  }, [history]);

  const dayCounts = useMemo(() => {
    const map = new Map<string, number>();
    history.forEach((h) => {
      const d = h.order_date;
      if (d) map.set(d, (map.get(d) || 0) + 1);
    });
    return map;
  }, [history]);

  const today = todayISO();

  const filtered = useMemo(() => {
    let out = history;
    if (filter) {
      if (filter.kind === 'year') out = out.filter((h) => (h.order_date || '').startsWith(filter.value));
      if (filter.kind === 'month') out = out.filter((h) => (h.order_date || '').startsWith(filter.value));
      if (filter.kind === 'day') out = out.filter((h) => h.order_date === filter.value);
    }
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      out = out.filter(
        (h) =>
          h.mc_no?.toLowerCase().includes(q) ||
          (h.party_no || '').toLowerCase().includes(q) ||
          (h.remarks || '').toLowerCase().includes(q)
      );
    }
    return out;
  }, [history, filter, search]);

  const stats = useMemo(() => {
    const t = todayISO();
    const week = isoDaysAgo(7);
    return {
      total: history.length,
      today: history.filter((h) => tsToISO(h.created_at) === t).length,
      week: history.filter((h) => tsToISO(h.created_at) >= week).length,
    };
  }, [history]);

  const toggleSelect = (id: number) =>
    setSelected((cur) => {
      const n = new Set(cur);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  const bulkDelete = async () => {
    if (!selected.size) return;
    const ok = await dialog.confirm('Delete Selected', `Delete ${selected.size} master cop(ies)? This cannot be undone.`, 'Delete');
    if (!ok) return;
    await deleteMasterCopies([...selected]);
    setSelected(new Set());
    setBulk(false);
    loadHistory();
  };

  const delOne = async (row: HistoryRow) => {
    const ok = await dialog.confirm('Delete', `Delete ${row.mc_no}? This cannot be undone.`, 'Delete');
    if (!ok) return;
    await deleteMasterCopies([row.id]);
    loadHistory();
  };

  const printOne = (row: HistoryRow) => {
    printMasterCopy({
      mc_no: row.mc_no,
      party_no: row.party_no || '',
      order_date: row.order_date || '',
      delivery_date: row.delivery_date || '',
      items_json: row.items_json || [],
      remarks: row.remarks || '',
    });
  };

  const totalFilteredQty = filtered.reduce(
    (s, h) => s + (h.items_json || []).reduce((q, it) => q + (it.totalQty || it.sizes.reduce((x, sz) => x + sz.qty, 0)), 0),
    0
  );

  return (
    <div className="min-h-screen bg-zinc-950 font-barlow text-zinc-100">
      <TopNav />
      <main className="mx-auto max-w-7xl px-4 py-5 max-sm:px-2 max-sm:py-3 md:[zoom:1.25]">
        <div className="mb-4 flex items-center justify-between max-sm:flex-wrap max-sm:gap-2">
          <div className="flex gap-1">
            <button
              onClick={() => setTab('form')}
              className={`rounded-t px-4 py-2 text-sm ${tab === 'form' ? 'bg-zinc-900 font-semibold text-cyan-300' : 'text-zinc-400 hover:bg-zinc-900'}`}
            >
              📄 New Master Copy
            </button>
            <button
              onClick={() => { setTab('history'); loadHistory(); }}
              className={`rounded-t px-4 py-2 text-sm ${tab === 'history' ? 'bg-zinc-900 font-semibold text-cyan-300' : 'text-zinc-400 hover:bg-zinc-900'}`}
            >
              📊 History
              <span className="ml-1.5 rounded-full bg-cyan-500/20 px-1.5 text-xs text-cyan-300">{history.length}</span>
            </button>
          </div>
          <span className="font-tech text-xs text-zinc-500"><Clock /></span>
        </div>

        {tab === 'form' && (
          <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-5 max-sm:p-3">
            {banner && (
              <div className="mb-4 rounded-lg border border-emerald-700 bg-emerald-900/40 px-4 py-2 text-sm text-emerald-300">
                {banner}
              </div>
            )}
            <div className="mb-4 flex flex-wrap items-end gap-3 max-sm:grid max-sm:grid-cols-2">
              <div className="rounded-lg bg-cyan-500/15 px-4 py-2 text-center">
                <div className="text-[10px] uppercase text-cyan-400">Master Copy No.</div>
                <div className="font-tech text-xl font-bold text-cyan-300">{mcNo}</div>
              </div>
              <div className="flex items-end gap-1">
                <span className="font-tech pb-1.5 text-sm text-zinc-400">MC-</span>
                <input
                  value={mcDigits}
                  onChange={(e) => syncMC(e.target.value)}
                  className={`${inputCls} font-tech w-24 max-sm:w-full`}
                  placeholder="0001"
                />
              </div>
              <label className="max-sm:min-w-0">
                <span className="mb-1 block text-[10px] uppercase text-zinc-500">Date</span>
                <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={inputCls} />
              </label>
              <label className="max-sm:min-w-0">
                <span className="mb-1 block text-[10px] uppercase text-zinc-500">Party No</span>
                <input value={partyNo} onChange={(e) => setPartyNo(e.target.value)} className={inputCls} placeholder="Party No" />
              </label>
              <label className="max-sm:min-w-0">
                <span className="mb-1 block text-[10px] uppercase text-zinc-500">Delivery Date</span>
                <input type="date" value={deliveryDate} onChange={(e) => setDeliveryDate(e.target.value)} className={inputCls} />
              </label>
              <label className="min-w-48 flex-1 max-sm:col-span-2">
                <span className="mb-1 block text-[10px] uppercase text-zinc-500">Remarks / Notes</span>
                <input value={remarks} onChange={(e) => setRemarks(e.target.value)} className={inputCls} placeholder="Remarks" />
              </label>
            </div>

            <div className="overflow-x-auto rounded-lg border border-zinc-800 max-sm:overflow-visible">
              <table className="w-full text-sm sm:min-w-[640px] max-sm:block">
                <thead className="max-sm:hidden">
                  <tr className="border-b border-zinc-800 bg-zinc-900 text-left text-[11px] uppercase text-zinc-500">
                    <th className="w-10 px-3 py-2">#</th>
                    <th className="w-48 px-3 py-2">Product</th>
                    <th className="w-40 px-3 py-2">Pattern</th>
                    <th className="px-3 py-2">Actions</th>
                    <th className="w-10 px-3 py-2" />
                  </tr>
                </thead>
                <tbody className="max-sm:block">
                  {rows.map((r, i) => (
                    <Fragment key={r.id}>
                      <tr className="border-b border-zinc-800/60 align-top max-sm:grid max-sm:grid-cols-[2rem_minmax(0,1fr)_2.75rem] max-sm:py-1">
                        <td className="px-3 py-2 font-tech text-zinc-500 max-sm:col-start-1 max-sm:row-start-1 max-sm:px-2 max-sm:py-3">{i + 1}</td>
                        <td className="px-3 py-2 max-sm:col-start-2 max-sm:row-start-1 max-sm:px-0 max-sm:py-1">
                          <select value={r.product} onChange={(e) => onProductPick(r.id, e.target.value)} className={inputCls}>
                            <option value="">Product…</option>
                            {MASTER_PRODUCTS.map((p) => (
                              <option key={p} value={p}>{p}</option>
                            ))}
                          </select>
                          {r.product && (
                            <textarea
                              value={r.note}
                              onChange={(e) => patchRow(r.id, { note: e.target.value })}
                              placeholder="Notes / Special Instructions"
                              rows={2}
                              className={`${inputCls} mt-2 text-xs`}
                            />
                          )}
                        </td>
                        <td className="px-3 py-2 max-sm:col-start-2 max-sm:px-0 max-sm:py-1 max-sm:empty:hidden">
                          {r.product && (
                            <select value={r.pattern} onChange={(e) => patchRow(r.id, { pattern: e.target.value })} className={inputCls}>
                              <option value="">Pattern…</option>
                              {(MASTER_PATTERNS[r.product] || []).map((p) => (
                                <option key={p} value={p}>{p}</option>
                              ))}
                              {r.pattern && !(MASTER_PATTERNS[r.product] || []).includes(r.pattern) && (
                                <option value={r.pattern}>{r.pattern}</option>
                              )}
                            </select>
                          )}
                        </td>
                        <td className="px-3 py-2 max-sm:col-start-2 max-sm:px-0 max-sm:py-1 max-sm:empty:hidden">
                          {r.product && (
                            <button
                              onClick={() => patchRow(r.id, { sizesOpen: !r.sizesOpen })}
                              className="rounded bg-zinc-800 px-3 py-1 text-xs text-cyan-300 hover:bg-zinc-700 max-sm:w-full max-sm:py-2.5"
                            >
                              Sizes ({r.sizes.length}) {r.sizesOpen ? '▾' : '▸'}
                            </button>
                          )}
                        </td>
                        <td className="px-3 py-2 max-sm:col-start-3 max-sm:row-start-1 max-sm:px-1">
                          <button
                            onClick={() => setRows((cur) => (cur.length > 1 ? cur.filter((x) => x.id !== r.id) : cur))}
                            className="rounded p-1 text-zinc-500 hover:bg-red-500/20 hover:text-red-400 max-sm:p-2.5"
                            title="Remove product"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        </td>
                      </tr>

                      {r.product && r.sizesOpen ? (
                        <tr className="border-b border-zinc-800/60 bg-zinc-900/60 max-sm:block">
                          <td className="max-sm:hidden" />
                          <td colSpan={4} className="px-3 py-3 max-sm:block max-sm:px-2">
                            <div className="rounded-lg border border-cyan-900/60 bg-zinc-900 p-3 max-sm:p-2">
                              <table className="w-full text-xs max-sm:block">
                                <thead className="max-sm:hidden">
                                  <tr className="text-left text-zinc-500">
                                    <th className="px-1 pb-1">Size</th>
                                    <th className="px-1 pb-1">Qty</th>
                                    <th className="px-1 pb-1">Color</th>
                                    <th className="px-1 pb-1">Fabric</th>
                                    <th className="px-1 pb-1" />
                                  </tr>
                                </thead>
                                <tbody className="max-sm:block">
                                  {r.sizes.map((s) => (
                                    <tr key={s.id} className="border-t border-zinc-800 max-sm:grid max-sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_2.25rem] max-sm:items-start max-sm:py-1">
                                      <td className="px-1 py-1 max-sm:col-start-1 max-sm:row-start-1">
                                        <span className="mb-0.5 block text-[10px] uppercase text-zinc-500 sm:hidden">Size</span>
                                        <input
                                          value={s.size}
                                          onChange={(e) =>
                                            patchRow(r.id, { sizes: r.sizes.map((x) => (x.id === s.id ? { ...x, size: e.target.value } : x)) })
                                          }
                                          className={`${inputCls} font-tech w-20 max-sm:w-full`}
                                          placeholder="18 / M / XL"
                                        />
                                      </td>
                                      <td className="px-1 py-1 max-sm:col-start-2 max-sm:row-start-1">
                                        <span className="mb-0.5 block text-[10px] uppercase text-zinc-500 sm:hidden">Qty</span>
                                        <input
                                          type="number"
                                          min="0"
                                          value={s.qty}
                                          onChange={(e) =>
                                            patchRow(r.id, { sizes: r.sizes.map((x) => (x.id === s.id ? { ...x, qty: e.target.value } : x)) })
                                          }
                                          className={`${inputCls} w-20 text-right max-sm:w-full`}
                                        />
                                      </td>
                                      <td className="px-1 py-1 max-sm:col-start-1 max-sm:row-start-2">
                                        <span className="mb-0.5 block text-[10px] uppercase text-zinc-500 sm:hidden">Color</span>
                                        <select
                                          value={s.color}
                                          onChange={(e) =>
                                            patchRow(r.id, { sizes: r.sizes.map((x) => (x.id === s.id ? { ...x, color: e.target.value } : x)) })
                                          }
                                          className={`${inputCls} w-32 max-sm:w-full`}
                                        >
                                          <option value="">Color…</option>
                                          {MASTER_COLORS.map((c) => (
                                            <option key={c} value={c}>{c}</option>
                                          ))}
                                        </select>
                                        {s.color === 'Custom' && (
                                          <input
                                            value={s.colorCustom}
                                            onChange={(e) =>
                                              patchRow(r.id, { sizes: r.sizes.map((x) => (x.id === s.id ? { ...x, colorCustom: e.target.value } : x)) })
                                            }
                                            className={`${inputCls} mt-1 w-32 max-sm:w-full`}
                                            placeholder="Custom color"
                                          />
                                        )}
                                      </td>
                                      <td className="px-1 py-1 max-sm:col-start-2 max-sm:row-start-2">
                                        <span className="mb-0.5 block text-[10px] uppercase text-zinc-500 sm:hidden">Fabric</span>
                                        <select
                                          value={s.fabric}
                                          onChange={(e) =>
                                            patchRow(r.id, { sizes: r.sizes.map((x) => (x.id === s.id ? { ...x, fabric: e.target.value } : x)) })
                                          }
                                          className={`${inputCls} w-32 max-sm:w-full`}
                                        >
                                          <option value="">Fabric…</option>
                                          {MASTER_FABRICS.map((f) => (
                                            <option key={f} value={f}>{f}</option>
                                          ))}
                                        </select>
                                        {s.fabric === 'Custom' && (
                                          <input
                                            value={s.fabricCustom}
                                            onChange={(e) =>
                                              patchRow(r.id, { sizes: r.sizes.map((x) => (x.id === s.id ? { ...x, fabricCustom: e.target.value } : x)) })
                                            }
                                            className={`${inputCls} mt-1 w-32 max-sm:w-full`}
                                            placeholder="Custom fabric"
                                          />
                                        )}
                                      </td>
                                      <td className="px-1 py-1 max-sm:col-start-3 max-sm:row-start-1 max-sm:pt-5">
                                        <button
                                          onClick={() => patchRow(r.id, { sizes: r.sizes.filter((x) => x.id !== s.id) })}
                                          className="rounded p-1 text-zinc-500 hover:bg-red-500/20 hover:text-red-400 max-sm:p-2"
                                        >
                                          <X className="h-3.5 w-3.5" />
                                        </button>
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                              <button
                                onClick={() => patchRow(r.id, { sizes: [...r.sizes, emptySize()] })}
                                className="mt-2 inline-flex items-center gap-1 rounded bg-cyan-500/20 px-2.5 py-1 text-xs font-semibold text-cyan-300 hover:bg-cyan-500/30 max-sm:w-full max-sm:justify-center max-sm:py-2.5"
                              >
                                <Plus className="h-3.5 w-3.5" /> Add Size
                              </button>
                            </div>
                          </td>
                        </tr>
                      ) : null}
                    </Fragment>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="mt-3 flex flex-wrap gap-2 max-sm:grid max-sm:grid-cols-2">
              <button
                onClick={() => setRows((cur) => [...cur, emptyProduct()])}
                className="inline-flex items-center gap-1 rounded bg-zinc-800 px-3 py-1.5 text-xs text-zinc-200 hover:bg-zinc-700 max-sm:justify-center max-sm:py-3"
              >
                <Plus className="h-3.5 w-3.5" /> Add Product
              </button>
              <button onClick={() => doSave(false)} className="inline-flex items-center gap-1 rounded bg-emerald-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 max-sm:justify-center max-sm:py-3">
                <Save className="h-3.5 w-3.5" /> 💾 SAVE
              </button>
              <button onClick={() => doSave(true)} className="inline-flex items-center gap-1 rounded bg-zinc-800 px-4 py-1.5 text-xs font-semibold text-zinc-100 hover:bg-zinc-700 max-sm:justify-center max-sm:py-3">
                <Printer className="h-3.5 w-3.5" /> 🖨 PRINT
              </button>
              <button onClick={clearForm} className="inline-flex items-center gap-1 rounded bg-zinc-800 px-4 py-1.5 text-xs font-semibold text-zinc-100 hover:bg-zinc-700 max-sm:justify-center max-sm:py-3">
                <RotateCcw className="h-3.5 w-3.5" /> ↻ CLEAR
              </button>
            </div>
          </div>
        )}

        {tab === 'history' && (
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-3 max-sm:gap-2">
              {[
                { label: 'Total Records', value: stats.total },
                { label: 'Today', value: stats.today },
                { label: 'This Week', value: stats.week },
              ].map((s) => (
                <div key={s.label} className="rounded-xl border border-zinc-800 bg-zinc-900 p-4 text-center max-sm:p-2">
                  <div className="font-tech text-2xl font-bold text-cyan-300">{s.value}</div>
                  <div className="text-xs uppercase text-zinc-500">{s.label}</div>
                </div>
              ))}
            </div>

            {/* date filter panel */}
            <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-4">
              <div className="mb-3 flex gap-1">
                {(['year', 'month', 'day'] as const).map((k) => (
                  <button
                    key={k}
                    onClick={() => setDateTab(k)}
                    className={`rounded px-3 py-1 text-xs ${dateTab === k ? 'bg-cyan-500 font-semibold text-black' : 'bg-zinc-800 text-zinc-300 hover:bg-zinc-700'}`}
                  >
                    By {k === 'year' ? 'Year' : k === 'month' ? 'Month' : 'Day'}
                  </button>
                ))}
              </div>
              {dateTab === 'year' && (
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={() => setFilter(null)}
                    className={`rounded-full px-3 py-1 text-xs ${!filter ? 'bg-cyan-500 font-semibold text-black' : 'bg-zinc-800 text-zinc-300 hover:bg-zinc-700'}`}
                  >
                    All
                  </button>
                  {yearCounts.map(([y, c]) => (
                    <button
                      key={y}
                      onClick={() => setFilter({ kind: 'year', value: y })}
                      className={`rounded-full px-3 py-1 text-xs ${filter?.kind === 'year' && filter.value === y ? 'bg-cyan-500 font-semibold text-black' : 'bg-zinc-800 text-zinc-300 hover:bg-zinc-700'}`}
                    >
                      {y} <span className="text-cyan-300">· {c} MC</span>
                    </button>
                  ))}
                </div>
              )}
              {dateTab === 'month' && (
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                  {monthCounts.map((m) => (
                    <button
                      key={m.key}
                      onClick={() => setFilter({ kind: 'month', value: m.key })}
                      className={`rounded-lg border px-2 py-2 text-center text-xs ${filter?.value === m.key ? 'border-cyan-500 bg-cyan-500/20 text-cyan-200' : 'border-zinc-800 bg-zinc-800/50 text-zinc-300 hover:border-zinc-600'}`}
                    >
                      <div className="font-tech text-base font-bold">{m.count}</div>
                      <div>{m.label} {m.year}</div>
                    </button>
                  ))}
                </div>
              )}
              {dateTab === 'day' && (
                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <button onClick={() => setCalMonth((c) => (c.m === 1 ? { y: c.y - 1, m: 12 } : { ...c, m: c.m - 1 }))} className="rounded bg-zinc-800 px-2 py-1 text-xs hover:bg-zinc-700">←</button>
                    <span className="text-sm font-semibold">{calMonth.y} · {['January','February','March','April','May','June','July','August','September','October','November','December'][calMonth.m - 1]}</span>
                    <button onClick={() => setCalMonth((c) => (c.m === 12 ? { y: c.y + 1, m: 1 } : { ...c, m: c.m + 1 }))} className="rounded bg-zinc-800 px-2 py-1 text-xs hover:bg-zinc-700">→</button>
                  </div>
                  <div className="grid grid-cols-7 gap-1 text-center text-xs">
                    {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
                      <div key={d} className="py-1 text-zinc-500">{d}</div>
                    ))}
                    {(() => {
                      const first = new Date(Date.UTC(calMonth.y, calMonth.m - 1, 1));
                      const startDow = first.getUTCDay();
                      const daysInMonth = new Date(Date.UTC(calMonth.y, calMonth.m, 0)).getUTCDate();
                      const cells: (number | null)[] = [...Array(startDow).fill(null), ...Array.from({ length: daysInMonth }, (_, i) => i + 1)];
                      return cells.map((d, i) => {
                        if (d === null) return <div key={i} />;
                        const iso = `${calMonth.y}-${pad(calMonth.m, 2)}-${pad(d, 2)}`;
                        const count = dayCounts.get(iso) || 0;
                        const isToday = iso === today;
                        const isFilter = filter?.kind === 'day' && filter.value === iso;
                        return (
                          <button
                            key={i}
                            onClick={() => count && setFilter({ kind: 'day', value: iso })}
                            className={`rounded p-1 ${isFilter ? 'bg-cyan-500 font-bold text-black' : count ? 'bg-cyan-500/20 text-cyan-200 hover:bg-cyan-500/40' : 'text-zinc-600'} ${isToday && !isFilter ? 'ring-1 ring-cyan-400' : ''}`}
                          >
                            <div>{d}</div>
                            {count > 0 && <div className="text-[10px]">{count}</div>}
                          </button>
                        );
                      });
                    })()}
                  </div>
                </div>
              )}
              {filter && (
                <div className="mt-3 flex items-center gap-2 max-sm:flex-wrap rounded bg-zinc-800/60 px-3 py-2 text-xs text-zinc-300">
                  Showing results for: <b className="text-cyan-300">{filter.value}</b> — {filtered.length} record(s) found
                  <button onClick={() => setFilter(null)} className="ml-auto rounded bg-zinc-700 px-2 py-0.5 hover:bg-zinc-600">✕ Clear Filter</button>
                </div>
              )}
            </div>

            {/* search + bulk */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative max-sm:min-w-0 max-sm:flex-1">
                <Search className="absolute left-2 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search MC No, Party No, Remarks…"
                  className={`${inputCls} w-72 pl-8 max-sm:w-full`}
                />
              </div>
              <button onClick={() => setBulk((b) => !b)} className="rounded bg-zinc-800 p-2 text-zinc-300 hover:bg-zinc-700" title="Bulk mode">
                <EllipsisVertical className="h-4 w-4" />
              </button>
              {bulk && (
                <div className="flex flex-wrap items-center gap-2 text-xs max-sm:w-full">
                  <button onClick={() => setSelected(new Set(filtered.map((h) => h.id)))} className="rounded bg-zinc-800 px-2 py-1 hover:bg-zinc-700">Select All</button>
                  <button onClick={() => setSelected(new Set())} className="rounded bg-zinc-800 px-2 py-1 hover:bg-zinc-700">Deselect All</button>
                  <span className="text-zinc-400">Selected: {selected.size}</span>
                  <button onClick={bulkDelete} className="rounded bg-red-600 px-2 py-1 text-white hover:bg-red-500">Delete Selected</button>
                  <button onClick={() => { setSelected(new Set()); setBulk(false); }} className="rounded bg-zinc-800 px-2 py-1 hover:bg-zinc-700">Clear</button>
                </div>
              )}
              <button
                onClick={() => printAllHistory(filtered, totalFilteredQty)}
                className="ml-auto inline-flex items-center gap-1 rounded bg-zinc-800 px-3 py-1.5 text-xs text-zinc-100 hover:bg-zinc-700 max-sm:w-full max-sm:justify-center max-sm:py-2.5"
              >
                <Printer className="h-3.5 w-3.5" /> 🖨 Print All History
              </button>
            </div>

            {/* table */}
            <div className="overflow-x-auto rounded-xl border border-zinc-800 bg-zinc-900 max-sm:overflow-visible">
              <table className="w-full text-sm sm:min-w-[900px] max-sm:block">
                <thead className="max-sm:hidden">
                  <tr className="border-b border-zinc-800 text-left text-[11px] uppercase text-zinc-500">
                    {bulk && <th className="w-10 px-2 py-2" />}
                    <th className="px-3 py-2">MC No.</th>
                    <th className="px-3 py-2">Order Date</th>
                    <th className="px-3 py-2">Delivery Date</th>
                    <th className="px-3 py-2">Party No.</th>
                    <th className="px-3 py-2">Products &amp; Qty</th>
                    <th className="px-3 py-2">Remarks</th>
                    <th className="px-3 py-2">Action</th>
                  </tr>
                </thead>
                <tbody className="max-sm:block">
                  {filtered.length === 0 && (
                    <tr className="max-sm:block"><td colSpan={8} className="px-3 py-8 text-center text-zinc-500 max-sm:block">No master copies found.</td></tr>
                  )}
                  {filtered.map((h, i) => {
                    const items = h.items_json || [];
                    const totalQty = items.reduce((q, it) => q + (it.totalQty || it.sizes.reduce((x, sz) => x + sz.qty, 0)), 0);
                    const isOpen = expanded === h.id;
                    return (
                      <Fragment key={h.id}>
                        <tr className={`border-b border-zinc-800/60 ${i % 2 ? 'bg-zinc-900' : 'bg-zinc-900/60'} max-sm:grid max-sm:grid-cols-2 max-sm:py-2`}>
                          {bulk && (
                            <td className="px-2 py-2 max-sm:col-span-2 max-sm:px-3">
                              <input type="checkbox" className="max-sm:h-5 max-sm:w-5" checked={selected.has(h.id)} onChange={() => toggleSelect(h.id)} />
                            </td>
                          )}
                          <td className="px-3 py-2 font-tech text-cyan-300 max-sm:before:block max-sm:before:text-[10px] max-sm:before:uppercase max-sm:before:text-zinc-500 max-sm:before:content-['MC_No.']">{h.mc_no}</td>
                          <td className="px-3 py-2 max-sm:before:block max-sm:before:text-[10px] max-sm:before:uppercase max-sm:before:text-zinc-500 max-sm:before:content-['Order_Date']">{toDMY(h.order_date)}</td>
                          <td className={`px-3 py-2 ${h.delivery_date ? 'text-amber-300' : 'text-zinc-500'} max-sm:before:block max-sm:before:text-[10px] max-sm:before:uppercase max-sm:before:text-zinc-500 max-sm:before:content-['Delivery_Date']`}>{h.delivery_date ? toDMY(h.delivery_date) : '—'}</td>
                          <td className="px-3 py-2 max-sm:break-words max-sm:before:block max-sm:before:text-[10px] max-sm:before:uppercase max-sm:before:text-zinc-500 max-sm:before:content-['Party_No.']">{h.party_no || '—'}</td>
                          <td className="px-3 py-2 max-sm:col-span-2 max-sm:before:block max-sm:before:text-[10px] max-sm:before:uppercase max-sm:before:text-zinc-500 max-sm:before:content-['Products_&_Qty']">
                            <div className="flex flex-wrap gap-1">
                              {items.map((it, k) => (
                                <span key={k} className="rounded bg-zinc-800 px-1.5 py-0.5 text-[11px] text-zinc-300">
                                  {it.product} ×{it.totalQty || it.sizes.reduce((x, sz) => x + sz.qty, 0)}
                                </span>
                              ))}
                            </div>
                            <div className="mt-1 flex items-center gap-2 text-[11px] text-zinc-500">
                              {items.length} item(s) — Total: {totalQty}
                              <button onClick={() => setExpanded(isOpen ? null : h.id)} className="text-cyan-400 hover:text-cyan-300 max-sm:py-2">
                                ▼ View Sizes
                              </button>
                            </div>
                          </td>
                          <td className="px-3 py-2 text-zinc-400 max-sm:col-span-2 max-sm:break-words max-sm:before:block max-sm:before:text-[10px] max-sm:before:uppercase max-sm:before:text-zinc-500 max-sm:before:content-['Remarks']">{h.remarks || '—'}</td>
                          <td className="px-3 py-2 max-sm:col-span-2">
                            <div className="flex gap-1 max-sm:gap-2">
                              <button onClick={() => printOne(h)} className="rounded bg-zinc-800 px-2 py-1 text-xs hover:bg-zinc-700 max-sm:flex-1 max-sm:py-2.5" title="Print">🖨</button>
                              <button onClick={() => delOne(h)} className="rounded bg-red-600/80 px-2 py-1 text-xs text-white hover:bg-red-500 max-sm:flex-1 max-sm:py-2.5" title="Delete">🗑</button>
                            </div>
                          </td>
                        </tr>
                        {isOpen && (
                          <tr className="border-b border-zinc-800/60 bg-zinc-950/60 max-sm:block">
                            <td colSpan={bulk ? 8 : 7} className="px-6 py-3 max-sm:block max-sm:px-2">
                              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                                {items.map((it, k) => (
                                  <div key={k} className="rounded-lg border border-zinc-800 bg-zinc-900 p-3">
                                    <div className="text-sm font-semibold text-zinc-100">{it.product}</div>
                                    {(it.pattern || it.fabric || it.color) && (
                                      <div className="text-[11px] text-zinc-500">{[it.pattern, it.fabric, it.color].filter(Boolean).join(' / ')}</div>
                                    )}
                                    {it.note && <div className="mt-1 text-[11px] italic text-zinc-400">{it.note}</div>}
                                    <div className="mt-2 flex flex-wrap gap-1">
                                      {it.sizes.map((sz, j) => (
                                        <span key={j} className="rounded bg-cyan-500/15 px-1.5 py-0.5 font-tech text-[11px] text-cyan-200">
                                          {sz.size} — {sz.qty}{sz.color || sz.fabric ? ` (${[sz.color, sz.fabric].filter(Boolean).join('/')})` : ''}
                                        </span>
                                      ))}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}