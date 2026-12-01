CREATE TABLE IF NOT EXISTS bank_reconciliations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id uuid NOT NULL REFERENCES accounts(id),
  statement_date date NOT NULL,
  statement_balance numeric(18,4) NOT NULL,
  book_balance numeric(18,4) NOT NULL,
  difference numeric(18,4) GENERATED ALWAYS AS (statement_balance - book_balance) STORED,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','completed')),
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON bank_reconciliations TO authenticated;
