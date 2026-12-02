CREATE TABLE IF NOT EXISTS recurring_journals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  description text,
  frequency text NOT NULL CHECK (frequency IN ('daily','weekly','monthly','quarterly','yearly')),
  next_run_date date NOT NULL,
  end_date date,
  fiscal_year_id uuid REFERENCES fiscal_years(id) ON DELETE SET NULL,
  fiscal_period_id uuid REFERENCES fiscal_periods(id) ON DELETE SET NULL,
  entry_type text NOT NULL DEFAULT 'manual',
  currency_code text NOT NULL DEFAULT 'YER',
  exchange_rate numeric(18,8) NOT NULL DEFAULT 1,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','paused','completed')),
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON recurring_journals TO authenticated;

CREATE TABLE IF NOT EXISTS recurring_journal_lines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  recurring_journal_id uuid NOT NULL REFERENCES recurring_journals(id) ON DELETE CASCADE,
  line_no int NOT NULL CHECK (line_no > 0),
  account_id uuid NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT,
  description text,
  party_type text CHECK (party_type IN ('customer','supplier','employee')),
  party_id uuid,
  cost_center_id uuid REFERENCES cost_centers(id),
  project_id uuid REFERENCES projects(id),
  debit_base numeric(18,4) NOT NULL DEFAULT 0 CHECK (debit_base >= 0),
  credit_base numeric(18,4) NOT NULL DEFAULT 0 CHECK (credit_base >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (recurring_journal_id, line_no)
);
GRANT SELECT, INSERT, UPDATE ON recurring_journal_lines TO authenticated;

CREATE TABLE IF NOT EXISTS exchange_rates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  from_currency text NOT NULL,
  to_currency text NOT NULL DEFAULT 'YER',
  rate numeric(18,8) NOT NULL CHECK (rate > 0),
  rate_date date NOT NULL,
  source text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (from_currency, to_currency, rate_date)
);
GRANT SELECT, INSERT, UPDATE ON exchange_rates TO authenticated;
