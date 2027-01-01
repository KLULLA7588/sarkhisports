'use client';
import { openPrintWindow } from '@/lib/print-window';
import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, Check, Printer, FileText, RotateCcw, Plus, Trash2, MessageCircle } from 'lucide-react';
import { Clock } from '@/components/clock';
import { useDialog } from '@/components/dialog-provider';
import {
  PRODUCTS,
  SALES_BILL_HEADER,
  SHOP_NAME,
  PAYMENT_MODES,
  productDef,
  productLabel,
  shoeSizes,
} from '@/lib/constants';
import { todayISO, toDMY } from '@/lib/dates';
import { saveOrder, markMcBilled, type OrderRowInput } from '@/app/actions';
import {
  SizePanel,
  AddRowButton,
  DeleteRowButton,
  type ProductRow,
  type SizeRow,
} from '@/components/sales/size-panel';

const inputCls =
  'w-full rounded-lg border-2 border-zinc-600 bg-zinc-800 px-4 py-3 text-lg text-white outline-none focus:border-cyan-500 max-sm:min-h-11 max-sm:min-w-0 max-sm:border max-sm:px-3 max-sm:py-2 max-sm:text-base';

const labelCls = 'mb-2 block text-base font-semibold uppercase tracking-wide text-white max-sm:mb-1 max-sm:text-[11px] max-sm:tracking-wide max-sm:text-zinc-400';

let idCounter = 1;
function nextId() {
  return idCounter++;
}
const isTshirt = (p: string) =>
  `${p} ${productLabel(p)}`.toLowerCase().replace(/[^a-z]/g, '').includes('tshirt');
function emptySizeRow(): SizeRow {
  return { id: nextId(), size: '', pattern: '', fabric: '', color: '', qty: '', dis: '0', mrp: '', netRate: 0, amount: 0 };
}

function emptyProductRow(): ProductRow {
  return { id: nextId(), product: '', notes: '', sizeRows: [], nextSizeIdx: 0, shoeKind: 'kids', panelOpen: false };
}

function seedRows(n: number): ProductRow[] {
  return Array.from({ length: n }, () => emptyProductRow());
}

type PayRow = { id: number; mode: string; amount: string };

// Reads saved orders and returns the next free invoice number (null if the list can't be loaded)
async function loadInvoiceNumbers(): Promise<{ used: Set<string>; next: string } | null> {
  try {
    const res = await fetch('/api/orders/list', { cache: 'no-store' });
    if (!res.ok) return null;
    const data: { rows?: { invoice_no?: string | null }[] } = await res.json();
    const used = new Set<string>();
    let max = 17999;
    (data.rows || []).forEach((r) => {
      const no = r.invoice_no || '';
      used.add(no);
      const m = /^INV-(\d+)$/.exec(no);
      if (m) max = Math.max(max, Number(m[1]));
    });
    return { used, next: `INV-${max + 1}` };
  } catch {
    return null;
  }
}

export default function SalesPage() {
  const dialog = useDialog();
  const params = useSearchParams();
  const fromMc = params.get('from_mc') || '';
  const party = params.get('party') || '';

  const [invoiceNo, setInvoiceNo] = useState('');
  const [entryNo, setEntryNo] = useState(1);
  const [customer, setCustomer] = useState('');
  const [orderDate, setOrderDate] = useState('');
  const [deliveryDate, setDeliveryDate] = useState('');
  const [advanceDate, setAdvanceDate] = useState('');
  const [remarks, setRemarks] = useState('');
  const [rows, setRows] = useState<ProductRow[]>(() => seedRows(12));
  const [activeRowId, setActiveRowId] = useState<number | null>(null);
  const [logoRate, setLogoRate] = useState('');
  const [backRate, setBackRate] = useState('');
  const [discPct, setDiscPct] = useState('');
  const [discFlat, setDiscFlat] = useState('');
  const [gstPct, setGstPct] = useState('');
  const [payRows, setPayRows] = useState<PayRow[]>([{ id: nextId(), mode: 'Cash', amount: '' }]);
  const [balance, setBalance] = useState(0);
  const [success, setSuccess] = useState('');
  const [saving, setSaving] = useState(false);
  const savedHere = useRef(new Set<string>());

  const totalsRef = useRef({ gross: 0, items: 0, totalQty: 0, tshirtQty: 0, totalPrint: 0, net: 0 });

  useEffect(() => {
    loadInvoiceNumbers().then((n) => setInvoiceNo(n ? n.next : `INV-${Math.floor(18000 + Math.random() * 1000)}`));
    setEntryNo(Math.floor(Math.random() * 900) + 100);
    setOrderDate(todayISO());
  }, []);

  // ---------- totals ----------
  const recalcRow = (sr: SizeRow): SizeRow => {
    const mrp = Number(sr.mrp) || 0;
    const dis = Math.min(100, Math.max(0, Number(sr.dis) || 0));
    const qty = Number(sr.qty) || 0;
    const netRate = mrp - (mrp * dis) / 100;
    return { ...sr, netRate, amount: netRate * qty };
  };

  const updateTotals = useCallback(
    (currentRows: ProductRow[]) => {
      let gross = 0, items = 0, totalQty = 0, tshirtQty = 0;
      currentRows.forEach((r) => {
        const rowAmt = r.sizeRows.reduce((s, sr) => s + (sr.amount || 0), 0);
        const rowQty = r.sizeRows.reduce((s, sr) => s + (Number(sr.qty) || 0), 0);
        if (rowAmt > 0) {
          gross += rowAmt;
          items += 1;
          totalQty += rowQty;
          if (isTshirt(r.product)) tshirtQty += rowQty;
        }
      });
      const totalPrint = ((Number(logoRate) || 0) + (Number(backRate) || 0)) * tshirtQty;
      const dp = Math.min(100, Math.max(0, Number(discPct) || 0));
      const df = Math.max(0, Number(discFlat) || 0);
      const gp = Math.max(0, Number(gstPct) || 0);
      const disc = (gross * dp) / 100;
      const charges = Math.max(0, ((gross + totalPrint - disc - df) * gp) / 100);
      const net = Math.max(0, gross + totalPrint - disc - df + charges);
      totalsRef.current = { gross, items, totalQty, tshirtQty, totalPrint, net };
      setTotalsView({ gross, items, totalQty, totalPrint, net });
      setBalance(Math.max(0, net - payRows.reduce((s, p) => s + (p.mode && Number(p.amount) > 0 ? Number(p.amount) : 0), 0)));
    },
    [logoRate, backRate, discPct, discFlat, gstPct, payRows]
  );

  const [totalsView, setTotalsView] = useState({ gross: 0, items: 0, totalQty: 0, totalPrint: 0, net: 0 });
  useEffect(() => { updateTotals(rows); }, [rows, updateTotals]);

  // ---------- row ops ----------
  const patchRow = (rowId: number, patch: Partial<ProductRow>) => {
    setRows((cur) => cur.map((r) => (r.id === rowId ? { ...r, ...patch } : r)));
  };

  const patchSize = (rowId: number, sizeId: number, patch: Partial<SizeRow>) => {
    setRows((cur) =>
      cur.map((r) =>
        r.id === rowId
          ? { ...r, sizeRows: r.sizeRows.map((sr) => (sr.id === sizeId ? recalcRow({ ...sr, ...patch }) : sr)) }
          : r
      )
    );
  };

  const addRow = () => setRows((cur) => [...cur, emptyProductRow()]);

  const deleteRow = () => {
    if (activeRowId == null) return;
    setRows((cur) => {
      if (cur.length <= 1) return cur;
      const idx = cur.findIndex((r) => r.id === activeRowId);
      if (idx === -1) return cur;
      const next = cur.filter((r) => r.id !== activeRowId);
      return next;
    });
    setActiveRowId(null);
  };

  const priceJumpMRP = (sizeRows: SizeRow[]): string => {
    const mrps = sizeRows.map((sr) => Number(sr.mrp)).filter((v) => !Number.isNaN(v) && v > 0);
    if (mrps.length >= 2) {
      const gap = mrps[mrps.length - 1] - mrps[mrps.length - 2];
      return String(Math.round(mrps[mrps.length - 1] + gap));
    }
    return '';
  };

  const makeNewSizeRow = (row: ProductRow): SizeRow => {
    const def = productDef(row.product);
    const sr = emptySizeRow();
    if (def?.kidsAdults) {
      const list = shoeSizes(row.shoeKind);
      if (row.nextSizeIdx < list.length) sr.size = list[row.nextSizeIdx];
    } else if (def && def.sizes.length) {
      const list = def.sizes.map(String);
      if (row.nextSizeIdx < list.length) sr.size = list[row.nextSizeIdx];
    }
    sr.mrp = priceJumpMRP(row.sizeRows);
    return sr;
  };

  const addSize = (rowId: number, focusSize: boolean) => {
    setRows((cur) =>
      cur.map((r) => {
        if (r.id !== rowId) return r;
        const def = productDef(r.product);
        const count = def?.kidsAdults ? shoeSizes(r.shoeKind).length : def?.sizes.length ?? 0;
        const exhausted = count > 0 && r.nextSizeIdx >= count;
        const sr = makeNewSizeRow(r);
        return {
          ...r,
          sizeRows: [...r.sizeRows, sr],
          nextSizeIdx: count > 0 && !exhausted ? r.nextSizeIdx + 1 : r.nextSizeIdx,
        };
      })
    );
    if (focusSize) {
      setTimeout(() => {
        const el = document.querySelector<HTMLElement>(`#srp-${rowId} tr:last-child [data-key="size"]`);
        el?.focus();
      }, 30);
    }
  };

  const removeSize = (rowId: number, sizeId: number) => {
    setRows((cur) => cur.map((r) => (r.id === rowId ? { ...r, sizeRows: r.sizeRows.filter((sr) => sr.id !== sizeId) } : r)));
  };

  const onShoeKind = (rowId: number, kind: 'kids' | 'adults') => {
    setRows((cur) =>
      cur.map((r) => {
        if (r.id !== rowId) return r;
        const list = shoeSizes(kind);
        const sr1 = emptySizeRow(); sr1.size = list[0] || '';
        const sr2 = emptySizeRow(); sr2.size = list[1] || '';
        return { ...r, shoeKind: kind, sizeRows: [sr1, sr2], nextSizeIdx: 2 };
      })
    );
  };

  // keyboard flow
  const onSizeKey = (e: React.KeyboardEvent, rowId: number, sizeId: number, key: 'size' | 'qty' | 'dis' | 'mrp') => {
    if (e.key !== 'Tab' && e.key !== 'Enter') return;
    e.preventDefault();
    const order: typeof key[] = ['size', 'qty', 'dis', 'mrp'];
    const idx = order.indexOf(key);
    if (idx < order.length - 1) {
      const nextKey = order[idx + 1];
      const cur = document.querySelector<HTMLElement>(`[data-key="${nextKey}"][data-size-id="${sizeId}"]`);
      cur?.focus();
    } else {
      // auto-add next size row and focus it
      const row = rows.find((r) => r.id === rowId);
      if (!row) return;
      addSize(rowId, true);
    }
  };

  // product selection
  const onProductChange = (rowId: number, value: string) => {
    setActiveRowId(rowId);
    setRows((cur) =>
      cur.map((r) => {
        if (r.id !== rowId) return r;
        const def = productDef(value);
        const sizeRows: SizeRow[] = [];
        if (def?.kidsAdults) {
          const list = shoeSizes(r.shoeKind === 'kids' ? 'kids' : 'adults');
          const s1 = emptySizeRow(); s1.size = list[0] || '';
          const s2 = emptySizeRow(); s2.size = list[1] || '';
          sizeRows.push(s1, s2);
          return { ...r, product: value, sizeRows, nextSizeIdx: 2, panelOpen: true };
        }
        if (def && def.sizes.length) {
          const list = def.sizes.map(String);
          const s1 = emptySizeRow(); s1.size = list[0] || '';
          const s2 = emptySizeRow(); s2.size = list[1] || '';
          sizeRows.push(s1, s2);
          return { ...r, product: value, sizeRows, nextSizeIdx: 2, panelOpen: true };
        }
        const s1 = emptySizeRow();
        sizeRows.push(s1);
        return { ...r, product: value, sizeRows, nextSizeIdx: 1, panelOpen: true };
      })
    );
  };

  // ---------- payment ----------
  const addPayRow = () => setPayRows((cur) => [...cur, { id: nextId(), mode: '', amount: '' }]);
  const patchPay = (id: number, patch: Partial<PayRow>) =>
    setPayRows((cur) => cur.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  const removePay = (id: number) => setPayRows((cur) => cur.filter((p) => p.id !== id));
  useEffect(() => {
    const paid = payRows.reduce((s, p) => s + (p.mode && Number(p.amount) > 0 ? Number(p.amount) : 0), 0);
    setBalance(Math.max(0, totalsRef.current.net - paid));
  }, [payRows, totalsView.net]);

  // ---------- confirm ----------
  const collectAllItems = () => {
    return rows
      .filter((r) => r.product && r.sizeRows.some((sr) => Number(sr.qty) > 0))
      .map((r) => {
        const sizes = r.sizeRows
          .filter((sr) => Number(sr.qty) > 0)
          .map((sr) => ({
            size: sr.size || sr.size === '' ? sr.size : '',
            qty: Number(sr.qty) || 0,
            mrp: Number(sr.mrp) || 0,
            dis: Number(sr.dis) || 0,
            netRate: Number(sr.netRate.toFixed(2)),
            pattern: sr.pattern,
            fabric: sr.fabric,
            color: sr.color,
          }));
        const quantity = sizes.reduce((s, x) => s + x.qty, 0);
        const total = sizes.reduce((s, x) => s + x.qty * x.netRate, 0);
        return {
          product: r.product,
          notes: r.notes,
          size_rate: sizes,
          quantity,
          price: sizes[0]?.mrp ?? 0,
          size: sizes[0]?.size ?? '',
          total,
        };
      });
  };

  const collectedPayment = () =>
    payRows
      .filter((p) => p.mode && Number(p.amount) > 0)
      .map((p) => `${p.mode}:${Number(p.amount)}`)
      .join(', ');

  const confirmOrder = async () => {
    if (!customer.trim()) {
      await dialog.alert('Customer Name Required', 'Please enter the customer name.', 'warn');
      document.getElementById('customer-name')?.focus();
      return;
    }
    const items = collectAllItems();
    if (!items.length) {
      await dialog.alert('No Items Added', 'Add at least one item with quantity before confirming.', 'warn');
      return;
    }
    setSaving(true);
    // another phone or computer may have used this number since the page was opened
    const latest = await loadInvoiceNumbers();
    if (latest && !savedHere.current.has(invoiceNo) && (!invoiceNo || latest.used.has(invoiceNo))) {
      setSaving(false);
      setInvoiceNo(latest.next);
      await dialog.alert('Invoice Number Changed', `${invoiceNo || 'The number'} is not available. This order is now ${latest.next}. Press Confirm Order again.`, 'warn');
      return;
    }
    const t = totalsRef.current;
    const res = await saveOrder({
      customer_name: customer,
      invoice_no: invoiceNo,
      order_date: orderDate,
      delivery_date: deliveryDate || null,
      advance_date: advanceDate || null,
      bill_type: 'Regular Bill',
      bill_status: 'Pending',
      remarks,
      discount_pct: Math.min(100, Math.max(0, Number(discPct) || 0)),
      discount_flat: Math.max(0, Number(discFlat) || 0),
      extra_charges: Math.max(0, Number(gstPct) || 0) > 0
        ? Math.max(0, ((t.gross + t.totalPrint - (t.gross * Math.min(100, Math.max(0, Number(discPct) || 0))) / 100 - Math.max(0, Number(discFlat) || 0)) * (Number(gstPct) || 0)) / 100)
        : 0,
      print_charges: t.totalPrint,
      gross_amount: t.gross,
      net_amount: t.net,
      payment_modes: collectedPayment(),
      rows: items.map<OrderRowInput>((it) => ({
        product: it.product,
        size: it.size,
        pattern: it.size_rate[0]?.pattern || '',
        fabric: it.size_rate[0]?.fabric || '',
        color: it.size_rate[0]?.color || '',
        quantity: it.quantity,
        price: it.price,
        total: it.total,
      })),
      size_rate_json: items.map((it) => ({ product: it.product, sizes: it.size_rate })),
      all_items_json: items,
    });
    setSaving(false);
    if (!res.ok) {
      await dialog.alert('Save Failed', res.error || 'Could not save the order.', 'warn');
      return;
    }
    savedHere.current.add(invoiceNo);
    setSuccess(`Order saved! ${items.length} item(s) saved for Invoice ${invoiceNo}.`);
    if (fromMc) {
      localStorage.setItem(`mc_bill_made_${fromMc}`, '1');
      await markMcBilled(fromMc);
    }
    setTimeout(() => setSuccess(''), 6000);
  };

  // ---------- print bill ----------
  const printBill = () => {
    const items = collectAllItems();
    if (!customer.trim() || !items.length) {
      dialog.alert('Cannot Print', 'Customer name and at least one item are required.', 'warn');
      return;
    }
    const t = totalsRef.current;
    const dp = Math.min(100, Math.max(0, Number(discPct) || 0));
    const df = Math.max(0, Number(discFlat) || 0);
    const gp = Math.max(0, Number(gstPct) || 0);
    const disc = (t.gross * dp) / 100;
    const charges = Math.max(0, ((t.gross + t.totalPrint - disc - df) * gp) / 100);
    const pays = payRows.filter((p) => p.mode && Number(p.amount) > 0);
    const win = openPrintWindow();
    if (!win) return;
    const money = (n: number) => `₹ ${n.toFixed(2)}`;
    let serial = 0;
    const itemRowsHtml = rows
      .filter((r) => r.product && r.sizeRows.some((sr) => Number(sr.qty) > 0))
      .map((r) => {
        return r.sizeRows
          .filter((sr) => Number(sr.qty) > 0)
          .map((sr, si) => {
            if (si === 0) serial += 1;
            const pattern = sr.pattern || '';
            const fabric = sr.fabric || '';
            const color = sr.color || '';
            return `<tr>
              <td>${si === 0 ? serial : ''}</td>
              <td class="bold">${si === 0 ? productLabel(r.product) : ''}</td>
              <td>${pattern}</td><td>${fabric}</td><td>${color}</td>
              <td class="text-center">${sr.size}</td>
              <td class="text-right">${Number(sr.qty)}</td>
              <td class="text-right">${money(Number(sr.mrp) || 0)}</td>
              <td class="text-right">${Number(sr.dis) > 0 ? Number(sr.dis) + '%' : ''}</td>
              <td class="text-right">${money(sr.netRate)}</td>
              <td class="text-right bold">${money(sr.amount)}</td>
              <td>${si === 0 ? r.notes : ''}</td>
            </tr>`;
          })
          .join('');
      })
      .join('');
    win.document.write(`<!DOCTYPE html><html><head><title>${invoiceNo}</title>
      <style>@page{margin:0}
        body{font-family:Arial,Helvetica,sans-serif;color:#000;margin:24px;font-size:12px}
        .hdr{text-align:center}
        .hdr h1{margin:0;font-size:22px}
        .hdr p{margin:2px 0}
        hr{border:none;border-top:2px solid #000;margin:8px 0}
        .info{display:flex;border:1px solid #000;margin:10px 0}
        .info div{flex:1;padding:6px 8px;border-right:1px solid #000}
        .info div:last-child{border-right:none}
        .lbl{font-size:9px;color:#444;text-transform:uppercase}
        .val{font-weight:bold;font-size:13px}
        table{width:100%;border-collapse:collapse}
        th{background:#000;color:#fff;font-size:10px;padding:4px 5px;text-align:left}
        td{border:1px solid #000;padding:3px 5px;font-size:11px}
        .text-right{text-align:right}.text-center{text-align:center}.bold{font-weight:bold}
        .print-line{display:flex;justify-content:space-between;padding:3px 6px;border:1px solid #000;border-top:none;font-size:11px}
        .tot{display:flex;justify-content:space-between;margin-top:10px}
        .tot-l{width:58%}
        .tot-r{width:40%;border:1px solid #000;padding:6px}
        .tr{display:flex;justify-content:space-between;padding:2px 4px;font-size:11px}
        .net{background:#000;color:#fff;font-weight:bold;padding:4px 6px;margin-top:3px;display:flex;justify-content:space-between;font-size:13px}
        .pay-chip{display:inline-block;border:1px solid #000;padding:2px 8px;margin:2px;font-size:11px}
        .foot{margin-top:24px;text-align:center;font-size:11px}
        .sign{display:flex;justify-content:space-between;margin-top:18px;font-size:11px}
        @media print{body{margin:10mm}}
      </style></head><body>
      <div class="hdr"><h1>${SHOP_NAME}</h1><p>${SALES_BILL_HEADER}</p></div><hr/>
      <div class="info">
        <div><div class="lbl">Customer Name</div><div class="val">${customer.toUpperCase()}</div></div>
        <div><div class="lbl">Order Date</div><div class="val">${toDMY(orderDate)}</div></div>
        <div><div class="lbl">Delivery Date</div><div class="val">${deliveryDate ? toDMY(deliveryDate) : '—'}</div></div>
        ${advanceDate ? `<div><div class="lbl">Advance Date</div><div class="val">${toDMY(advanceDate)}</div></div>` : ''}
      </div>
      <table><thead><tr><th>#</th><th>Product</th><th>Pattern</th><th>Fabric</th><th>Color</th><th>Size</th><th class="text-right">Qty</th><th class="text-right">MRP</th><th class="text-right">Dis%</th><th class="text-right">Net Rate</th><th class="text-right">Amount</th><th>Notes</th></tr></thead>
      <tbody>${itemRowsHtml}</tbody></table>
      ${t.totalPrint > 0 ? `<div class="print-line"><span>↳ Print Charges — Logo ₹${Number(logoRate) || 0} + Back ₹${Number(backRate) || 0} × ${t.tshirtQty} pcs</span><span class="bold">${money(t.totalPrint)}</span></div>` : ''}
      <table><tfoot><tr><td colspan="6" class="bold">TOTAL QTY &amp; GROSS</td><td class="text-right bold">${t.totalQty}</td><td colspan="3"></td><td class="text-right bold">${money(t.gross)}</td><td></td></tr></tfoot></table>
      <div class="tot"><div class="tot-l">
        <div class="tr"><span>Gross Amount</span><span class="bold">${money(t.gross)}</span></div>
        ${t.totalPrint > 0 ? `<div class="tr" style="color:#b45309"><span>Print Charges</span><span>+ ${money(t.totalPrint)}</span></div>` : ''}
        ${dp > 0 ? `<div class="tr"><span>Discount (${dp}%)</span><span>- ${money(disc)}</span></div>` : ''}
        ${df > 0 ? `<div class="tr"><span>Discount Flat</span><span>- ${money(df)}</span></div>` : ''}
        ${charges !== 0 ? `<div class="tr"><span>Charges / GST (${gp}%)</span><span>${money(charges)}</span></div>` : ''}
        <div class="net"><span>NET AMOUNT</span><span>${money(t.net)}</span></div>
      </div>
      <div class="tot-r"><strong>PAYMENT DETAILS</strong><br/>
        ${pays.length ? pays.map((p) => `<span class="pay-chip">${p.mode}: ₹${Number(p.amount).toFixed(2)}</span>`).join('') : '—'}
      </div></div>
      ${remarks ? `<div class="print-line"><span>Remarks: ${remarks}</span></div>` : ''}
      <div class="foot">Thank you for your order! Goods once sold will not be taken back.</div>
      <div class="sign"><span></span><span>Authorised Signatory</span></div>
      <script>window.onload=function(){window.focus();window.print();}</script>
      </body></html>`);
    win.document.close();
  };

  // ---------- master copy print (production sheet) ----------
    const printMasterFromSales = () => {
    const items = collectAllItems();
    if (!customer.trim() || !items.length) {
      dialog.alert('Cannot Print', 'Customer name and at least one item are required.', 'warn');
      return;
    }
    const win = openPrintWindow();
    if (!win) return;
    let serial = 0;
    const itemRowsHtml = rows
      .filter((r) => r.product && r.sizeRows.some((sr) => Number(sr.qty) > 0))
      .map((r) => {
        return r.sizeRows
          .filter((sr) => Number(sr.qty) > 0)
          .map((sr, si) => {
            if (si === 0) serial += 1;
            const printNote =
              isTshirt(r.product) && si === 0 && ((Number(logoRate) || 0) > 0 || (Number(backRate) || 0) > 0)
                ? `<br/><span style="font-size:9px">(${[(Number(logoRate) || 0) > 0 ? 'Logo' : '', (Number(backRate) || 0) > 0 ? 'Back' : ''].filter(Boolean).join(' + ')} print)</span>`
                : '';
            return `<tr>
              <td>${si === 0 ? serial : ''}</td>
              <td class="bold">${si === 0 ? productLabel(r.product) : ''}${printNote}</td>
              <td>${sr.pattern || ''}</td><td>${sr.fabric || ''}</td><td>${sr.color || ''}</td>
              <td class="text-center">${sr.size}</td>
              <td class="text-right bold">${Number(sr.qty)}</td>
              <td>${si === 0 ? r.notes : ''}</td>
            </tr>`;
          })
          .join('');
      })
      .join('');
    const totalQty = items.reduce((s, it) => s + it.quantity, 0);
    win.document.write(`<!DOCTYPE html><html><head><title>MASTER COPY ${invoiceNo}</title>
      <style>@page{margin:0}
        body{font-family:Arial,Helvetica,sans-serif;color:#000;margin:24px;font-size:12px}
        .hdr{text-align:center}
        .hdr h1{margin:0;font-size:22px}
        .hdr p{margin:2px 0}
        hr{border:none;border-top:2px solid #000;margin:8px 0}
        .title{border:3px double #000;text-align:center;font-size:16px;font-weight:bold;padding:6px;margin:10px 0}
        .info{display:flex;border:1px solid #000;margin:10px 0}
        .info div{flex:1;padding:6px 8px;border-right:1px solid #000}
        .info div:last-child{border-right:none}
        .lbl{font-size:9px;color:#444;text-transform:uppercase}
        .val{font-weight:bold;font-size:13px}
        table{width:100%;border-collapse:collapse}
        th{background:#000;color:#fff;font-size:10px;padding:4px 5px;text-align:left}
        td{border:1px solid #000;padding:3px 5px;font-size:11px}
        .text-right{text-align:right}.text-center{text-align:center}.bold{font-weight:bold}
        .print-line{display:flex;justify-content:space-between;padding:3px 6px;border:1px solid #000;border-top:none;font-size:11px}
        .sign{display:flex;justify-content:space-between;margin-top:30px;font-size:11px}
        @media print{body{margin:10mm}}
      </style></head><body>
      <div class="hdr"><h1>${SHOP_NAME}</h1><p>${SALES_BILL_HEADER}</p></div><hr/>
      <div class="title">MASTER COPY</div>
      <div class="info">
        <div><div class="lbl">Customer Name</div><div class="val">${customer.toUpperCase()}</div></div>
        <div><div class="lbl">Order Date</div><div class="val">${toDMY(orderDate)}</div></div>
        <div><div class="lbl">Delivery Date</div><div class="val">${deliveryDate ? toDMY(deliveryDate) : '—'}</div></div>
        ${advanceDate ? `<div><div class="lbl">Advance Date</div><div class="val">${toDMY(advanceDate)}</div></div>` : ''}
      </div>
      <table><thead><tr><th>#</th><th>Product</th><th>Pattern</th><th>Fabric</th><th>Color</th><th>Size</th><th class="text-right">Qty</th><th>Notes</th></tr></thead>
      <tbody>${itemRowsHtml}</tbody>
      <tfoot><tr><td colspan="6" class="bold">TOTAL QTY</td><td class="text-right bold">${totalQty}</td><td></td></tr></tfoot></table>
      ${remarks ? `<div class="print-line"><span>Remarks: ${remarks}</span></div>` : ''}
      <div class="sign"><span></span><span>Authorised Signatory</span></div>
      <script>window.onload=function(){window.focus();window.print();}</script>
      </body></html>`);
    win.document.close();
  };

  // ---------- clear ----------
  const clearAll = async () => {
    const ok = await dialog.confirm(
      'Clear All Data',
      'This will erase all entered data. Are you sure?',
      'Clear'
    );
    if (!ok) return;
    const latest = await loadInvoiceNumbers();
    setInvoiceNo(latest ? latest.next : `INV-${Number(invoiceNo.replace('INV-', '')) + 1}`);
    setCustomer('');
    setRemarks('');
    setAdvanceDate('');
    setDeliveryDate('');
    setDiscPct('');
    setDiscFlat('');
    setGstPct('');
    setLogoRate('');
    setBackRate('');
    setPayRows([{ id: nextId(), mode: 'Cash', amount: '' }]);
    setRows(seedRows(12));
    setActiveRowId(null);
    setSuccess('');
  };

  // ---------- whatsapp ----------
  const whatsappSend = async () => {
    const items = collectAllItems();
    if (!customer.trim() || !items.length) {
      await dialog.alert('Cannot Send', 'Customer name and at least one item are required.', 'warn');
      return;
    }
    const t = totalsRef.current;
    const dp = Math.min(100, Math.max(0, Number(discPct) || 0));
    const df = Math.max(0, Number(discFlat) || 0);
    const gp = Math.max(0, Number(gstPct) || 0);
    const disc = (t.gross * dp) / 100;
    const charges = Math.max(0, ((t.gross + t.totalPrint - disc - df) * gp) / 100);
    try {
      const res = await fetch('/api/generate-pdf', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          invoice_no: invoiceNo,
          customer_name: customer,
          order_date: orderDate,
          delivery_date: deliveryDate,
          advance_date: advanceDate,
          items: items.map((it) => ({
            product: productLabel(it.product),
            pattern: it.size_rate[0]?.pattern || '',
            fabric: it.size_rate[0]?.fabric || '',
            color: it.size_rate[0]?.color || '',
            notes: it.notes,
            sizes: it.size_rate,
          })),
          gross: t.gross,
          printCharges: t.totalPrint,
          logoPerPc: Number(logoRate) || 0,
          backPerPc: Number(backRate) || 0,
          tshirtQty: t.tshirtQty,
          discPct: dp,
          discFlat: df,
          gstPct: gp,
          net: t.net,
          payments: payRows.filter((p) => p.mode && Number(p.amount) > 0).map((p) => ({ mode: p.mode, amount: Number(p.amount) })),
          remarks,
        }),
      });
      if (!res.ok) {
        const info = await res.json().catch(() => null);
        throw new Error(info?.error || `Server error ${res.status}`);
      }
      const blob = await res.blob();
      const name = `Bill_${invoiceNo}_${customer}`.replace(/[\\/:*?"<>|]+/g, '-') + '.pdf';
      const file = new File([blob], name, { type: 'application/pdf' });
      const canShare = !!navigator.canShare && navigator.canShare({ files: [file] });
      const go = await dialog.confirm(
        'PDF Ready',
        canShare ? 'Click Share, choose WhatsApp, then pick the contact.' : 'The PDF will download. Attach it in WhatsApp.',
        canShare ? 'Share' : 'Download'
      );
      if (!go) return;
      if (canShare) {
        await navigator.share({ files: [file] });
      } else {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = name;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        window.open('https://wa.me/?text=' + encodeURIComponent(`Bill ${invoiceNo}`), '_blank');
      }
    } catch (e) {
      if (e instanceof Error && e.name === 'AbortError') return; // share window closed
      await dialog.alert('PDF Failed', e instanceof Error ? e.message : 'Could not generate the PDF.', 'warn');
    }
  };

  const askPhone = (): Promise<string | null> =>
    new Promise((resolve) => {
      let value = '91';
      let open = true;
      const close = (val: string | null) => {
        open = false;
        document.getElementById('wa-modal')?.remove();
        resolve(val);
      };
      const wrap = document.createElement('div');
      wrap.id = 'wa-modal';
      wrap.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.7);z-index:10000;display:flex;align-items:center;justify-content:center';
      wrap.innerHTML = `
        <div style="background:#18181b;border:2px solid #52525b;border-radius:14px;padding:32px;width:480px;font-family:var(--font-inter),sans-serif">
          <h3 style="color:#ffffff;margin:0 0 10px;font-size:26px">WhatsApp Number</h3>
          <p style="color:#f4f4f5;margin:0 0 16px;font-size:18px">Enter the customer's WhatsApp number with country code.</p>
          <input id="wa-phone" value="91" inputmode="numeric" style="width:100%;box-sizing:border-box;background:#27272a;border:2px solid #71717a;color:#ffffff;border-radius:8px;padding:14px;font-size:24px;outline:none" />
          <p style="color:#e4e4e7;margin:10px 0 20px;font-size:17px">India format: 91XXXXXXXXXX</p>
          <div style="display:flex;justify-content:flex-end;gap:12px">
            <button id="wa-cancel" style="background:#3f3f46;color:#ffffff;border:none;border-radius:8px;padding:12px 24px;font-size:20px">Cancel</button>
            <button id="wa-ok" style="background:#25D366;color:#000;border:none;border-radius:8px;padding:12px 24px;font-size:20px;font-weight:700">Send</button>
          </div>
        </div>`;
      document.body.appendChild(wrap);
      const input = wrap.querySelector('#wa-phone') as HTMLInputElement;
      input.focus();
      input.select();
      input.addEventListener('input', () => {
        input.value = input.value.replace(/\D/g, '');
        value = input.value;
      });
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') close(value);
        if (e.key === 'Escape') close(null);
      });
      wrap.querySelector('#wa-cancel')?.addEventListener('click', () => close(null));
      wrap.querySelector('#wa-ok')?.addEventListener('click', () => close(value));
      wrap.addEventListener('mousedown', (e) => {
        if (e.target === wrap && open) close(null);
      });
    });

  const t = totalsView;
  const balanceDisplay = balance;

  return (
    <div className="min-h-screen bg-zinc-950 font-barlow text-white">
      {/* top bar */}
      <div className="sticky top-0 z-40 flex items-center justify-between border-b-2 border-zinc-700 bg-zinc-900 px-6 py-3 text-lg max-sm:flex-wrap max-sm:gap-2 max-sm:px-2 max-sm:py-2 max-sm:text-xs">
        <div className="flex items-center gap-4 max-sm:w-full max-sm:justify-between max-sm:gap-2">
 <Link href="/home" className="inline-flex items-center gap-2 rounded-lg border-2 border-zinc-600 bg-zinc-800 px-4 py-2 font-semibold text-cyan-300 hover:bg-zinc-700 max-sm:gap-1 max-sm:border max-sm:px-2.5 max-sm:py-2">
            <ArrowLeft className="h-5 w-5" /> Back
          </Link>

          <span className="font-tech rounded-lg bg-cyan-500/20 px-4 py-2 font-semibold text-cyan-200 max-sm:px-2">Entry No. {entryNo}</span>
          <span className="font-tech rounded-lg bg-zinc-800 px-4 py-2 text-white max-sm:px-2">Invoice: <b className="text-cyan-300">{invoiceNo}</b></span>
        </div>
        <div className="flex items-center gap-3 max-sm:w-full max-sm:justify-between">
          <span className="rounded-full bg-zinc-800 px-4 py-2 text-white max-sm:px-3 max-sm:py-1">User: ADMIN</span>
          <span className="font-tech rounded-full bg-zinc-800 px-4 py-2 text-white max-sm:px-3 max-sm:py-1"><Clock /></span>
        </div>
      </div>

      <main className="w-full px-6 py-6 max-sm:px-2 max-sm:pb-24 max-sm:pt-3">
        {/* header panel */}
        <div className="rounded-2xl border-2 border-zinc-700 bg-zinc-900 p-6 max-sm:border max-sm:p-3">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-zinc-700 pb-4">
            <div>
              <h1 className="font-tech text-3xl font-bold text-cyan-400 max-sm:text-xl">{SHOP_NAME}</h1>
              <p className="font-tech mt-1 text-base text-zinc-200 max-sm:text-xs max-sm:text-zinc-400">{SALES_BILL_HEADER}</p>
            </div>
            <div className="flex gap-1">
              <span className="font-tech rounded-lg border-2 border-zinc-600 bg-zinc-800 px-5 py-2 text-lg font-semibold text-cyan-300 max-sm:border max-sm:px-3 max-sm:py-1 max-sm:text-xs">
                Detail Stock
              </span>
            </div>
          </div>
          <div className="mt-5 grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-6 max-sm:mt-3 max-sm:gap-3">
            <label className="col-span-2">
              <span className={labelCls}>Customer Name *</span>
              <input id="customer-name" value={customer} onChange={(e) => setCustomer(e.target.value)}
                className={`${inputCls} font-semibold`} placeholder="Customer name" />
            </label>
            <label className="max-sm:min-w-0">
              <span className={labelCls}>Order Date</span>
              <input type="date" value={orderDate} onChange={(e) => setOrderDate(e.target.value)} className={inputCls} />
            </label>
            <label className="max-sm:min-w-0">
              <span className={labelCls}>Delivery Date</span>
              <input type="date" value={deliveryDate} onChange={(e) => setDeliveryDate(e.target.value)} className={inputCls} />
            </label>
            <label className="max-sm:min-w-0">
              <span className={labelCls}>Advance Date</span>
              <input type="date" value={advanceDate} onChange={(e) => setAdvanceDate(e.target.value)} className={inputCls} />
            </label>
            <label className="max-sm:col-span-2">
              <span className={labelCls}>Remarks / Notes</span>
              <input value={remarks} onChange={(e) => setRemarks(e.target.value)} className={inputCls} placeholder="Remarks" />
            </label>
          </div>
          <input type="hidden" value="Regular Bill" />
          <input type="hidden" value="Pending" />
        </div>

        {success && (
          <div className="mt-4 flex items-center gap-3 rounded-xl border-2 border-emerald-600 bg-emerald-900/40 px-5 py-4 text-lg font-semibold text-emerald-200 max-sm:px-3 max-sm:py-3 max-sm:text-sm">
            <Check className="h-6 w-6 max-sm:h-4 max-sm:w-4" /> {success}
          </div>
        )}

        {/* product grid */}
        <div className="mt-5 overflow-x-auto rounded-2xl border-2 border-zinc-700 bg-zinc-900 max-sm:mt-3 max-sm:overflow-visible max-sm:border-0 max-sm:bg-transparent">
          <table className="w-full text-lg sm:min-w-[900px] max-sm:block max-sm:text-sm">
            <thead className="max-sm:hidden">
              <tr className="border-b-2 border-zinc-700 bg-zinc-800 text-left text-base font-semibold uppercase tracking-wide text-white">
                <th className="px-4 py-4 w-16">#</th>
                <th className="px-4 py-4 w-72">Product</th>
                <th className="px-4 py-4">Size — Pattern — Fabric — Color — MRP — Dis% — Net Rate — Qty — Amount</th>
                <th className="px-4 py-4 w-72">Notes</th>
              </tr>
            </thead>
            <tbody className="max-sm:block max-sm:[&>tr:has(>td[colspan])]:mb-3 max-sm:[&>tr:has(>td[colspan])]:block max-sm:[&>tr>td[colspan]]:block max-sm:[&>tr>td:empty]:hidden">
              {rows.map((r, idx) => (
                <Fragment key={r.id}>
                  <ProductRowEl
                    row={r}
                    idx={idx}
                    active={activeRowId === r.id}
                    onSelect={() => setActiveRowId(r.id)}
                    onProductChange={onProductChange}
                    patchRow={patchRow}
                    onSizeKey={onSizeKey}
                  />
                  {r.product && r.panelOpen && (
                    <SizePanel
                      row={r}
                      onUpdate={patchRow}
                      onSizeChange={patchSize}
                      onAddSize={addSize}
                      onRemoveSize={removeSize}
                      onShoeKind={onShoeKind}
                      activeRowId={activeRowId}
                      onSelectRow={setActiveRowId}
                    />
                  )}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-3 max-sm:grid max-sm:grid-cols-2 max-sm:gap-2">
          <AddRowButton onClick={addRow} />
          <DeleteRowButton onClick={deleteRow} />
          {activeRowId != null && (
            <span className="text-base text-zinc-100 max-sm:col-span-2 max-sm:text-xs">Row selected — DELETE ROW removes it (min 1 row kept).</span>
          )}
        </div>

        {/* footer + summary */}
        <div className="mt-5 grid gap-5 lg:grid-cols-3 max-sm:gap-3">
          <div className="rounded-2xl border-2 border-zinc-700 bg-zinc-900 p-6 max-sm:border max-sm:p-3">
            <h3 className="mb-4 text-lg font-bold uppercase tracking-wide text-white max-sm:mb-3 max-sm:text-sm">T-Shirt Print Charges</h3>
            <div className="flex gap-4">
              <label className="flex-1 max-sm:min-w-0">
                <span className={labelCls}>Logo ₹/pc</span>
                <input type="number" min="0" value={logoRate} onChange={(e) => setLogoRate(e.target.value)} className={inputCls} />
              </label>
              <label className="flex-1 max-sm:min-w-0">
                <span className={labelCls}>Back ₹/pc</span>
                <input type="number" min="0" value={backRate} onChange={(e) => setBackRate(e.target.value)} className={inputCls} />
              </label>
            </div>
            <p className="mt-4 text-lg text-zinc-100">× {t.items >= 0 ? tshirtQtyView(rows) : 0} T-Shirt pcs</p>
            <p className="font-tech mt-1 text-2xl font-bold text-orange-400">₹ {t.totalPrint.toFixed(2)}</p>
          </div>

          <div className="rounded-2xl border-2 border-zinc-700 bg-zinc-900 p-6 max-sm:border max-sm:p-3">
            <h3 className="mb-4 text-lg font-bold uppercase tracking-wide text-white max-sm:mb-3 max-sm:text-sm">Payment Modes</h3>
            {payRows.map((p) => (
              <div key={p.id} className="mb-3 flex items-center gap-3 max-sm:gap-2">
                <select value={p.mode} onChange={(e) => patchPay(p.id, { mode: e.target.value })} className={`${inputCls} w-44 max-sm:w-32 max-sm:shrink-0`}>
                  <option value="">Mode…</option>
                  {PAYMENT_MODES.map((m) => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                </select>
                <input type="number" min="0" value={p.amount} onChange={(e) => patchPay(p.id, { amount: e.target.value })}
                  placeholder="0.00" className={`${inputCls} text-right`} />
                <button onClick={() => removePay(p.id)} className="rounded-lg px-3 py-2 text-xl text-zinc-200 hover:bg-red-500/20 hover:text-red-400 max-sm:min-h-11 max-sm:shrink-0">
                  ✕
                </button>
              </div>
            ))}
            <button onClick={addPayRow} className="mt-2 inline-flex items-center gap-2 text-lg font-semibold text-cyan-400 hover:text-cyan-300 max-sm:w-full max-sm:justify-center max-sm:rounded-lg max-sm:border max-sm:border-dashed max-sm:border-cyan-800 max-sm:py-2.5 max-sm:text-sm">
              <Plus className="h-5 w-5" /> Add Payment Mode
            </button>
            <div className="mt-4 flex justify-between border-t-2 border-zinc-700 pt-4 text-xl">
              <span className="font-semibold text-white max-sm:text-base">Balance Due</span>
              <span className={`font-tech text-2xl font-bold ${balanceDisplay > 0 ? 'text-red-400' : 'text-emerald-400'}`}>
                ₹ {balanceDisplay.toFixed(2)}
              </span>
            </div>
          </div>

          <div className="rounded-2xl border-2 border-zinc-700 bg-zinc-900 p-6 max-sm:border max-sm:p-3">
            <div className="flex justify-between py-2 text-lg max-sm:text-sm">
              <span className="text-zinc-100">Gross Amount</span>
              <span className="font-tech font-semibold">₹ {t.gross.toFixed(2)}</span>
            </div>
            {t.totalPrint > 0 && (
              <div className="flex justify-between py-2 text-lg text-orange-400 max-sm:text-sm">
                <span>Print Charges</span>
                <span className="font-tech font-semibold">+ ₹ {t.totalPrint.toFixed(2)}</span>
              </div>
            )}
            <div className="flex items-center justify-between gap-3 py-2 text-lg max-sm:gap-2 max-sm:text-sm">
              <span className="text-zinc-100">Discount %</span>
              <div className="flex items-center gap-3 max-sm:min-w-0 max-sm:gap-2">
                <input type="number" min="0" max="100" value={discPct} onChange={(e) => setDiscPct(e.target.value)}
                  className={`${inputCls} w-28 text-right max-sm:w-20`} placeholder="0" />
                <span className="font-tech font-semibold text-red-400 max-sm:min-w-20 max-sm:text-right">- ₹ {((t.gross * (Number(discPct) || 0)) / 100).toFixed(2)}</span>
              </div>
            </div>
            <div className="flex items-center justify-between gap-3 py-2 text-lg max-sm:gap-2 max-sm:text-sm">
              <span className="text-zinc-100">Discount ₹</span>
              <div className="flex items-center gap-3 max-sm:min-w-0 max-sm:gap-2">
                <input type="number" min="0" value={discFlat} onChange={(e) => setDiscFlat(e.target.value)}
                  className={`${inputCls} w-32 text-right max-sm:w-20`} placeholder="0" />
                <span className="font-tech font-semibold text-red-400 max-sm:min-w-20 max-sm:text-right">- ₹ {(Number(discFlat) || 0).toFixed(2)}</span>
              </div>
            </div>
            <div className="flex items-center justify-between gap-3 py-2 text-lg max-sm:gap-2 max-sm:text-sm">
              <span className="text-zinc-100">Charges (GST %)</span>
              <div className="flex items-center gap-3 max-sm:min-w-0 max-sm:gap-2">
                <input type="number" min="0" value={gstPct} onChange={(e) => setGstPct(e.target.value)}
                  className={`${inputCls} w-28 text-right max-sm:w-20`} placeholder="0" />
                <span className="font-tech font-semibold text-white max-sm:min-w-20 max-sm:text-right">₹ {Math.max(0, ((t.gross + t.totalPrint - (t.gross * (Number(discPct) || 0)) / 100 - (Number(discFlat) || 0)) * (Number(gstPct) || 0)) / 100).toFixed(2)}</span>
              </div>
            </div>
            <div className="mt-3 flex items-center justify-between rounded-xl bg-cyan-500/15 px-4 py-4 max-sm:flex-wrap max-sm:gap-1 max-sm:py-3">
              <span className="text-xl font-bold text-cyan-200 max-sm:text-base">NET AMOUNT</span>
              <span className="font-tech text-3xl font-bold text-cyan-300 max-sm:text-2xl">₹ {t.net.toFixed(2)}</span>
            </div>
            <div className="mt-3 flex justify-between text-lg text-zinc-100 max-sm:text-sm">
              <span>Total Qty: <b className="text-white">{t.totalQty}</b></span>
              <span>Total Items: <b className="text-white">{t.items}</b></span>
            </div>
          </div>
        </div>

        {/* action buttons */}
        <div className="mt-6 flex flex-wrap gap-4 max-sm:mt-4 max-sm:grid max-sm:grid-cols-2 max-sm:gap-2">
          <button onClick={confirmOrder} disabled={saving}
            className="inline-flex items-center gap-3 rounded-xl bg-emerald-600 px-8 py-4 text-lg font-bold text-white hover:bg-emerald-500 disabled:opacity-50 max-sm:col-span-2 max-sm:justify-center max-sm:gap-2 max-sm:px-2 max-sm:py-3.5 max-sm:text-sm">
            <Check className="h-6 w-6 max-sm:h-4 max-sm:w-4" /> {saving ? 'SAVING…' : 'CONFIRM ORDER'}
          </button>
          <button onClick={printBill}
            className="inline-flex items-center gap-3 rounded-xl border-2 border-zinc-600 bg-zinc-800 px-8 py-4 text-lg font-bold text-white hover:bg-zinc-700 max-sm:justify-center max-sm:gap-2 max-sm:px-2 max-sm:py-3.5 max-sm:text-sm">
            <Printer className="h-6 w-6 max-sm:h-4 max-sm:w-4" /> PRINT
          </button>
          <button onClick={printMasterFromSales}
            className="inline-flex items-center gap-3 rounded-xl border-2 border-zinc-600 bg-zinc-800 px-8 py-4 text-lg font-bold text-white hover:bg-zinc-700 max-sm:justify-center max-sm:gap-2 max-sm:px-2 max-sm:py-3.5 max-sm:text-sm">
            <FileText className="h-6 w-6 max-sm:h-4 max-sm:w-4" /> MASTER COPY
          </button>
          <button onClick={clearAll}
            className="inline-flex items-center gap-3 rounded-xl border-2 border-zinc-600 bg-zinc-800 px-8 py-4 text-lg font-bold text-white hover:bg-zinc-700 max-sm:justify-center max-sm:gap-2 max-sm:px-2 max-sm:py-3.5 max-sm:text-sm max-sm:col-span-2">
            <RotateCcw className="h-6 w-6 max-sm:h-4 max-sm:w-4" /> CLEAR
          </button>
        </div>
        <p className="mt-3 text-base text-zinc-300 max-sm:text-center max-sm:text-xs max-sm:text-zinc-500">DELETE ROW removes the selected row · + ADD ROW appends one · CLEAR erases all entered data</p>

        {/* whatsapp float */}
        <button
          onClick={whatsappSend}
          title="Send Bill PDF via WhatsApp"
          className="fixed bottom-6 right-6 z-50 flex h-16 w-16 items-center justify-center rounded-full bg-green-500 text-black shadow-xl transition-transform hover:scale-110 max-sm:bottom-4 max-sm:right-4 max-sm:h-14 max-sm:w-14"
        >
          <MessageCircle className="h-8 w-8" />
        </button>
      </main>
    </div>
  );
}

function tshirtQtyView(rows: ProductRow[]): number {
  return rows
    .filter((r) => isTshirt(r.product))
    .reduce((s, r) => s + r.sizeRows.reduce((q, sr) => q + (Number(sr.qty) || 0), 0), 0);
}

function ProductRowEl({
  row,
  idx,
  active,
  onSelect,
  onProductChange,
  patchRow,
  onSizeKey,
}: {
  row: ProductRow;
  idx: number;
  active: boolean;
  onSelect: () => void;
  onProductChange: (rowId: number, v: string) => void;
  patchRow: (rowId: number, patch: Partial<ProductRow>) => void;
  onSizeKey: (e: React.KeyboardEvent, rowId: number, sizeId: number, key: 'size' | 'qty' | 'dis' | 'mrp') => void;
}) {
  const rowAmt = row.sizeRows.reduce((s, sr) => s + (sr.amount || 0), 0);
  const rowQty = row.sizeRows.reduce((s, sr) => s + (Number(sr.qty) || 0), 0);
  void onSizeKey;
  return (
    <tr
      onClick={onSelect}
      className={`cursor-pointer border-b border-zinc-700 transition-colors ${active ? 'bg-cyan-500/10 outline outline-2 outline-cyan-500/60' : 'hover:bg-zinc-800/60'} max-sm:mb-2 max-sm:grid max-sm:grid-cols-[2.25rem_minmax(0,1fr)] max-sm:rounded-xl max-sm:border max-sm:bg-zinc-900 max-sm:py-1`}
    >
      <td className="px-4 py-3 font-tech text-lg font-semibold text-zinc-100 max-sm:px-2 max-sm:text-center max-sm:text-sm">{idx + 1}</td>
      <td className="px-4 py-3 max-sm:min-w-0 max-sm:py-1 max-sm:pl-0 max-sm:pr-2" onClick={(e) => e.stopPropagation()}>
        <select value={row.product} onChange={(e) => onProductChange(row.id, e.target.value)} className={inputCls}>
          <option value="">Product…</option>
          {PRODUCTS.map((p) => (
            <option key={p.value} value={p.value}>{p.label}</option>
          ))}
        </select>
        {row.product && (
          <button
            onClick={(e) => { e.stopPropagation(); onSelect(); patchRow(row.id, { panelOpen: !row.panelOpen }); }}
            className="mt-2 text-base font-semibold text-cyan-400 hover:text-cyan-300 max-sm:w-full max-sm:rounded-lg max-sm:bg-zinc-800 max-sm:py-2 max-sm:text-sm"
          >
            {row.panelOpen ? '▾ hide sizes' : '▸ sizes'}
          </button>
        )}
      </td>
      <td className={`px-4 py-3 text-lg text-zinc-100 max-sm:col-span-2 max-sm:break-words max-sm:px-3 max-sm:py-1 max-sm:text-sm ${row.sizeRows.length === 0 ? 'max-sm:hidden' : ''}`}>
        {row.sizeRows.length === 0 ? (
          <span className="text-zinc-300">—</span>
        ) : (
          <span className="font-tech">
            {row.sizeRows.map((sr) => `${sr.size || '·'}×${Number(sr.qty) || 0}`).join(', ')}
          </span>
        )}
        {rowAmt > 0 && <span className="ml-3 font-semibold text-cyan-300">₹ {rowAmt.toFixed(2)}</span>}
        {rowQty > 0 && <span className="ml-3 text-zinc-200">qty {rowQty}</span>}
      </td>
      <td className="px-4 py-3 max-sm:col-span-2 max-sm:px-2 max-sm:py-1" onClick={(e) => e.stopPropagation()}>
        <input value={row.notes} onChange={(e) => patchRow(row.id, { notes: e.target.value })}
          className={inputCls} placeholder="Notes" />
      </td>
    </tr>
  );
}















// 'use client';
// import { openPrintWindow } from '@/lib/print-window';
// import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
// import { useSearchParams } from 'next/navigation';
// import Link from 'next/link';
// import { ArrowLeft, Check, Printer, FileText, RotateCcw, Plus, Trash2, MessageCircle } from 'lucide-react';
// import { Clock } from '@/components/clock';
// import { useDialog } from '@/components/dialog-provider';
// import {
//   PRODUCTS,
//   SALES_BILL_HEADER,
//   SHOP_NAME,
//   PAYMENT_MODES,
//   productDef,
//   productLabel,
//   shoeSizes,
// } from '@/lib/constants';
// import { todayISO, toDMY } from '@/lib/dates';
// import { saveOrder, markMcBilled, type OrderRowInput } from '@/app/actions';
// import {
//   SizePanel,
//   AddRowButton,
//   DeleteRowButton,
//   type ProductRow,
//   type SizeRow,
// } from '@/components/sales/size-panel';

// const inputCls =
//   'w-full rounded-lg border-2 border-zinc-600 bg-zinc-800 px-4 py-3 text-lg text-white outline-none focus:border-cyan-500';

// const labelCls = 'mb-2 block text-base font-semibold uppercase tracking-wide text-white';

// let idCounter = 1;
// function nextId() {
//   return idCounter++;
// }
// const isTshirt = (p: string) =>
//   `${p} ${productLabel(p)}`.toLowerCase().replace(/[^a-z]/g, '').includes('tshirt');
// function emptySizeRow(): SizeRow {
//   return { id: nextId(), size: '', pattern: '', fabric: '', color: '', qty: '', dis: '0', mrp: '', netRate: 0, amount: 0 };
// }

// function emptyProductRow(): ProductRow {
//   return { id: nextId(), product: '', notes: '', sizeRows: [], nextSizeIdx: 0, shoeKind: 'kids', panelOpen: false };
// }

// function seedRows(n: number): ProductRow[] {
//   return Array.from({ length: n }, () => emptyProductRow());
// }

// type PayRow = { id: number; mode: string; amount: string };

// export default function SalesPage() {
//   const dialog = useDialog();
//   const params = useSearchParams();
//   const fromMc = params.get('from_mc') || '';
//   const party = params.get('party') || '';

//   const [invoiceNo, setInvoiceNo] = useState('');
//   const [entryNo, setEntryNo] = useState(1);
//   const [customer, setCustomer] = useState('');
//   const [orderDate, setOrderDate] = useState('');
//   const [deliveryDate, setDeliveryDate] = useState('');
//   const [advanceDate, setAdvanceDate] = useState('');
//   const [remarks, setRemarks] = useState('');
//   const [rows, setRows] = useState<ProductRow[]>(() => seedRows(12));
//   const [activeRowId, setActiveRowId] = useState<number | null>(null);
//   const [logoRate, setLogoRate] = useState('');
//   const [backRate, setBackRate] = useState('');
//   const [discPct, setDiscPct] = useState('');
//   const [discFlat, setDiscFlat] = useState('');
//   const [gstPct, setGstPct] = useState('');
//   const [payRows, setPayRows] = useState<PayRow[]>([{ id: nextId(), mode: 'Cash', amount: '' }]);
//   const [balance, setBalance] = useState(0);
//   const [success, setSuccess] = useState('');
//   const [saving, setSaving] = useState(false);

//   const totalsRef = useRef({ gross: 0, items: 0, totalQty: 0, tshirtQty: 0, totalPrint: 0, net: 0 });

//   useEffect(() => {
//     setInvoiceNo(`INV-${Math.floor(18000 + Math.random() * 1000)}`);
//     setEntryNo(Math.floor(Math.random() * 900) + 100);
//     setOrderDate(todayISO());
//   }, []);

//   // ---------- totals ----------
//   const recalcRow = (sr: SizeRow): SizeRow => {
//     const mrp = Number(sr.mrp) || 0;
//     const dis = Math.min(100, Math.max(0, Number(sr.dis) || 0));
//     const qty = Number(sr.qty) || 0;
//     const netRate = mrp - (mrp * dis) / 100;
//     return { ...sr, netRate, amount: netRate * qty };
//   };

//   const updateTotals = useCallback(
//     (currentRows: ProductRow[]) => {
//       let gross = 0, items = 0, totalQty = 0, tshirtQty = 0;
//       currentRows.forEach((r) => {
//         const rowAmt = r.sizeRows.reduce((s, sr) => s + (sr.amount || 0), 0);
//         const rowQty = r.sizeRows.reduce((s, sr) => s + (Number(sr.qty) || 0), 0);
//         if (rowAmt > 0) {
//           gross += rowAmt;
//           items += 1;
//           totalQty += rowQty;
//           if (isTshirt(r.product)) tshirtQty += rowQty;
//         }
//       });
//       const totalPrint = ((Number(logoRate) || 0) + (Number(backRate) || 0)) * tshirtQty;
//       const dp = Math.min(100, Math.max(0, Number(discPct) || 0));
//       const df = Math.max(0, Number(discFlat) || 0);
//       const gp = Math.max(0, Number(gstPct) || 0);
//       const disc = (gross * dp) / 100;
//       const charges = Math.max(0, ((gross + totalPrint - disc - df) * gp) / 100);
//       const net = Math.max(0, gross + totalPrint - disc - df + charges);
//       totalsRef.current = { gross, items, totalQty, tshirtQty, totalPrint, net };
//       setTotalsView({ gross, items, totalQty, totalPrint, net });
//       setBalance(Math.max(0, net - payRows.reduce((s, p) => s + (p.mode && Number(p.amount) > 0 ? Number(p.amount) : 0), 0)));
//     },
//     [logoRate, backRate, discPct, discFlat, gstPct, payRows]
//   );

//   const [totalsView, setTotalsView] = useState({ gross: 0, items: 0, totalQty: 0, totalPrint: 0, net: 0 });
//   useEffect(() => { updateTotals(rows); }, [rows, updateTotals]);

//   // ---------- row ops ----------
//   const patchRow = (rowId: number, patch: Partial<ProductRow>) => {
//     setRows((cur) => cur.map((r) => (r.id === rowId ? { ...r, ...patch } : r)));
//   };

//   const patchSize = (rowId: number, sizeId: number, patch: Partial<SizeRow>) => {
//     setRows((cur) =>
//       cur.map((r) =>
//         r.id === rowId
//           ? { ...r, sizeRows: r.sizeRows.map((sr) => (sr.id === sizeId ? recalcRow({ ...sr, ...patch }) : sr)) }
//           : r
//       )
//     );
//   };

//   const addRow = () => setRows((cur) => [...cur, emptyProductRow()]);

//   const deleteRow = () => {
//     if (activeRowId == null) return;
//     setRows((cur) => {
//       if (cur.length <= 1) return cur;
//       const idx = cur.findIndex((r) => r.id === activeRowId);
//       if (idx === -1) return cur;
//       const next = cur.filter((r) => r.id !== activeRowId);
//       return next;
//     });
//     setActiveRowId(null);
//   };

//   const priceJumpMRP = (sizeRows: SizeRow[]): string => {
//     const mrps = sizeRows.map((sr) => Number(sr.mrp)).filter((v) => !Number.isNaN(v) && v > 0);
//     if (mrps.length >= 2) {
//       const gap = mrps[mrps.length - 1] - mrps[mrps.length - 2];
//       return String(Math.round(mrps[mrps.length - 1] + gap));
//     }
//     return '';
//   };

//   const makeNewSizeRow = (row: ProductRow): SizeRow => {
//     const def = productDef(row.product);
//     const sr = emptySizeRow();
//     if (def?.kidsAdults) {
//       const list = shoeSizes(row.shoeKind);
//       if (row.nextSizeIdx < list.length) sr.size = list[row.nextSizeIdx];
//     } else if (def && def.sizes.length) {
//       const list = def.sizes.map(String);
//       if (row.nextSizeIdx < list.length) sr.size = list[row.nextSizeIdx];
//     }
//     sr.mrp = priceJumpMRP(row.sizeRows);
//     return sr;
//   };

//   const addSize = (rowId: number, focusSize: boolean) => {
//     setRows((cur) =>
//       cur.map((r) => {
//         if (r.id !== rowId) return r;
//         const def = productDef(r.product);
//         const count = def?.kidsAdults ? shoeSizes(r.shoeKind).length : def?.sizes.length ?? 0;
//         const exhausted = count > 0 && r.nextSizeIdx >= count;
//         const sr = makeNewSizeRow(r);
//         return {
//           ...r,
//           sizeRows: [...r.sizeRows, sr],
//           nextSizeIdx: count > 0 && !exhausted ? r.nextSizeIdx + 1 : r.nextSizeIdx,
//         };
//       })
//     );
//     if (focusSize) {
//       setTimeout(() => {
//         const el = document.querySelector<HTMLElement>(`#srp-${rowId} tr:last-child [data-key="size"]`);
//         el?.focus();
//       }, 30);
//     }
//   };

//   const removeSize = (rowId: number, sizeId: number) => {
//     setRows((cur) => cur.map((r) => (r.id === rowId ? { ...r, sizeRows: r.sizeRows.filter((sr) => sr.id !== sizeId) } : r)));
//   };

//   const onShoeKind = (rowId: number, kind: 'kids' | 'adults') => {
//     setRows((cur) =>
//       cur.map((r) => {
//         if (r.id !== rowId) return r;
//         const list = shoeSizes(kind);
//         const sr1 = emptySizeRow(); sr1.size = list[0] || '';
//         const sr2 = emptySizeRow(); sr2.size = list[1] || '';
//         return { ...r, shoeKind: kind, sizeRows: [sr1, sr2], nextSizeIdx: 2 };
//       })
//     );
//   };

//   // keyboard flow
//   const onSizeKey = (e: React.KeyboardEvent, rowId: number, sizeId: number, key: 'size' | 'qty' | 'dis' | 'mrp') => {
//     if (e.key !== 'Tab' && e.key !== 'Enter') return;
//     e.preventDefault();
//     const order: typeof key[] = ['size', 'qty', 'dis', 'mrp'];
//     const idx = order.indexOf(key);
//     if (idx < order.length - 1) {
//       const nextKey = order[idx + 1];
//       const cur = document.querySelector<HTMLElement>(`[data-key="${nextKey}"][data-size-id="${sizeId}"]`);
//       cur?.focus();
//     } else {
//       // auto-add next size row and focus it
//       const row = rows.find((r) => r.id === rowId);
//       if (!row) return;
//       addSize(rowId, true);
//     }
//   };

//   // product selection
//   const onProductChange = (rowId: number, value: string) => {
//     setActiveRowId(rowId);
//     setRows((cur) =>
//       cur.map((r) => {
//         if (r.id !== rowId) return r;
//         const def = productDef(value);
//         const sizeRows: SizeRow[] = [];
//         if (def?.kidsAdults) {
//           const list = shoeSizes(r.shoeKind === 'kids' ? 'kids' : 'adults');
//           const s1 = emptySizeRow(); s1.size = list[0] || '';
//           const s2 = emptySizeRow(); s2.size = list[1] || '';
//           sizeRows.push(s1, s2);
//           return { ...r, product: value, sizeRows, nextSizeIdx: 2, panelOpen: true };
//         }
//         if (def && def.sizes.length) {
//           const list = def.sizes.map(String);
//           const s1 = emptySizeRow(); s1.size = list[0] || '';
//           const s2 = emptySizeRow(); s2.size = list[1] || '';
//           sizeRows.push(s1, s2);
//           return { ...r, product: value, sizeRows, nextSizeIdx: 2, panelOpen: true };
//         }
//         const s1 = emptySizeRow();
//         sizeRows.push(s1);
//         return { ...r, product: value, sizeRows, nextSizeIdx: 1, panelOpen: true };
//       })
//     );
//   };

//   // ---------- payment ----------
//   const addPayRow = () => setPayRows((cur) => [...cur, { id: nextId(), mode: '', amount: '' }]);
//   const patchPay = (id: number, patch: Partial<PayRow>) =>
//     setPayRows((cur) => cur.map((p) => (p.id === id ? { ...p, ...patch } : p)));
//   const removePay = (id: number) => setPayRows((cur) => cur.filter((p) => p.id !== id));
//   useEffect(() => {
//     const paid = payRows.reduce((s, p) => s + (p.mode && Number(p.amount) > 0 ? Number(p.amount) : 0), 0);
//     setBalance(Math.max(0, totalsRef.current.net - paid));
//   }, [payRows, totalsView.net]);

//   // ---------- confirm ----------
//   const collectAllItems = () => {
//     return rows
//       .filter((r) => r.product && r.sizeRows.some((sr) => Number(sr.qty) > 0))
//       .map((r) => {
//         const sizes = r.sizeRows
//           .filter((sr) => Number(sr.qty) > 0)
//           .map((sr) => ({
//             size: sr.size || sr.size === '' ? sr.size : '',
//             qty: Number(sr.qty) || 0,
//             mrp: Number(sr.mrp) || 0,
//             dis: Number(sr.dis) || 0,
//             netRate: Number(sr.netRate.toFixed(2)),
//             pattern: sr.pattern,
//             fabric: sr.fabric,
//             color: sr.color,
//           }));
//         const quantity = sizes.reduce((s, x) => s + x.qty, 0);
//         const total = sizes.reduce((s, x) => s + x.qty * x.netRate, 0);
//         return {
//           product: r.product,
//           notes: r.notes,
//           size_rate: sizes,
//           quantity,
//           price: sizes[0]?.mrp ?? 0,
//           size: sizes[0]?.size ?? '',
//           total,
//         };
//       });
//   };

//   const collectedPayment = () =>
//     payRows
//       .filter((p) => p.mode && Number(p.amount) > 0)
//       .map((p) => `${p.mode}:${Number(p.amount)}`)
//       .join(', ');

//   const confirmOrder = async () => {
//     if (!customer.trim()) {
//       await dialog.alert('Customer Name Required', 'Please enter the customer name.', 'warn');
//       document.getElementById('customer-name')?.focus();
//       return;
//     }
//     const items = collectAllItems();
//     if (!items.length) {
//       await dialog.alert('No Items Added', 'Add at least one item with quantity before confirming.', 'warn');
//       return;
//     }
//     setSaving(true);
//     const t = totalsRef.current;
//     const res = await saveOrder({
//       customer_name: customer,
//       invoice_no: invoiceNo,
//       order_date: orderDate,
//       delivery_date: deliveryDate || null,
//       advance_date: advanceDate || null,
//       bill_type: 'Regular Bill',
//       bill_status: 'Pending',
//       remarks,
//       discount_pct: Math.min(100, Math.max(0, Number(discPct) || 0)),
//       discount_flat: Math.max(0, Number(discFlat) || 0),
//       extra_charges: Math.max(0, Number(gstPct) || 0) > 0
//         ? Math.max(0, ((t.gross + t.totalPrint - (t.gross * (Number(gstPct) || 0)) / 100 - (Number(discFlat) || 0)) * (Number(gstPct) || 0)) / 100)
//         : 0,
//       print_charges: t.totalPrint,
//       gross_amount: t.gross,
//       net_amount: t.net,
//       payment_modes: collectedPayment(),
//       rows: items.map<OrderRowInput>((it) => ({
//         product: it.product,
//         size: it.size,
//         pattern: it.size_rate[0]?.pattern || '',
//         fabric: it.size_rate[0]?.fabric || '',
//         color: it.size_rate[0]?.color || '',
//         quantity: it.quantity,
//         price: it.price,
//         total: it.total,
//       })),
//       size_rate_json: items.map((it) => ({ product: it.product, sizes: it.size_rate })),
//       all_items_json: items,
//     });
//     setSaving(false);
//     if (!res.ok) {
//       await dialog.alert('Save Failed', res.error || 'Could not save the order.', 'warn');
//       return;
//     }
//     setSuccess(`Order saved! ${items.length} item(s) saved for Invoice ${invoiceNo}.`);
//     if (fromMc) {
//       localStorage.setItem(`mc_bill_made_${fromMc}`, '1');
//       await markMcBilled(fromMc);
//     }
//     setTimeout(() => setSuccess(''), 6000);
//   };

//   // ---------- print bill ----------
//   const printBill = () => {
//     const items = collectAllItems();
//     if (!customer.trim() || !items.length) {
//       dialog.alert('Cannot Print', 'Customer name and at least one item are required.', 'warn');
//       return;
//     }
//     const t = totalsRef.current;
//     const dp = Math.min(100, Math.max(0, Number(discPct) || 0));
//     const df = Math.max(0, Number(discFlat) || 0);
//     const gp = Math.max(0, Number(gstPct) || 0);
//     const disc = (t.gross * dp) / 100;
//     const charges = Math.max(0, ((t.gross + t.totalPrint - disc - df) * gp) / 100);
//     const pays = payRows.filter((p) => p.mode && Number(p.amount) > 0);
//     const win = openPrintWindow();
//     if (!win) return;
//     const money = (n: number) => `₹ ${n.toFixed(2)}`;
//     let serial = 0;
//     const itemRowsHtml = rows
//       .filter((r) => r.product && r.sizeRows.some((sr) => Number(sr.qty) > 0))
//       .map((r) => {
//         return r.sizeRows
//           .filter((sr) => Number(sr.qty) > 0)
//           .map((sr, si) => {
//             if (si === 0) serial += 1;
//             const pattern = sr.pattern || '';
//             const fabric = sr.fabric || '';
//             const color = sr.color || '';
//             return `<tr>
//               <td>${si === 0 ? serial : ''}</td>
//               <td class="bold">${si === 0 ? productLabel(r.product) : ''}</td>
//               <td>${pattern}</td><td>${fabric}</td><td>${color}</td>
//               <td class="text-center">${sr.size}</td>
//               <td class="text-right">${Number(sr.qty)}</td>
//               <td class="text-right">${money(Number(sr.mrp) || 0)}</td>
//               <td class="text-right">${Number(sr.dis) > 0 ? Number(sr.dis) + '%' : ''}</td>
//               <td class="text-right">${money(sr.netRate)}</td>
//               <td class="text-right bold">${money(sr.amount)}</td>
//               <td>${si === 0 ? r.notes : ''}</td>
//             </tr>`;
//           })
//           .join('');
//       })
//       .join('');
//     win.document.write(`<!DOCTYPE html><html><head><title>${invoiceNo}</title>
//       <style>@page{margin:0}
//         body{font-family:Arial,Helvetica,sans-serif;color:#000;margin:24px;font-size:12px}
//         .hdr{text-align:center}
//         .hdr h1{margin:0;font-size:22px}
//         .hdr p{margin:2px 0}
//         hr{border:none;border-top:2px solid #000;margin:8px 0}
//         .info{display:flex;border:1px solid #000;margin:10px 0}
//         .info div{flex:1;padding:6px 8px;border-right:1px solid #000}
//         .info div:last-child{border-right:none}
//         .lbl{font-size:9px;color:#444;text-transform:uppercase}
//         .val{font-weight:bold;font-size:13px}
//         table{width:100%;border-collapse:collapse}
//         th{background:#000;color:#fff;font-size:10px;padding:4px 5px;text-align:left}
//         td{border:1px solid #000;padding:3px 5px;font-size:11px}
//         .text-right{text-align:right}.text-center{text-align:center}.bold{font-weight:bold}
//         .print-line{display:flex;justify-content:space-between;padding:3px 6px;border:1px solid #000;border-top:none;font-size:11px}
//         .tot{display:flex;justify-content:space-between;margin-top:10px}
//         .tot-l{width:58%}
//         .tot-r{width:40%;border:1px solid #000;padding:6px}
//         .tr{display:flex;justify-content:space-between;padding:2px 4px;font-size:11px}
//         .net{background:#000;color:#fff;font-weight:bold;padding:4px 6px;margin-top:3px;display:flex;justify-content:space-between;font-size:13px}
//         .pay-chip{display:inline-block;border:1px solid #000;padding:2px 8px;margin:2px;font-size:11px}
//         .foot{margin-top:24px;text-align:center;font-size:11px}
//         .sign{display:flex;justify-content:space-between;margin-top:18px;font-size:11px}
//         @media print{body{margin:10mm}}
//       </style></head><body>
//       <div class="hdr"><h1>${SHOP_NAME}</h1><p>${SALES_BILL_HEADER}</p></div><hr/>
//       <div class="info">
//         <div><div class="lbl">Customer Name</div><div class="val">${customer.toUpperCase()}</div></div>
//         <div><div class="lbl">Order Date</div><div class="val">${toDMY(orderDate)}</div></div>
//         <div><div class="lbl">Delivery Date</div><div class="val">${deliveryDate ? toDMY(deliveryDate) : '—'}</div></div>
//         ${advanceDate ? `<div><div class="lbl">Advance Date</div><div class="val">${toDMY(advanceDate)}</div></div>` : ''}
//       </div>
//       <table><thead><tr><th>#</th><th>Product</th><th>Pattern</th><th>Fabric</th><th>Color</th><th>Size</th><th class="text-right">Qty</th><th class="text-right">MRP</th><th class="text-right">Dis%</th><th class="text-right">Net Rate</th><th class="text-right">Amount</th><th>Notes</th></tr></thead>
//       <tbody>${itemRowsHtml}</tbody></table>
//       ${t.totalPrint > 0 ? `<div class="print-line"><span>↳ Print Charges — Logo ₹${Number(logoRate) || 0} + Back ₹${Number(backRate) || 0} × ${t.tshirtQty} pcs</span><span class="bold">${money(t.totalPrint)}</span></div>` : ''}
//       <table><tfoot><tr><td colspan="6" class="bold">TOTAL QTY &amp; GROSS</td><td class="text-right bold">${t.totalQty}</td><td colspan="3"></td><td class="text-right bold">${money(t.gross)}</td><td></td></tr></tfoot></table>
//       <div class="tot"><div class="tot-l">
//         <div class="tr"><span>Gross Amount</span><span class="bold">${money(t.gross)}</span></div>
//         ${t.totalPrint > 0 ? `<div class="tr" style="color:#b45309"><span>Print Charges</span><span>+ ${money(t.totalPrint)}</span></div>` : ''}
//         ${dp > 0 ? `<div class="tr"><span>Discount (${dp}%)</span><span>- ${money(disc)}</span></div>` : ''}
//         ${df > 0 ? `<div class="tr"><span>Discount Flat</span><span>- ${money(df)}</span></div>` : ''}
//         ${charges !== 0 ? `<div class="tr"><span>Charges / GST (${gp}%)</span><span>${money(charges)}</span></div>` : ''}
//         <div class="net"><span>NET AMOUNT</span><span>${money(t.net)}</span></div>
//       </div>
//       <div class="tot-r"><strong>PAYMENT DETAILS</strong><br/>
//         ${pays.length ? pays.map((p) => `<span class="pay-chip">${p.mode}: ₹${Number(p.amount).toFixed(2)}</span>`).join('') : '—'}
//       </div></div>
//       ${remarks ? `<div class="print-line"><span>Remarks: ${remarks}</span></div>` : ''}
//       <div class="foot">Thank you for your order! Goods once sold will not be taken back.</div>
//       <div class="sign"><span></span><span>Authorised Signatory</span></div>
//       <script>window.onload=function(){window.focus();window.print();}</script>
//       </body></html>`);
//     win.document.close();
//   };

//   // ---------- master copy print (production sheet) ----------
//     const printMasterFromSales = () => {
//     const items = collectAllItems();
//     if (!customer.trim() || !items.length) {
//       dialog.alert('Cannot Print', 'Customer name and at least one item are required.', 'warn');
//       return;
//     }
//     const win = openPrintWindow();
//     if (!win) return;
//     let serial = 0;
//     const itemRowsHtml = rows
//       .filter((r) => r.product && r.sizeRows.some((sr) => Number(sr.qty) > 0))
//       .map((r) => {
//         return r.sizeRows
//           .filter((sr) => Number(sr.qty) > 0)
//           .map((sr, si) => {
//             if (si === 0) serial += 1;
//             const printNote =
//               isTshirt(r.product) && si === 0 && ((Number(logoRate) || 0) > 0 || (Number(backRate) || 0) > 0)
//                 ? `<br/><span style="font-size:9px">(${[(Number(logoRate) || 0) > 0 ? 'Logo' : '', (Number(backRate) || 0) > 0 ? 'Back' : ''].filter(Boolean).join(' + ')} print)</span>`
//                 : '';
//             return `<tr>
//               <td>${si === 0 ? serial : ''}</td>
//               <td class="bold">${si === 0 ? productLabel(r.product) : ''}${printNote}</td>
//               <td>${sr.pattern || ''}</td><td>${sr.fabric || ''}</td><td>${sr.color || ''}</td>
//               <td class="text-center">${sr.size}</td>
//               <td class="text-right bold">${Number(sr.qty)}</td>
//               <td>${si === 0 ? r.notes : ''}</td>
//             </tr>`;
//           })
//           .join('');
//       })
//       .join('');
//     const totalQty = items.reduce((s, it) => s + it.quantity, 0);
//     win.document.write(`<!DOCTYPE html><html><head><title>MASTER COPY ${invoiceNo}</title>
//       <style>@page{margin:0}
//         body{font-family:Arial,Helvetica,sans-serif;color:#000;margin:24px;font-size:12px}
//         .hdr{text-align:center}
//         .hdr h1{margin:0;font-size:22px}
//         .hdr p{margin:2px 0}
//         hr{border:none;border-top:2px solid #000;margin:8px 0}
//         .title{border:3px double #000;text-align:center;font-size:16px;font-weight:bold;padding:6px;margin:10px 0}
//         .info{display:flex;border:1px solid #000;margin:10px 0}
//         .info div{flex:1;padding:6px 8px;border-right:1px solid #000}
//         .info div:last-child{border-right:none}
//         .lbl{font-size:9px;color:#444;text-transform:uppercase}
//         .val{font-weight:bold;font-size:13px}
//         table{width:100%;border-collapse:collapse}
//         th{background:#000;color:#fff;font-size:10px;padding:4px 5px;text-align:left}
//         td{border:1px solid #000;padding:3px 5px;font-size:11px}
//         .text-right{text-align:right}.text-center{text-align:center}.bold{font-weight:bold}
//         .print-line{display:flex;justify-content:space-between;padding:3px 6px;border:1px solid #000;border-top:none;font-size:11px}
//         .sign{display:flex;justify-content:space-between;margin-top:30px;font-size:11px}
//         @media print{body{margin:10mm}}
//       </style></head><body>
//       <div class="hdr"><h1>${SHOP_NAME}</h1><p>${SALES_BILL_HEADER}</p></div><hr/>
//       <div class="title">MASTER COPY</div>
//       <div class="info">
//         <div><div class="lbl">Customer Name</div><div class="val">${customer.toUpperCase()}</div></div>
//         <div><div class="lbl">Order Date</div><div class="val">${toDMY(orderDate)}</div></div>
//         <div><div class="lbl">Delivery Date</div><div class="val">${deliveryDate ? toDMY(deliveryDate) : '—'}</div></div>
//         ${advanceDate ? `<div><div class="lbl">Advance Date</div><div class="val">${toDMY(advanceDate)}</div></div>` : ''}
//       </div>
//       <table><thead><tr><th>#</th><th>Product</th><th>Pattern</th><th>Fabric</th><th>Color</th><th>Size</th><th class="text-right">Qty</th><th>Notes</th></tr></thead>
//       <tbody>${itemRowsHtml}</tbody>
//       <tfoot><tr><td colspan="6" class="bold">TOTAL QTY</td><td class="text-right bold">${totalQty}</td><td></td></tr></tfoot></table>
//       ${remarks ? `<div class="print-line"><span>Remarks: ${remarks}</span></div>` : ''}
//       <div class="sign"><span></span><span>Authorised Signatory</span></div>
//       <script>window.onload=function(){window.focus();window.print();}</script>
//       </body></html>`);
//     win.document.close();
//   };

//   // ---------- clear ----------
//   const clearAll = async () => {
//     const ok = await dialog.confirm(
//       'Clear All Data',
//       'This will erase all entered data. Are you sure?',
//       'Clear'
//     );
//     if (!ok) return;
//     setInvoiceNo(`INV-${Number(invoiceNo.replace('INV-', '')) + 1}`);
//     setCustomer('');
//     setRemarks('');
//     setAdvanceDate('');
//     setDeliveryDate('');
//     setDiscPct('');
//     setDiscFlat('');
//     setGstPct('');
//     setLogoRate('');
//     setBackRate('');
//     setPayRows([{ id: nextId(), mode: 'Cash', amount: '' }]);
//     setRows(seedRows(12));
//     setActiveRowId(null);
//     setSuccess('');
//   };

//   // ---------- whatsapp ----------
//   const whatsappSend = async () => {
//     const items = collectAllItems();
//     if (!customer.trim() || !items.length) {
//       await dialog.alert('Cannot Send', 'Customer name and at least one item are required.', 'warn');
//       return;
//     }
//     const t = totalsRef.current;
//     const dp = Math.min(100, Math.max(0, Number(discPct) || 0));
//     const df = Math.max(0, Number(discFlat) || 0);
//     const gp = Math.max(0, Number(gstPct) || 0);
//     const disc = (t.gross * dp) / 100;
//     const charges = Math.max(0, ((t.gross + t.totalPrint - disc - df) * gp) / 100);
//     try {
//       const res = await fetch('/api/generate-pdf', {
//         method: 'POST',
//         headers: { 'Content-Type': 'application/json' },
//         body: JSON.stringify({
//           invoice_no: invoiceNo,
//           customer_name: customer,
//           order_date: orderDate,
//           delivery_date: deliveryDate,
//           advance_date: advanceDate,
//           items: items.map((it) => ({
//             product: productLabel(it.product),
//             pattern: it.size_rate[0]?.pattern || '',
//             fabric: it.size_rate[0]?.fabric || '',
//             color: it.size_rate[0]?.color || '',
//             notes: it.notes,
//             sizes: it.size_rate,
//           })),
//           gross: t.gross,
//           printCharges: t.totalPrint,
//           logoPerPc: Number(logoRate) || 0,
//           backPerPc: Number(backRate) || 0,
//           tshirtQty: t.tshirtQty,
//           discPct: dp,
//           discFlat: df,
//           gstPct: gp,
//           net: t.net,
//           payments: payRows.filter((p) => p.mode && Number(p.amount) > 0).map((p) => ({ mode: p.mode, amount: Number(p.amount) })),
//           remarks,
//         }),
//       });
//       if (!res.ok) {
//         const info = await res.json().catch(() => null);
//         throw new Error(info?.error || `Server error ${res.status}`);
//       }
//       const blob = await res.blob();
//       const name = `Bill_${invoiceNo}_${customer}`.replace(/[\\/:*?"<>|]+/g, '-') + '.pdf';
//       const file = new File([blob], name, { type: 'application/pdf' });
//       const canShare = !!navigator.canShare && navigator.canShare({ files: [file] });
//       const go = await dialog.confirm(
//         'PDF Ready',
//         canShare ? 'Click Share, choose WhatsApp, then pick the contact.' : 'The PDF will download. Attach it in WhatsApp.',
//         canShare ? 'Share' : 'Download'
//       );
//       if (!go) return;
//       if (canShare) {
//         await navigator.share({ files: [file] });
//       } else {
//         const url = URL.createObjectURL(blob);
//         const a = document.createElement('a');
//         a.href = url;
//         a.download = name;
//         a.click();
//         setTimeout(() => URL.revokeObjectURL(url), 1000);
//         window.open('https://wa.me/?text=' + encodeURIComponent(`Bill ${invoiceNo}`), '_blank');
//       }
//     } catch (e) {
//       if (e instanceof Error && e.name === 'AbortError') return; // share window closed
//       await dialog.alert('PDF Failed', e instanceof Error ? e.message : 'Could not generate the PDF.', 'warn');
//     }
//   };

//   const askPhone = (): Promise<string | null> =>
//     new Promise((resolve) => {
//       let value = '91';
//       let open = true;
//       const close = (val: string | null) => {
//         open = false;
//         document.getElementById('wa-modal')?.remove();
//         resolve(val);
//       };
//       const wrap = document.createElement('div');
//       wrap.id = 'wa-modal';
//       wrap.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.7);z-index:10000;display:flex;align-items:center;justify-content:center';
//       wrap.innerHTML = `
//         <div style="background:#18181b;border:2px solid #52525b;border-radius:14px;padding:32px;width:480px;font-family:var(--font-inter),sans-serif">
//           <h3 style="color:#ffffff;margin:0 0 10px;font-size:26px">WhatsApp Number</h3>
//           <p style="color:#f4f4f5;margin:0 0 16px;font-size:18px">Enter the customer's WhatsApp number with country code.</p>
//           <input id="wa-phone" value="91" inputmode="numeric" style="width:100%;box-sizing:border-box;background:#27272a;border:2px solid #71717a;color:#ffffff;border-radius:8px;padding:14px;font-size:24px;outline:none" />
//           <p style="color:#e4e4e7;margin:10px 0 20px;font-size:17px">India format: 91XXXXXXXXXX</p>
//           <div style="display:flex;justify-content:flex-end;gap:12px">
//             <button id="wa-cancel" style="background:#3f3f46;color:#ffffff;border:none;border-radius:8px;padding:12px 24px;font-size:20px">Cancel</button>
//             <button id="wa-ok" style="background:#25D366;color:#000;border:none;border-radius:8px;padding:12px 24px;font-size:20px;font-weight:700">Send</button>
//           </div>
//         </div>`;
//       document.body.appendChild(wrap);
//       const input = wrap.querySelector('#wa-phone') as HTMLInputElement;
//       input.focus();
//       input.select();
//       input.addEventListener('input', () => {
//         input.value = input.value.replace(/\D/g, '');
//         value = input.value;
//       });
//       input.addEventListener('keydown', (e) => {
//         if (e.key === 'Enter') close(value);
//         if (e.key === 'Escape') close(null);
//       });
//       wrap.querySelector('#wa-cancel')?.addEventListener('click', () => close(null));
//       wrap.querySelector('#wa-ok')?.addEventListener('click', () => close(value));
//       wrap.addEventListener('mousedown', (e) => {
//         if (e.target === wrap && open) close(null);
//       });
//     });

//   const t = totalsView;
//   const balanceDisplay = balance;

//   return (
//     <div className="min-h-screen bg-zinc-950 font-barlow text-white">
//       {/* top bar */}
//       <div className="sticky top-0 z-40 flex items-center justify-between border-b-2 border-zinc-700 bg-zinc-900 px-6 py-3 text-lg">
//         <div className="flex items-center gap-4">
//  <Link href="/home" className="inline-flex items-center gap-2 rounded-lg border-2 border-zinc-600 bg-zinc-800 px-4 py-2 font-semibold text-cyan-300 hover:bg-zinc-700">
//             <ArrowLeft className="h-5 w-5" /> Back
//           </Link>

//           <span className="font-tech rounded-lg bg-cyan-500/20 px-4 py-2 font-semibold text-cyan-200">Entry No. {entryNo}</span>
//           <span className="font-tech rounded-lg bg-zinc-800 px-4 py-2 text-white">Invoice: <b className="text-cyan-300">{invoiceNo}</b></span>
//         </div>
//         <div className="flex items-center gap-3">
//           <span className="rounded-full bg-zinc-800 px-4 py-2 text-white">User: ADMIN</span>
//           <span className="font-tech rounded-full bg-zinc-800 px-4 py-2 text-white"><Clock /></span>
//         </div>
//       </div>

//       <main className="w-full px-6 py-6">
//         {/* header panel */}
//         <div className="rounded-2xl border-2 border-zinc-700 bg-zinc-900 p-6">
//           <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-zinc-700 pb-4">
//             <div>
//               <h1 className="font-tech text-3xl font-bold text-cyan-400">{SHOP_NAME}</h1>
//               <p className="font-tech mt-1 text-base text-zinc-200">{SALES_BILL_HEADER}</p>
//             </div>
//             <div className="flex gap-1">
//               <span className="font-tech rounded-lg border-2 border-zinc-600 bg-zinc-800 px-5 py-2 text-lg font-semibold text-cyan-300">
//                 Detail Stock
//               </span>
//             </div>
//           </div>
//           <div className="mt-5 grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-6">
//             <label className="col-span-2">
//               <span className={labelCls}>Customer Name *</span>
//               <input id="customer-name" value={customer} onChange={(e) => setCustomer(e.target.value)}
//                 className={`${inputCls} font-semibold`} placeholder="Customer name" />
//             </label>
//             <label>
//               <span className={labelCls}>Order Date</span>
//               <input type="date" value={orderDate} onChange={(e) => setOrderDate(e.target.value)} className={inputCls} />
//             </label>
//             <label>
//               <span className={labelCls}>Delivery Date</span>
//               <input type="date" value={deliveryDate} onChange={(e) => setDeliveryDate(e.target.value)} className={inputCls} />
//             </label>
//             <label>
//               <span className={labelCls}>Advance Date</span>
//               <input type="date" value={advanceDate} onChange={(e) => setAdvanceDate(e.target.value)} className={inputCls} />
//             </label>
//             <label>
//               <span className={labelCls}>Remarks / Notes</span>
//               <input value={remarks} onChange={(e) => setRemarks(e.target.value)} className={inputCls} placeholder="Remarks" />
//             </label>
//           </div>
//           <input type="hidden" value="Regular Bill" />
//           <input type="hidden" value="Pending" />
//         </div>

//         {success && (
//           <div className="mt-4 flex items-center gap-3 rounded-xl border-2 border-emerald-600 bg-emerald-900/40 px-5 py-4 text-lg font-semibold text-emerald-200">
//             <Check className="h-6 w-6" /> {success}
//           </div>
//         )}

//         {/* product grid */}
//         <div className="mt-5 overflow-x-auto rounded-2xl border-2 border-zinc-700 bg-zinc-900">
//           <table className="w-full min-w-[900px] text-lg">
//             <thead>
//               <tr className="border-b-2 border-zinc-700 bg-zinc-800 text-left text-base font-semibold uppercase tracking-wide text-white">
//                 <th className="px-4 py-4 w-16">#</th>
//                 <th className="px-4 py-4 w-72">Product</th>
//                 <th className="px-4 py-4">Size — Pattern — Fabric — Color — MRP — Dis% — Net Rate — Qty — Amount</th>
//                 <th className="px-4 py-4 w-72">Notes</th>
//               </tr>
//             </thead>
//             <tbody>
//               {rows.map((r, idx) => (
//                 <Fragment key={r.id}>
//                   <ProductRowEl
//                     row={r}
//                     idx={idx}
//                     active={activeRowId === r.id}
//                     onSelect={() => setActiveRowId(r.id)}
//                     onProductChange={onProductChange}
//                     patchRow={patchRow}
//                     onSizeKey={onSizeKey}
//                   />
//                   {r.product && r.panelOpen && (
//                     <SizePanel
//                       row={r}
//                       onUpdate={patchRow}
//                       onSizeChange={patchSize}
//                       onAddSize={addSize}
//                       onRemoveSize={removeSize}
//                       onShoeKind={onShoeKind}
//                       activeRowId={activeRowId}
//                       onSelectRow={setActiveRowId}
//                     />
//                   )}
//                 </Fragment>
//               ))}
//             </tbody>
//           </table>
//         </div>

//         <div className="mt-4 flex flex-wrap items-center gap-3">
//           <AddRowButton onClick={addRow} />
//           <DeleteRowButton onClick={deleteRow} />
//           {activeRowId != null && (
//             <span className="text-base text-zinc-100">Row selected — DELETE ROW removes it (min 1 row kept).</span>
//           )}
//         </div>

//         {/* footer + summary */}
//         <div className="mt-5 grid gap-5 lg:grid-cols-3">
//           <div className="rounded-2xl border-2 border-zinc-700 bg-zinc-900 p-6">
//             <h3 className="mb-4 text-lg font-bold uppercase tracking-wide text-white">T-Shirt Print Charges</h3>
//             <div className="flex gap-4">
//               <label className="flex-1">
//                 <span className={labelCls}>Logo ₹/pc</span>
//                 <input type="number" min="0" value={logoRate} onChange={(e) => setLogoRate(e.target.value)} className={inputCls} />
//               </label>
//               <label className="flex-1">
//                 <span className={labelCls}>Back ₹/pc</span>
//                 <input type="number" min="0" value={backRate} onChange={(e) => setBackRate(e.target.value)} className={inputCls} />
//               </label>
//             </div>
//             <p className="mt-4 text-lg text-zinc-100">× {t.items >= 0 ? tshirtQtyView(rows) : 0} T-Shirt pcs</p>
//             <p className="font-tech mt-1 text-2xl font-bold text-orange-400">₹ {t.totalPrint.toFixed(2)}</p>
//           </div>

//           <div className="rounded-2xl border-2 border-zinc-700 bg-zinc-900 p-6">
//             <h3 className="mb-4 text-lg font-bold uppercase tracking-wide text-white">Payment Modes</h3>
//             {payRows.map((p) => (
//               <div key={p.id} className="mb-3 flex items-center gap-3">
//                 <select value={p.mode} onChange={(e) => patchPay(p.id, { mode: e.target.value })} className={`${inputCls} w-44`}>
//                   <option value="">Mode…</option>
//                   {PAYMENT_MODES.map((m) => (
//                     <option key={m} value={m}>{m}</option>
//                   ))}
//                 </select>
//                 <input type="number" min="0" value={p.amount} onChange={(e) => patchPay(p.id, { amount: e.target.value })}
//                   placeholder="0.00" className={`${inputCls} text-right`} />
//                 <button onClick={() => removePay(p.id)} className="rounded-lg px-3 py-2 text-xl text-zinc-200 hover:bg-red-500/20 hover:text-red-400">
//                   ✕
//                 </button>
//               </div>
//             ))}
//             <button onClick={addPayRow} className="mt-2 inline-flex items-center gap-2 text-lg font-semibold text-cyan-400 hover:text-cyan-300">
//               <Plus className="h-5 w-5" /> Add Payment Mode
//             </button>
//             <div className="mt-4 flex justify-between border-t-2 border-zinc-700 pt-4 text-xl">
//               <span className="font-semibold text-white">Balance Due</span>
//               <span className={`font-tech text-2xl font-bold ${balanceDisplay > 0 ? 'text-red-400' : 'text-emerald-400'}`}>
//                 ₹ {balanceDisplay.toFixed(2)}
//               </span>
//             </div>
//           </div>

//           <div className="rounded-2xl border-2 border-zinc-700 bg-zinc-900 p-6">
//             <div className="flex justify-between py-2 text-lg">
//               <span className="text-zinc-100">Gross Amount</span>
//               <span className="font-tech font-semibold">₹ {t.gross.toFixed(2)}</span>
//             </div>
//             {t.totalPrint > 0 && (
//               <div className="flex justify-between py-2 text-lg text-orange-400">
//                 <span>Print Charges</span>
//                 <span className="font-tech font-semibold">+ ₹ {t.totalPrint.toFixed(2)}</span>
//               </div>
//             )}
//             <div className="flex items-center justify-between gap-3 py-2 text-lg">
//               <span className="text-zinc-100">Discount %</span>
//               <div className="flex items-center gap-3">
//                 <input type="number" min="0" max="100" value={discPct} onChange={(e) => setDiscPct(e.target.value)}
//                   className={`${inputCls} w-28 text-right`} placeholder="0" />
//                 <span className="font-tech font-semibold text-red-400">- ₹ {((t.gross * (Number(discPct) || 0)) / 100).toFixed(2)}</span>
//               </div>
//             </div>
//             <div className="flex items-center justify-between gap-3 py-2 text-lg">
//               <span className="text-zinc-100">Discount ₹</span>
//               <div className="flex items-center gap-3">
//                 <input type="number" min="0" value={discFlat} onChange={(e) => setDiscFlat(e.target.value)}
//                   className={`${inputCls} w-32 text-right`} placeholder="0" />
//                 <span className="font-tech font-semibold text-red-400">- ₹ {(Number(discFlat) || 0).toFixed(2)}</span>
//               </div>
//             </div>
//             <div className="flex items-center justify-between gap-3 py-2 text-lg">
//               <span className="text-zinc-100">Charges (GST %)</span>
//               <div className="flex items-center gap-3">
//                 <input type="number" min="0" value={gstPct} onChange={(e) => setGstPct(e.target.value)}
//                   className={`${inputCls} w-28 text-right`} placeholder="0" />
//                 <span className="font-tech font-semibold text-white">₹ {Math.max(0, ((t.gross + t.totalPrint - (t.gross * (Number(discPct) || 0)) / 100 - (Number(discFlat) || 0)) * (Number(gstPct) || 0)) / 100).toFixed(2)}</span>
//               </div>
//             </div>
//             <div className="mt-3 flex items-center justify-between rounded-xl bg-cyan-500/15 px-4 py-4">
//               <span className="text-xl font-bold text-cyan-200">NET AMOUNT</span>
//               <span className="font-tech text-3xl font-bold text-cyan-300">₹ {t.net.toFixed(2)}</span>
//             </div>
//             <div className="mt-3 flex justify-between text-lg text-zinc-100">
//               <span>Total Qty: <b className="text-white">{t.totalQty}</b></span>
//               <span>Total Items: <b className="text-white">{t.items}</b></span>
//             </div>
//           </div>
//         </div>

//         {/* action buttons */}
//         <div className="mt-6 flex flex-wrap gap-4">
//           <button onClick={confirmOrder} disabled={saving}
//             className="inline-flex items-center gap-3 rounded-xl bg-emerald-600 px-8 py-4 text-lg font-bold text-white hover:bg-emerald-500 disabled:opacity-50">
//             <Check className="h-6 w-6" /> {saving ? 'SAVING…' : 'CONFIRM ORDER'}
//           </button>
//           <button onClick={printBill}
//             className="inline-flex items-center gap-3 rounded-xl border-2 border-zinc-600 bg-zinc-800 px-8 py-4 text-lg font-bold text-white hover:bg-zinc-700">
//             <Printer className="h-6 w-6" /> PRINT
//           </button>
//           <button onClick={printMasterFromSales}
//             className="inline-flex items-center gap-3 rounded-xl border-2 border-zinc-600 bg-zinc-800 px-8 py-4 text-lg font-bold text-white hover:bg-zinc-700">
//             <FileText className="h-6 w-6" /> MASTER COPY
//           </button>
//           <button onClick={clearAll}
//             className="inline-flex items-center gap-3 rounded-xl border-2 border-zinc-600 bg-zinc-800 px-8 py-4 text-lg font-bold text-white hover:bg-zinc-700">
//             <RotateCcw className="h-6 w-6" /> CLEAR
//           </button>
//         </div>
//         <p className="mt-3 text-base text-zinc-300">DELETE ROW removes the selected row · + ADD ROW appends one · CLEAR erases all entered data</p>

//         {/* whatsapp float */}
//         <button
//           onClick={whatsappSend}
//           title="Send Bill PDF via WhatsApp"
//           className="fixed bottom-6 right-6 z-50 flex h-16 w-16 items-center justify-center rounded-full bg-green-500 text-black shadow-xl transition-transform hover:scale-110"
//         >
//           <MessageCircle className="h-8 w-8" />
//         </button>
//       </main>
//     </div>
//   );
// }

// function tshirtQtyView(rows: ProductRow[]): number {
//   return rows
//     .filter((r) => isTshirt(r.product))
//     .reduce((s, r) => s + r.sizeRows.reduce((q, sr) => q + (Number(sr.qty) || 0), 0), 0);
// }

// function ProductRowEl({
//   row,
//   idx,
//   active,
//   onSelect,
//   onProductChange,
//   patchRow,
//   onSizeKey,
// }: {
//   row: ProductRow;
//   idx: number;
//   active: boolean;
//   onSelect: () => void;
//   onProductChange: (rowId: number, v: string) => void;
//   patchRow: (rowId: number, patch: Partial<ProductRow>) => void;
//   onSizeKey: (e: React.KeyboardEvent, rowId: number, sizeId: number, key: 'size' | 'qty' | 'dis' | 'mrp') => void;
// }) {
//   const rowAmt = row.sizeRows.reduce((s, sr) => s + (sr.amount || 0), 0);
//   const rowQty = row.sizeRows.reduce((s, sr) => s + (Number(sr.qty) || 0), 0);
//   void onSizeKey;
//   return (
//     <tr
//       onClick={onSelect}
//       className={`cursor-pointer border-b border-zinc-700 transition-colors ${active ? 'bg-cyan-500/10 outline outline-2 outline-cyan-500/60' : 'hover:bg-zinc-800/60'}`}
//     >
//       <td className="px-4 py-3 font-tech text-lg font-semibold text-zinc-100">{idx + 1}</td>
//       <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
//         <select value={row.product} onChange={(e) => onProductChange(row.id, e.target.value)} className={inputCls}>
//           <option value="">Product…</option>
//           {PRODUCTS.map((p) => (
//             <option key={p.value} value={p.value}>{p.label}</option>
//           ))}
//         </select>
//         {row.product && (
//           <button
//             onClick={(e) => { e.stopPropagation(); onSelect(); patchRow(row.id, { panelOpen: !row.panelOpen }); }}
//             className="mt-2 text-base font-semibold text-cyan-400 hover:text-cyan-300"
//           >
//             {row.panelOpen ? '▾ hide sizes' : '▸ sizes'}
//           </button>
//         )}
//       </td>
//       <td className="px-4 py-3 text-lg text-zinc-100">
//         {row.sizeRows.length === 0 ? (
//           <span className="text-zinc-300">—</span>
//         ) : (
//           <span className="font-tech">
//             {row.sizeRows.map((sr) => `${sr.size || '·'}×${Number(sr.qty) || 0}`).join(', ')}
//           </span>
//         )}
//         {rowAmt > 0 && <span className="ml-3 font-semibold text-cyan-300">₹ {rowAmt.toFixed(2)}</span>}
//         {rowQty > 0 && <span className="ml-3 text-zinc-200">qty {rowQty}</span>}
//       </td>
//       <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
//         <input value={row.notes} onChange={(e) => patchRow(row.id, { notes: e.target.value })}
//           className={inputCls} placeholder="Notes" />
//       </td>
//     </tr>
//   );
// }