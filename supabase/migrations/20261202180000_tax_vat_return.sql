CREATE TABLE IF NOT EXISTS tax_codes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE,
  name_ar text NOT NULL,
  name_en text NOT NULL,
  rate numeric(5,2) NOT NULL,
  type text NOT NULL CHECK (type IN ('vat','withholding','custom')),
  is_active boolean NOT NULL DEFAULT true,
  account_id uuid REFERENCES accounts(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON tax_codes TO authenticated;

INSERT INTO tax_codes (code, name_ar, name_en, rate, type, account_id)
SELECT * FROM (VALUES
  ('VAT15', 'ضريبة القيمة المضافة 15%', 'VAT 15%', 15.00, 'vat', (SELECT id FROM accounts WHERE code='2400')),
  ('WHT5', 'ضريبة الاستقطاع 5%', 'WHT 5%', 5.00, 'withholding', (SELECT id FROM accounts WHERE code='2410')),
  ('WHT10', 'ضريبة الاستقطاع 10%', 'WHT 10%', 10.00, 'withholding', (SELECT id FROM accounts WHERE code='2410'))
) AS v(code, name_ar, name_en, rate, type, account_id)
WHERE NOT EXISTS (SELECT 1 FROM tax_codes WHERE code = v.code);

CREATE TABLE IF NOT EXISTS vat_returns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  fiscal_year_id uuid NOT NULL REFERENCES fiscal_years(id) ON DELETE RESTRICT,
  fiscal_period_id uuid NOT NULL REFERENCES fiscal_periods(id) ON DELETE RESTRICT,
  period_from date NOT NULL,
  period_to date NOT NULL,
  sales_vatable numeric(18,4) NOT NULL DEFAULT 0,
  sales_exempt numeric(18,4) NOT NULL DEFAULT 0,
  output_tax numeric(18,4) NOT NULL DEFAULT 0,
  purchases_vatable numeric(18,4) NOT NULL DEFAULT 0,
  input_tax numeric(18,4) NOT NULL DEFAULT 0,
  net_tax_due numeric(18,4) NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','filed','paid')),
  filed_at timestamptz,
  filed_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON vat_returns TO authenticated;
