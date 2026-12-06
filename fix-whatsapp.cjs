// Run from the main project folder:  node fix-whatsapp.cjs
const fs = require('fs');
const path = require('path');

const SALES = 'app/sales/page.tsx';
const ROUTE = 'app/api/generate-pdf/route.tsx';

function stop(msg) { console.error('STOPPED, nothing was changed. ' + msg); process.exit(1); }

const src = {};
const crlf = {};
for (const f of [SALES, ROUTE]) {
  if (!fs.existsSync(f)) stop(`File not found: ${f}. Run this in the main project folder.`);
  const t = fs.readFileSync(f, 'utf8');
  crlf[f] = t.includes('\r\n');
  src[f] = t.replace(/\r\n/g, '\n');
}
if (src[SALES].includes('navigator.canShare')) stop('This script has already been run.');

function swap(f, find, put) {
  if (!find.test(src[f])) stop(`${f} looks different from the copy that was shared (missing: ${find}).`);
  src[f] = src[f].replace(find, put);
}

// Sales page: share the PDF file itself
swap(SALES, /^    const phone = await askPhone\(\);\n    if \(!phone\) return;\n/m, () => '');
swap(SALES, /^      if \(!res\.ok\) throw new Error\('PDF failed'\);\n[\s\S]*?^      await dialog\.alert\('PDF Failed'.*\n    \}\n/m, () => `      if (!res.ok) {
        const info = await res.json().catch(() => null);
        throw new Error(info?.error || \`Server error \${res.status}\`);
      }
      const blob = await res.blob();
      const name = \`Bill_\${invoiceNo}_\${customer}\`.replace(/[\\\\/:*?"<>|]+/g, '-') + '.pdf';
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
        window.open('https://wa.me/?text=' + encodeURIComponent(\`Bill \${invoiceNo}\`), '_blank');
      }
    } catch (e) {
      if (e instanceof Error && e.name === 'AbortError') return; // share window closed
      await dialog.alert('PDF Failed', e instanceof Error ? e.message : 'Could not generate the PDF.', 'warn');
    }
`);

// PDF route: a failed backup upload must not block the bill; log real errors
swap(ROUTE, /^    const db = getSupabaseAdmin\(\);\n/m, () => '    try {\n    const db = getSupabaseAdmin();\n');
swap(ROUTE, /^    return new NextResponse\(new Uint8Array\(buffer\)/m, (m) => "    } catch (e) {\n      console.error('PDF backup skipped:', e);\n    }\n\n" + m);
swap(ROUTE, /_\$\{payload\.customer_name \|\| 'customer'\}\.pdf/, () => '.pdf');
swap(ROUTE, /\n  \} catch \(e\) \{\n    return NextResponse\.json\(/, () => "\n  } catch (e) {\n    console.error('PDF generation failed:', e);\n    return NextResponse.json(");

for (const f of [SALES, ROUTE]) {
  const backup = path.join('backup-before-whatsapp', f);
  fs.mkdirSync(path.dirname(backup), { recursive: true });
  fs.copyFileSync(f, backup);
  fs.writeFileSync(f, crlf[f] ? src[f].replace(/\n/g, '\r\n') : src[f], 'utf8');
}
console.log('DONE. Old files are saved in the backup-before-whatsapp folder.');