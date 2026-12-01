CREATE OR REPLACE VIEW v_trial_balance AS
SELECT
  a.id AS account_id,
  a.code,
  a.name_ar,
  a.account_type,
  COALESCE(SUM(jl.debit_base), 0) AS total_debit,
  COALESCE(SUM(jl.credit_base), 0) AS total_credit,
  COALESCE(SUM(jl.debit_base), 0) - COALESCE(SUM(jl.credit_base), 0) AS net_balance
FROM accounts a
LEFT JOIN journal_lines jl ON jl.account_id = a.id
LEFT JOIN journal_entries je ON je.id = jl.journal_entry_id AND je.status = 'posted'
GROUP BY a.id, a.code, a.name_ar, a.account_type;
