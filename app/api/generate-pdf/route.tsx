import { NextResponse } from 'next/server';
import React from 'react';
import { Document, Page, Text, View, StyleSheet, renderToBuffer } from '@react-pdf/renderer';
import { getSupabaseAdmin } from '@/lib/supabase-server';
import { SHOP_NAME, SALES_BILL_HEADER } from '@/lib/constants';
import { toD_M_Y } from '@/lib/dates';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MM = 2.834645; // pt per mm

export type PdfItem = {
  product: string;
  pattern: string;
  fabric: string;
  color: string;
  notes: string;
  sizes: { size: string; qty: number; mrp: number; dis: number; netRate: number }[];
};

export type PdfPayload = {
  invoice_no: string;
  customer_name: string;
  order_date: string;
  delivery_date: string;
  advance_date: string;
  items: PdfItem[];
  gross: number;
  printCharges: number;
  logoPerPc: number;
  backPerPc: number;
  tshirtQty: number;
  discPct: number;
  discFlat: number;
  gstPct: number;
  net: number;
  payments: { mode: string; amount: number }[];
  remarks: string;
};

const s = StyleSheet.create({
  page: { paddingTop: 10 * MM, paddingBottom: 16 * MM, paddingHorizontal: 10 * MM, fontSize: 8, fontFamily: 'Helvetica', color: '#000' },
  header: { alignItems: 'center', marginBottom: 4 * MM },
  shop: { fontSize: 16, fontFamily: 'Helvetica-Bold' },
  phones: { fontSize: 8, marginTop: 2 },
  rule: { borderBottomWidth: 1, borderBottomColor: '#000', marginVertical: 3 * MM },
  infoRow: { flexDirection: 'row', borderWidth: 1, borderColor: '#000', marginBottom: 3 * MM },
  infoCell: { padding: 2 * MM, borderRightWidth: 1, borderRightColor: '#000', flexGrow: 1 },
  infoLabel: { fontSize: 6, color: '#444' },
  infoValue: { fontSize: 9, fontFamily: 'Helvetica-Bold' },
  tableHeader: { flexDirection: 'row', backgroundColor: '#000', color: '#fff', fontWeight: 'bold', fontSize: 7, paddingVertical: 1.5 * MM },
  row: { flexDirection: 'row', borderBottomWidth: 0.5, borderBottomColor: '#999', paddingVertical: 1.2 * MM },
  rowAlt: { backgroundColor: '#f0f0f0' },
  cell: { paddingHorizontal: 1 * MM, fontSize: 7.5 },
  totalsBox: { marginTop: 3 * MM, flexDirection: 'row', justifyContent: 'space-between' },
  totalsCol: { width: '58%' },
  totRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 1 * MM, paddingHorizontal: 2 * MM },
  totLabel: { fontSize: 8 },
  totVal: { fontSize: 8, fontFamily: 'Helvetica-Bold' },
  netRow: { backgroundColor: '#000', color: '#fff', flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 1.5 * MM, paddingHorizontal: 2 * MM, marginTop: 1 * MM },
  payBox: { width: '38%', borderWidth: 1, borderColor: '#000', padding: 2 * MM },
  payTitle: { fontSize: 8, fontFamily: 'Helvetica-Bold', marginBottom: 1 * MM, borderBottomWidth: 0.5, borderBottomColor: '#000', paddingBottom: 1 * MM },
  payRow: { flexDirection: 'row', justifyContent: 'space-between', fontSize: 8, paddingVertical: 0.8 * MM },
  remarks: { marginTop: 2 * MM, borderWidth: 0.5, borderColor: '#000', padding: 1.5 * MM, fontSize: 8 },
  footer: { position: 'absolute', bottom: 8 * MM, left: 10 * MM, right: 10 * MM, alignItems: 'center' },
  footerNote: { fontSize: 8 },
  signRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 2 * MM },
});

function rs(n: number): string {
  return `Rs. ${Math.round(n ?? 0)}`;
}

function chunk<T>(arr: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

const COLS: { label: string; w: number; align?: string }[] = [
  { label: '#', w: 8 },
  { label: 'PRODUCT', w: 28 },
  { label: 'PATTERN', w: 22 },
  { label: 'FABRIC', w: 18 },
  { label: 'COLOR', w: 20 },
  { label: 'SIZE', w: 14 },
  { label: 'MRP', w: 16, align: 'right' },
  { label: 'DIS%', w: 11, align: 'right' },
  { label: 'NET RATE', w: 18, align: 'right' },
  { label: 'QTY', w: 10, align: 'right' },
  { label: 'AMOUNT', w: 25, align: 'right' },
];

function BillDocument(p: PdfPayload) {
  type Line = { idx: number; product: string; pattern: string; fabric: string; color: string; size: string; mrp: number; dis: number; netRate: number; qty: number; amount: number; notes: string };
  const lines: Line[] = [];
  p.items.forEach((it, pi) => {
    it.sizes.forEach((sz, si) => {
      if (!sz.qty || sz.qty <= 0) return;
      const mrp = sz.mrp ?? 0;
      const netRate = sz.netRate ?? 0;
      const disPct = mrp > 0 ? Math.round(((mrp - netRate) / mrp) * 100) : 0;
      lines.push({
        idx: pi + 1,
        product: si === 0 ? it.product : '',
        pattern: it.pattern || '',
        fabric: it.fabric || '',
        color: it.color || '',
        size: sz.size,
        mrp,
        dis: disPct,
        netRate,
        qty: sz.qty,
        amount: netRate * sz.qty,
        notes: si === 0 ? it.notes || '' : '',
      });
    });
  });

  const pages = chunk(lines, 28);

  return (
    <Document>
      {pages.map((pageLines, pageIdx) => (
        <Page key={pageIdx} size="A4" style={s.page}>
          <View style={s.header} fixed>
            <Text style={s.shop}>{SHOP_NAME}</Text>
            <Text style={s.phones}>{SALES_BILL_HEADER}</Text>
            <View style={s.rule} />
          </View>
          {pageIdx === 0 && (
            <View style={s.infoRow}>
              <View style={s.infoCell}>
                <Text style={s.infoLabel}>CUSTOMER NAME</Text>
                <Text style={s.infoValue}>{(p.customer_name || '').toUpperCase()}</Text>
              </View>
              <View style={s.infoCell}>
                <Text style={s.infoLabel}>ORDER DATE</Text>
                <Text style={s.infoValue}>{p.order_date ? toD_M_Y(p.order_date) : '--'}</Text>
              </View>
              <View style={s.infoCell}>
                <Text style={s.infoLabel}>DELIVERY DATE</Text>
                <Text style={s.infoValue}>{p.delivery_date ? toD_M_Y(p.delivery_date) : '--'}</Text>
              </View>
              <View style={[s.infoCell, { borderRightWidth: 0 }]}>
                <Text style={s.infoLabel}>INVOICE</Text>
                <Text style={s.infoValue}>{p.invoice_no}</Text>
              </View>
            </View>
          )}
          <View>
            <View style={s.tableHeader} fixed>
              {COLS.map((c) => (
                <Text key={c.label} style={[s.cell, { width: c.w * MM, textAlign: c.align === 'right' ? 'right' : 'left' }]}>{c.label}</Text>
              ))}
            </View>
            {pageLines.map((l, i) => (
              <View key={i} style={[s.row, ...(i % 2 === 1 ? [s.rowAlt] : [])]} wrap={false}>
                <Text style={[s.cell, { width: 8 * MM }]}>{l.idx}</Text>
                <Text style={[s.cell, { width: 28 * MM, fontFamily: 'Helvetica-Bold' }]}>{l.product}</Text>
                <Text style={[s.cell, { width: 22 * MM }]}>{l.pattern}</Text>
                <Text style={[s.cell, { width: 18 * MM }]}>{l.fabric}</Text>
                <Text style={[s.cell, { width: 20 * MM }]}>{l.color}</Text>
                <Text style={[s.cell, { width: 14 * MM }]}>{l.size}</Text>
                <Text style={[s.cell, { width: 16 * MM, textAlign: 'right' }]}>{rs(l.mrp)}</Text>
                <Text style={[s.cell, { width: 11 * MM, textAlign: 'right' }]}>{l.dis > 0 ? `${l.dis}%` : ''}</Text>
                <Text style={[s.cell, { width: 18 * MM, textAlign: 'right' }]}>{rs(l.netRate)}</Text>
                <Text style={[s.cell, { width: 10 * MM, textAlign: 'right' }]}>{l.qty}</Text>
                <Text style={[s.cell, { width: 25 * MM, textAlign: 'right', fontFamily: 'Helvetica-Bold' }]}>{rs(l.amount)}</Text>
              </View>
            ))}
          </View>
          <View style={s.totalsBox}>
            <View style={s.totalsCol}>
              <View style={s.totRow}>
                <Text style={s.totLabel}>Gross Amount</Text>
                <Text style={s.totVal}>{rs(p.gross)}</Text>
              </View>
              {p.printCharges > 0 && (
                <View style={s.totRow}>
                  <Text style={s.totLabel}>Print Charges</Text>
                  <Text style={s.totVal}>{rs(p.printCharges)}</Text>
                </View>
              )}
              {p.discPct > 0 && (
                <View style={s.totRow}>
                  <Text style={s.totLabel}>Discount ({p.discPct}%)</Text>
                  <Text style={s.totVal}>- {rs((p.gross * p.discPct) / 100)}</Text>
                </View>
              )}
              {p.discFlat > 0 && (
                <View style={s.totRow}>
                  <Text style={s.totLabel}>Discount Flat</Text>
                  <Text style={s.totVal}>- {rs(p.discFlat)}</Text>
                </View>
              )}
              {p.gstPct > 0 && (
                <View style={s.totRow}>
                  <Text style={s.totLabel}>GST / Charges ({p.gstPct}%)</Text>
                  <Text style={s.totVal}>{rs((p.gross + p.printCharges - (p.gross * p.discPct) / 100 - p.discFlat) * (p.gstPct / 100))}</Text>
                </View>
              )}
              <View style={s.netRow}>
                <Text style={{ fontSize: 9, fontFamily: 'Helvetica-Bold' }}>NET AMOUNT</Text>
                <Text style={{ fontSize: 10, fontFamily: 'Helvetica-Bold' }}>{rs(p.net)}</Text>
              </View>
            </View>
            <View style={s.payBox}>
              <Text style={s.payTitle}>PAYMENT DETAILS</Text>
              {p.payments.length === 0 && <Text style={s.payRow}>—</Text>}
              {p.payments.map((pm, i) => (
                <View key={i} style={s.payRow}>
                  <Text>{pm.mode}</Text>
                  <Text>{rs(pm.amount)}</Text>
                </View>
              ))}
            </View>
          </View>
          {p.remarks ? <View style={s.remarks}><Text>Remarks: {p.remarks}</Text></View> : null}
          <View style={s.footer} fixed>
            <Text style={s.footerNote}>Thank you for your order! and visit again.</Text>
            <View style={s.signRow}>
              <Text> </Text>
              <Text>Authorised Signatory</Text>
            </View>
          </View>
        </Page>
      ))}
    </Document>
  );
}

function padNum(n: number, len: number): string {
  return String(n).padStart(len, '0');
}

export async function POST(req: Request) {
  try {
    const payload = (await req.json()) as PdfPayload;
    if (!payload || !Array.isArray(payload.items)) {
      return NextResponse.json({ error: 'Invalid payload' }, { status: 400 });
    }
    const buffer = await renderToBuffer(
      React.createElement(BillDocument, payload) as unknown as React.ReactElement
    );

    try {
    const db = getSupabaseAdmin();
    const now = new Date();
    const stamp = `${now.getFullYear()}${padNum(now.getMonth() + 1, 2)}${padNum(now.getDate(), 2)}${padNum(now.getHours(), 2)}${padNum(now.getMinutes(), 2)}${padNum(now.getSeconds(), 2)}`;
    const path = `bill_${payload.invoice_no || 'draft'}_${stamp}.pdf`;

    const { error: upErr } = await db.storage.from('bills').upload(path, buffer, {
      contentType: 'application/pdf',
      upsert: false,
    });
    if (upErr && !String(upErr.message).includes('exists')) {
      console.error('storage upload failed:', upErr.message);
    }

    // cleanup PDFs older than 7 days
    try {
      const { data: files } = await db.storage.from('bills').list('', { limit: 1000, sortBy: { column: 'created_at', order: 'asc' } });
      if (files) {
        const cutoff = Date.now() - 7 * 24 * 3600 * 1000;
        const stale = files.filter((f) => f.created_at && new Date(f.created_at).getTime() < cutoff).map((f) => f.name);
        if (stale.length) await db.storage.from('bills').remove(stale);
      }
    } catch (e) {
      console.error('storage cleanup failed:', e);
    }

    } catch (e) {
      console.error('PDF backup skipped:', e);
    }

    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="Bill_${payload.invoice_no}.pdf"`,
      },
    });
  } catch (e) {
    console.error('PDF generation failed:', e);
    return NextResponse.json(
      { error: e instanceof Error ? e.message : 'PDF generation failed' },
      { status: 500 }
    );
  }
}
