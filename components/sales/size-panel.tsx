'use client';

import { useEffect } from 'react';
import { X, Plus, Trash2 } from 'lucide-react';
import {
  COLORS,
  FABRIC_SUGGESTIONS,
  BAG_FABRIC_SUGGESTIONS,
  productDef,
  productLabel,
  shoeSizes,
} from '@/lib/constants';

export type SizeRow = {
  id: number;
  size: string;
  pattern: string;
  fabric: string;
  color: string;
  qty: string;
  dis: string;
  mrp: string;
  netRate: number;
  amount: number;
};

export type ProductRow = {
  id: number;
  product: string;
  notes: string;
  sizeRows: SizeRow[];
  nextSizeIdx: number;
  shoeKind: 'kids' | 'adults';
  panelOpen: boolean;
};

const inputCls =
  'w-full rounded border border-zinc-700 bg-zinc-800 px-2 py-1 text-sm text-zinc-100 outline-none focus:border-cyan-500 max-sm:min-h-10 max-sm:w-full max-sm:min-w-0 max-sm:text-base';
const cellCls = 'px-1';

type Props = {
  row: ProductRow;
  onUpdate: (rowId: number, patch: Partial<ProductRow>) => void;
  onSizeChange: (rowId: number, sizeId: number, patch: Partial<SizeRow>) => void;
  onAddSize: (rowId: number, focusSize: boolean) => void;
  onRemoveSize: (rowId: number, sizeId: number) => void;
  onShoeKind: (rowId: number, kind: 'kids' | 'adults') => void;
  activeRowId: number | null;
  onSelectRow: (rowId: number) => void;
};

export function SizePanelInner(props: Props) {
  const { row, onUpdate, onSizeChange, onAddSize, onRemoveSize, onShoeKind, activeRowId, onSelectRow } = props;
  const def = productDef(row.product);
  const isBag = def?.isBag;
  const isBelt = def?.isBelt;
  const shoes = def?.kidsAdults;
  const suggestions = isBag ? BAG_FABRIC_SUGGESTIONS : FABRIC_SUGGESTIONS;
  const fabricPlaceholder = isBag ? 'Leather/Rexine' : 'Fabric';

  const sizeList = shoes ? shoeSizes(row.shoeKind) : (def?.sizes.map(String) ?? []);
  const patterns = def?.patterns ?? [];

  // autofocus size of newly added row (user-added only) — handled via data attribute
  useEffect(() => {
    if (row.panelOpen) {
      const el = document.querySelector<HTMLElement>(`#srp-${row.id} [data-autofocus="1"]`);
      if (el) el.focus();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [row.sizeRows.length, row.panelOpen]);

  if (!row.product || !row.panelOpen) return null;

  return (
    <tr>
      <td colSpan={3} className="bg-zinc-900/60 px-4 py-3 max-sm:px-1">
        <div id={`srp-${row.id}`} className="rounded-lg border border-cyan-900/60 bg-zinc-900 p-3 max-sm:p-2">
          {shoes && (
            <div className="mb-2 flex gap-2 max-sm:flex-wrap">
              {(['kids', 'adults'] as const).map((k) => (
                <button
                  key={k}
                  onClick={() => onShoeKind(row.id, k)}
                  className={`rounded px-3 py-1 max-sm:flex-1 max-sm:py-2.5 text-xs font-semibold transition-colors ${
                    row.shoeKind === k ? 'bg-cyan-500 text-black' : 'bg-zinc-800 text-zinc-300 hover:bg-zinc-700'
                  }`}
                >
                  👟 {k === 'kids' ? 'Kids (4–13)' : 'Adults (1–10)'}
                </button>
              ))}
            </div>
          )}
          <div className="overflow-x-auto">
            <table className="w-full text-xs sm:min-w-[900px] max-sm:block">
              <thead className="max-sm:hidden">
                <tr className="text-left text-zinc-500">
                  <th className="px-1 pb-1 font-medium">Size</th>
                  {!isBelt && !isBag && <th className="px-1 pb-1 font-medium">Pattern</th>}
                  <th className="px-1 pb-1 font-medium">Fabric</th>
                  <th className="px-1 pb-1 font-medium">Color</th>
                  <th className="px-1 pb-1 font-medium">Qty</th>
                  <th className="px-1 pb-1 font-medium">Dis%</th>
                  <th className="px-1 pb-1 font-medium">MRP ₹</th>
                  <th className="px-1 pb-1 font-medium">Net Rate</th>
                  <th className="px-1 pb-1 font-medium">Amount</th>
                  <th className="px-1 pb-1" />
                </tr>
              </thead>
              <tbody className="max-sm:block">
                {row.sizeRows.map((sr, idx) => (
                  <tr key={sr.id} className="border-t border-zinc-800 max-sm:grid max-sm:grid-cols-2 max-sm:gap-y-2 max-sm:py-2">
                    <td className={`${cellCls} max-sm:before:mb-0.5 max-sm:before:block max-sm:before:text-[10px] max-sm:before:text-zinc-500 max-sm:before:content-['Size']`}>
                      <input
                        value={sr.size}
                        data-autofocus={idx === row.sizeRows.length - 1 ? '1' : undefined}
                        onChange={(e) => onSizeChange(row.id, sr.id, { size: e.target.value })}
                        placeholder={sizeList[idx] && idx >= row.nextSizeIdx ? sizeList[idx] : ''}
                        className={`${inputCls} w-16 font-tech`}
                        data-key="size"
                        data-row-id={row.id}
                        data-size-id={sr.id}
                      />
                    </td>
                    {!isBelt && !isBag && (
                      <td className={`${cellCls} max-sm:before:mb-0.5 max-sm:before:block max-sm:before:text-[10px] max-sm:before:text-zinc-500 max-sm:before:content-['Pattern']`}>
                        <select
                          value={patterns.includes(sr.pattern) ? sr.pattern : ''}
                          onChange={(e) => onSizeChange(row.id, sr.id, { pattern: e.target.value })}
                          className={`${inputCls} w-32`}
                        >
                          <option value="">Pattern…</option>
                          {patterns.map((p) => (
                            <option key={p} value={p}>{p}</option>
                          ))}
                          {!patterns.includes(sr.pattern) && sr.pattern && (
                            <option value={sr.pattern}>{sr.pattern}</option>
                          )}
                        </select>
                      </td>
                    )}
                    <td className={`${cellCls} max-sm:before:mb-0.5 max-sm:before:block max-sm:before:text-[10px] max-sm:before:text-zinc-500 max-sm:before:content-['Fabric']`}>
                      <input
                        value={sr.fabric}
                        list={`fab-list-${row.id}`}
                        onChange={(e) => onSizeChange(row.id, sr.id, { fabric: e.target.value })}
                        placeholder={fabricPlaceholder}
                        className={`${inputCls} w-28`}
                      />
                    </td>
                    <td className={`${cellCls} max-sm:before:mb-0.5 max-sm:before:block max-sm:before:text-[10px] max-sm:before:text-zinc-500 max-sm:before:content-['Color']`}>
                      <select
                        value={sr.color}
                        onChange={(e) => onSizeChange(row.id, sr.id, { color: e.target.value })}
                        className={`${inputCls} w-28`}
                      >
                        {COLORS.map((c) => (
                          <option key={c || 'blank'} value={c}>{c || '—'}</option>
                        ))}
                      </select>
                    </td>
                    <td className={`${cellCls} max-sm:before:mb-0.5 max-sm:before:block max-sm:before:text-[10px] max-sm:before:text-zinc-500 max-sm:before:content-['Qty']`}>
                      <input
                        type="number"
                        min="0"
                        value={sr.qty}
                        onChange={(e) => onSizeChange(row.id, sr.id, { qty: e.target.value })}
                        className={`${inputCls} w-16 text-right`}
                        data-key="qty"
                        data-row-id={row.id}
                        data-size-id={sr.id}
                      />
                    </td>
                    <td className={`${cellCls} max-sm:before:mb-0.5 max-sm:before:block max-sm:before:text-[10px] max-sm:before:text-zinc-500 max-sm:before:content-['Dis%']`}>
                      <input
                        type="number"
                        min="0"
                        max="100"
                        value={sr.dis}
                        onChange={(e) => {
                          let v = Number(e.target.value);
                          if (v < 0) v = 0;
                          if (v > 100) v = 100;
                          onSizeChange(row.id, sr.id, { dis: String(v) });
                        }}
                        className={`${inputCls} w-16 text-right`}
                        data-key="dis"
                        data-row-id={row.id}
                        data-size-id={sr.id}
                      />
                    </td>
                    <td className={`${cellCls} max-sm:before:mb-0.5 max-sm:before:block max-sm:before:text-[10px] max-sm:before:text-zinc-500 max-sm:before:content-['MRP_₹']`}>
                      <input
                        type="number"
                        min="0"
                        value={sr.mrp}
                        onChange={(e) => onSizeChange(row.id, sr.id, { mrp: e.target.value })}
                        className={`${inputCls} w-20 text-right`}
                        data-key="mrp"
                        data-row-id={row.id}
                        data-size-id={sr.id}
                      />
                    </td>
                    <td className={`${cellCls} w-20 text-right font-tech text-zinc-300 max-sm:before:mb-0.5 max-sm:before:block max-sm:before:text-[10px] max-sm:before:text-zinc-500 max-sm:before:content-['Net_Rate'] max-sm:w-auto max-sm:text-left`}>{sr.netRate.toFixed(2)}</td>
                    <td className={`${cellCls} w-24 text-right font-tech text-cyan-300 max-sm:before:mb-0.5 max-sm:before:block max-sm:before:text-[10px] max-sm:before:text-zinc-500 max-sm:before:content-['Amount'] max-sm:w-auto max-sm:text-left`}>{sr.amount.toFixed(2)}</td>
                    <td className={`${cellCls} max-sm:col-span-2 max-sm:text-right`}>
                      <button
                        onClick={() => onRemoveSize(row.id, sr.id)}
                        className="rounded p-1 text-zinc-500 hover:bg-red-500/20 hover:text-red-400 max-sm:p-2.5"
                        title="Remove size row"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <datalist id={`fab-list-${row.id}`}>
            {suggestions.map((f) => (
              <option key={f} value={f} />
            ))}
          </datalist>
          <div className="mt-2 flex items-center justify-between max-sm:flex-col max-sm:items-stretch max-sm:gap-2">
            <button
              onClick={() => onAddSize(row.id, true)}
              className="inline-flex items-center gap-1 rounded bg-cyan-500/20 px-2.5 py-1 text-xs font-semibold text-cyan-300 hover:bg-cyan-500/30 max-sm:justify-center max-sm:py-2.5"
            >
              <Plus className="h-3.5 w-3.5" /> Size
            </button>
            <span className="text-[11px] text-zinc-500">
              {productLabel(row.product)} — {row.sizeRows.length} size line(s). Tab/Enter moves Size → Qty → Dis% → MRP → next size.
            </span>
          </div>
        </div>
      </td>
      <td />
      <td />
      <td className="hidden" onClick={() => onSelectRow(row.id)} data-active={activeRowId === row.id} />
    </tr>
  );
}

export function SizePanel(props: Props) {
  return <SizePanelInner {...props} />;
}

export function AddRowButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="inline-flex items-center gap-1 rounded bg-cyan-500 px-3 py-1.5 text-xs font-semibold text-black hover:bg-cyan-400 max-sm:py-2.5"
    >
      <Plus className="h-3.5 w-3.5" /> ADD ROW
    </button>
  );
}

export function DeleteRowButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="inline-flex items-center gap-1 rounded bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-500 max-sm:py-2.5"
    >
      <Trash2 className="h-3.5 w-3.5" /> DELETE ROW
    </button>
  );
}