/*
# Create business tables for Sarthi Sports Wear order/billing software

1. New Tables
- `orders3`: one row per product line of a bill (a 3-product bill = 3 rows sharing one invoice_no).
  Columns: id, invoice_no, customer_name, order_date, delivery_date, advance_date, product, size,
  pattern, fabric, color, quantity, price, total, gross_amount, net_amount, payment_mode,
  discount_pct, discount_flat, extra_charges, print_charges, bill_type, bill_status, remarks,
  size_rate_json (jsonb), all_items_json (jsonb), created_at.
- `master_copy_log`: one row per master copy: mc_no, party_no, order_date, delivery_date,
  items_json (jsonb), remarks, created_at.
- `mc_bill_status`: links an MC number to whether a bill was made: mc_no (unique), bill_made, made_at.
- `print_history`: garage copy / gate pass print log: type, date, no, party_name, parcel_no, garage_name.
- `account_settings`: single-row firm details: owner_name, firm_name, phone, email, address, gst.

2. Security
- RLS enabled on every table.
- This is a single-tenant business tool with a client-side password gate (per spec, the password
  lives in the browser). All access therefore runs as the anon role: policies target
  `anon, authenticated` and allow full CRUD (the data is intentionally shared within the shop).
- Grants to anon + authenticated for all verbs used, and service_role for server routes
  (PDF generation inserts/reads on storage and server actions may run with service role).
- Sequence grants for serial id columns.

3. Notes
- delivery_date and advance_date are nullable.
- size_rate_json and all_items_json are jsonb blobs holding size/rate detail and the whole bill.
*/

CREATE TABLE IF NOT EXISTS orders3 (
  id bigserial PRIMARY KEY,
  invoice_no text NOT NULL,
  customer_name text NOT NULL,
  order_date text,
  delivery_date text,
  advance_date text,
  product text,
  size text,
  pattern text,
  fabric text,
  color text,
  quantity numeric DEFAULT 0,
  price numeric DEFAULT 0,
  total numeric DEFAULT 0,
  gross_amount numeric DEFAULT 0,
  net_amount numeric DEFAULT 0,
  payment_mode text,
  discount_pct numeric DEFAULT 0,
  discount_flat numeric DEFAULT 0,
  extra_charges numeric DEFAULT 0,
  print_charges numeric DEFAULT 0,
  bill_type text DEFAULT 'Regular Bill',
  bill_status text DEFAULT 'Pending',
  remarks text,
  size_rate_json jsonb,
  all_items_json jsonb,
  created_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS master_copy_log (
  id bigserial PRIMARY KEY,
  mc_no text NOT NULL,
  party_no text,
  order_date text,
  delivery_date text,
  items_json jsonb,
  remarks text,
  created_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS mc_bill_status (
  id bigserial PRIMARY KEY,
  mc_no text UNIQUE NOT NULL,
  bill_made boolean DEFAULT false,
  made_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS print_history (
  id bigserial PRIMARY KEY,
  type text NOT NULL,
  date text,
  no text,
  party_name text,
  parcel_no text,
  garage_name text,
  created_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS account_settings (
  id integer PRIMARY KEY DEFAULT 1,
  owner_name text,
  firm_name text,
  phone text,
  email text,
  address text,
  gst text,
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE orders3 ENABLE ROW LEVEL SECURITY;
ALTER TABLE master_copy_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE mc_bill_status ENABLE ROW LEVEL SECURITY;
ALTER TABLE print_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE account_settings ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON orders3 TO anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON master_copy_log TO anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON mc_bill_status TO anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON print_history TO anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON account_settings TO anon, authenticated, service_role;
GRANT USAGE ON SEQUENCE orders3_id_seq TO anon, authenticated, service_role;
GRANT USAGE ON SEQUENCE master_copy_log_id_seq TO anon, authenticated, service_role;
GRANT USAGE ON SEQUENCE mc_bill_status_id_seq TO anon, authenticated, service_role;
GRANT USAGE ON SEQUENCE print_history_id_seq TO anon, authenticated, service_role;

DROP POLICY IF EXISTS "orders3_select" ON orders3;
CREATE POLICY "orders3_select" ON orders3 FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "orders3_insert" ON orders3;
CREATE POLICY "orders3_insert" ON orders3 FOR INSERT TO anon, authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "orders3_update" ON orders3;
CREATE POLICY "orders3_update" ON orders3 FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "orders3_delete" ON orders3;
CREATE POLICY "orders3_delete" ON orders3 FOR DELETE TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "master_copy_log_select" ON master_copy_log;
CREATE POLICY "master_copy_log_select" ON master_copy_log FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "master_copy_log_insert" ON master_copy_log;
CREATE POLICY "master_copy_log_insert" ON master_copy_log FOR INSERT TO anon, authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "master_copy_log_update" ON master_copy_log;
CREATE POLICY "master_copy_log_update" ON master_copy_log FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "master_copy_log_delete" ON master_copy_log;
CREATE POLICY "master_copy_log_delete" ON master_copy_log FOR DELETE TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "mc_bill_status_select" ON mc_bill_status;
CREATE POLICY "mc_bill_status_select" ON mc_bill_status FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "mc_bill_status_insert" ON mc_bill_status;
CREATE POLICY "mc_bill_status_insert" ON mc_bill_status FOR INSERT TO anon, authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "mc_bill_status_update" ON mc_bill_status;
CREATE POLICY "mc_bill_status_update" ON mc_bill_status FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "mc_bill_status_delete" ON mc_bill_status;
CREATE POLICY "mc_bill_status_delete" ON mc_bill_status FOR DELETE TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "print_history_select" ON print_history;
CREATE POLICY "print_history_select" ON print_history FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "print_history_insert" ON print_history;
CREATE POLICY "print_history_insert" ON print_history FOR INSERT TO anon, authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "print_history_update" ON print_history;
CREATE POLICY "print_history_update" ON print_history FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "print_history_delete" ON print_history;
CREATE POLICY "print_history_delete" ON print_history FOR DELETE TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "account_settings_select" ON account_settings;
CREATE POLICY "account_settings_select" ON account_settings FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "account_settings_insert" ON account_settings;
CREATE POLICY "account_settings_insert" ON account_settings FOR INSERT TO anon, authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "account_settings_update" ON account_settings;
CREATE POLICY "account_settings_update" ON account_settings FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "account_settings_delete" ON account_settings;
CREATE POLICY "account_settings_delete" ON account_settings FOR DELETE TO anon, authenticated USING (true);
