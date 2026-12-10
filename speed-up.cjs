// Run from the main project folder:  node speed-up.cjs
const fs = require('fs');
const path = require('path');
function stop(m) { console.error('STOPPED, nothing was changed. ' + m); process.exit(1); }

const FILES = [
  'app/api/orders/list/route.ts',
  'app/sales-register/page.tsx',
  'app/master/page.tsx',
  'app/garage-history/page.tsx',
];
const src = {}, crlf = {};
for (const f of FILES) {
  if (!fs.existsSync(f)) stop(`File not found: ${f}. Run this in the main project folder.`);
  const t = fs.readFileSync(f, 'utf8');
  crlf[f] = t.includes('\r\n');
  src[f] = t.replace(/\r\n/g, '\n');
}
if (fs.existsSync('lib/fast-list.ts')) stop('This script has already been run.');

function swap(f, find, put) {
  const n = src[f].split(find).length - 1;
  if (n !== 1) stop(`${f} looks different from the copy that was shared (expected 1 match, found ${n} for: ${find.slice(0, 60)}...).`);
  src[f] = src[f].replace(find, () => put);
}
const IMPORT = "import { readCache, writeCache } from '@/lib/fast-list';\n";

// 1. the orders list no longer sends the big all_items_json copy of every bill
swap(FILES[0], ".select('*')", ".select('id, invoice_no, customer_name, order_date, delivery_date, advance_date, product, size, pattern, fabric, color, quantity, price, total, gross_amount, net_amount, payment_mode, discount_pct, discount_flat, extra_charges, print_charges, bill_type, bill_status, remarks, size_rate_json, created_at')");

// 2. Sales Register: show the saved list instantly, refresh in the background
let f = FILES[1];
swap(f, "import { deleteOrders } from '@/app/actions';\n", "import { deleteOrders } from '@/app/actions';\n" + IMPORT);
swap(f, "    fetch('/api/orders/list', { cache: 'no-store' })\n      .then((r) => (r.ok ? r.json() : { rows: [] }))\n      .then((d) => setRows(d.rows || []))\n      .catch(() => setRows([]));",
  "    const saved = readCache<OrderRow[]>('ssw_cache_orders');\n    if (saved) setRows(saved);\n    fetch('/api/orders/list', { cache: 'no-store' })\n      .then((r) => (r.ok ? r.json() : { rows: [] }))\n      .then((d) => { setRows(d.rows || []); writeCache('ssw_cache_orders', d.rows || []); })\n      .catch(() => { if (!saved) setRows([]); });");
swap(f, "      setRows(data.rows || []);\n      setFlash('Deleted successfully');", "      setRows(data.rows || []);\n      writeCache('ssw_cache_orders', data.rows || []);\n      setFlash('Deleted successfully');");

// 3. Master Copy: cached list, and the list loads at the same time as the count
f = FILES[2];
swap(f, "import { saveMasterCopy, deleteMasterCopies } from '@/app/actions';\n", "import { saveMasterCopy, deleteMasterCopies } from '@/app/actions';\n" + IMPORT);
swap(f, "      setHistory(data.rows || []);\n    } catch {", "      setHistory(data.rows || []);\n      writeCache('ssw_cache_master', data.rows || []);\n    } catch {");
swap(f, "    setDate(todayISO());\n    (async () => {\n      try {", "    setDate(todayISO());\n    const saved = readCache<HistoryRow[]>('ssw_cache_master');\n    if (saved) setHistory(saved);\n    loadHistory();\n    (async () => {\n      try {");
swap(f, "        nextMcFromCount(0);\n      }\n      loadHistory();\n    })();", "        nextMcFromCount(0);\n      }\n    })();");

// 4. Garage history: cached list
f = FILES[3];
swap(f, "import { deletePrintHistory } from '@/app/actions';\n", "import { deletePrintHistory } from '@/app/actions';\n" + IMPORT);
swap(f, "      setRows(data.rows || []);\n    } catch {\n      setRows([]);\n    }\n  }, []);", "      setRows(data.rows || []);\n      writeCache('ssw_cache_garage', data.rows || []);\n    } catch {\n      setRows([]);\n    }\n  }, []);");
swap(f, "    setToDate(t);\n    load();", "    setToDate(t);\n    const saved = readCache<Row[]>('ssw_cache_garage');\n    if (saved) setRows(saved);\n    load();");

const helper = `// keeps the last loaded list in this browser so a page can show it instantly
export function readCache<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export function writeCache(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // storage full or blocked: the page simply loads without the saved copy
  }
}
`;

for (const file of FILES) {
  const backup = path.join('backup-before-speed', file);
  fs.mkdirSync(path.dirname(backup), { recursive: true });
  fs.copyFileSync(file, backup);
  fs.writeFileSync(file, crlf[file] ? src[file].replace(/\n/g, '\r\n') : src[file], 'utf8');
}
fs.writeFileSync('lib/fast-list.ts', helper, 'utf8');
console.log('DONE. Old files are saved in the backup-before-speed folder (move it out of the project before building).');