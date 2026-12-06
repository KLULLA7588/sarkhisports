'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Pencil, Building2 } from 'lucide-react';
import TopNav from '@/components/top-nav';
import { saveAccount } from '@/app/actions';

type Account = {
  owner_name: string;
  firm_name: string;
  phone: string;
  email: string;
  address: string;
  gst: string;
};

const EMPTY: Account = { owner_name: '', firm_name: '', phone: '', email: '', address: '', gst: '' };

const FIELDS: { key: keyof Account; label: string; type?: string }[] = [
  { key: 'firm_name', label: 'Firm Name' },
  { key: 'owner_name', label: 'Owner Name' },
  { key: 'phone', label: 'Contact Number' },
  { key: 'email', label: 'Email', type: 'email' },
  { key: 'address', label: 'Address' },
  { key: 'gst', label: 'GST Number' },
];

export default function AccountPage() {
  const router = useRouter();
  const [data, setData] = useState<Account | null>(null);
  const [form, setForm] = useState<Account>(EMPTY);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetch('/api/account', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : {}))
      .then((d: Partial<Account>) => {
        const full: Account = { ...EMPTY, ...d };
        const has = Boolean(full.owner_name || full.firm_name);
        setData(has ? full : null);
        setForm(full);
        setEditing(!has);
      })
      .catch(() => setEditing(true));
  }, []);

  const save = async () => {
    setSaving(true);
    const res = await saveAccount(form);
    setSaving(false);
    if (!res.ok) {
      window.alert(res.error || 'Save failed');
      return;
    }
    setData(form);
    setEditing(false);
    router.push(`/home?name=${encodeURIComponent(form.owner_name)}`);
  };

  const set = (k: keyof Account, v: string) => setForm((f) => ({ ...f, [k]: v }));

  return (
    <div className="min-h-screen bg-zinc-950">
      <TopNav />
      <main className="mx-auto max-w-3xl px-4 py-10">
        <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-6 sm:p-8">
          <div className="mb-6 flex items-center gap-3">
            <Building2 className="h-6 w-6 text-cyan-400" />
            <h1 className="text-xl font-semibold tracking-wide text-zinc-100">
              MASTER ACCOUNT / BACK INFORMATION
            </h1>
          </div>

          {!editing && data ? (
            <div>
              <dl className="divide-y divide-zinc-800">
                {FIELDS.map((f) => (
                  <div key={f.key} className="grid grid-cols-3 gap-4 py-3">
                    <dt className="text-sm text-zinc-500">{f.label}</dt>
                    <dd className="col-span-2 text-sm font-medium text-zinc-100">{data[f.key] || '—'}</dd>
                  </div>
                ))}
              </dl>
              <button
                onClick={() => setEditing(true)}
                className="mt-6 inline-flex items-center gap-2 rounded-lg bg-cyan-500 px-4 py-2 text-sm font-semibold text-black hover:bg-cyan-400"
              >
                <Pencil className="h-4 w-4" /> Edit
              </button>
            </div>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                save();
              }}
            >
              <div className="grid gap-4 sm:grid-cols-2">
                {FIELDS.map((f) => (
                  <label key={f.key} className="block">
                    <span className="mb-1 block text-xs uppercase tracking-wide text-zinc-500">{f.label}</span>
                    {f.key === 'address' ? (
                      <textarea
                        value={form.address}
                        onChange={(e) => set('address', e.target.value)}
                        rows={2}
                        className="w-full rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-2 text-sm text-zinc-100 outline-none focus:border-cyan-500"
                      />
                    ) : (
                      <input
                        type={f.type || 'text'}
                        value={form[f.key]}
                        onChange={(e) => set(f.key, e.target.value)}
                        className="w-full rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-2 text-sm text-zinc-100 outline-none focus:border-cyan-500"
                      />
                    )}
                  </label>
                ))}
              </div>
              <div className="mt-6 flex gap-3">
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-cyan-500 px-5 py-2 text-sm font-semibold text-black hover:bg-cyan-400 disabled:opacity-50"
                >
                  {saving ? 'Saving…' : 'Save & Return'}
                </button>
                {data && (
                  <button
                    type="button"
                    onClick={() => {
                      setForm(data);
                      setEditing(false);
                    }}
                    className="rounded-lg bg-zinc-800 px-5 py-2 text-sm text-zinc-300 hover:bg-zinc-700"
                  >
                    Cancel
                  </button>
                )}
              </div>
            </form>
          )}
        </div>
      </main>
    </div>
  );
}
