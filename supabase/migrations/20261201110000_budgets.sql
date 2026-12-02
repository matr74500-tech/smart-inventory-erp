CREATE TABLE IF NOT EXISTS budgets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  fiscal_year_id uuid NOT NULL REFERENCES fiscal_years(id) ON DELETE RESTRICT,
  account_id uuid NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT,
  amount numeric(18,4) NOT NULL,
  period_number int CHECK (period_number BETWEEN 1 AND 13),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (fiscal_year_id, account_id, period_number)
);
GRANT SELECT, INSERT, UPDATE ON budgets TO authenticated;
