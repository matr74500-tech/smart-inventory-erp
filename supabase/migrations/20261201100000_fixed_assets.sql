CREATE TABLE IF NOT EXISTS fixed_assets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE,
  name text NOT NULL,
  account_id uuid REFERENCES accounts(id),
  cost numeric(18,4) NOT NULL,
  accumulated_depreciation numeric(18,4) NOT NULL DEFAULT 0,
  useful_life_months int NOT NULL,
  purchased_at date NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON fixed_assets TO authenticated;
