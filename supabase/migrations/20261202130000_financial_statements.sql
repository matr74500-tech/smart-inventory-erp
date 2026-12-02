CREATE OR REPLACE VIEW v_balance_sheet AS
WITH tb AS (
  SELECT a.id, a.code, a.name_ar, a.account_type,
         COALESCE(SUM(jl.debit_base),0) AS total_debit,
         COALESCE(SUM(jl.credit_base),0) AS total_credit
  FROM accounts a
  LEFT JOIN journal_lines jl ON jl.account_id = a.id
  LEFT JOIN journal_entries je ON je.id = jl.journal_entry_id AND je.status = 'posted'
  WHERE a.is_group = false
  GROUP BY a.id, a.code, a.name_ar, a.account_type
)
SELECT
  account_type,
  code,
  name_ar,
  CASE WHEN account_type IN ('asset','expense') THEN total_debit - total_credit ELSE total_credit - total_debit END AS balance
FROM tb
WHERE account_type IN ('asset','liability','equity')
ORDER BY account_type, code;

CREATE OR REPLACE VIEW v_income_statement AS
WITH tb AS (
  SELECT a.id, a.code, a.name_ar, a.account_type,
         COALESCE(SUM(jl.debit_base),0) AS total_debit,
         COALESCE(SUM(jl.credit_base),0) AS total_credit
  FROM accounts a
  LEFT JOIN journal_lines jl ON jl.account_id = a.id
  LEFT JOIN journal_entries je ON je.id = jl.journal_entry_id AND je.status = 'posted'
  WHERE a.is_group = false
  GROUP BY a.id, a.code, a.name_ar, a.account_type
)
SELECT
  account_type,
  code,
  name_ar,
  CASE WHEN account_type = 'revenue' THEN total_credit - total_debit ELSE total_debit - total_credit END AS amount
FROM tb
WHERE account_type IN ('revenue','expense')
ORDER BY account_type, code;

CREATE OR REPLACE VIEW v_cash_flow AS
WITH cash_movements AS (
  SELECT je.entry_date,
         a.code AS account_code,
         a.name_ar AS account_name,
         jl.debit_base - jl.credit_base AS amount,
         je.entry_type
  FROM journal_lines jl
  JOIN journal_entries je ON je.id = jl.journal_entry_id AND je.status = 'posted'
  JOIN accounts a ON a.id = jl.account_id
  WHERE a.code IN ('1000','1100')
)
SELECT
  entry_type,
  SUM(CASE WHEN amount > 0 THEN amount ELSE 0 END) AS inflows,
  SUM(CASE WHEN amount < 0 THEN -amount ELSE 0 END) AS outflows,
  SUM(amount) AS net
FROM cash_movements
GROUP BY entry_type
ORDER BY entry_type;
