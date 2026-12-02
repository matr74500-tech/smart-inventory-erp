CREATE OR REPLACE VIEW v_budget_vs_actual AS
SELECT
  b.fiscal_year_id,
  b.account_id,
  a.code,
  a.name_ar,
  b.period_number,
  b.amount AS budget_amount,
  COALESCE(SUM(jl.debit_base) - SUM(jl.credit_base), 0) AS actual_amount,
  b.amount - COALESCE(SUM(jl.debit_base) - SUM(jl.credit_base), 0) AS variance
FROM budgets b
JOIN accounts a ON a.id = b.account_id
LEFT JOIN journal_lines jl ON jl.account_id = b.account_id
LEFT JOIN journal_entries je ON je.id = jl.journal_entry_id AND je.status = 'posted'
LEFT JOIN fiscal_periods fp ON fp.id = je.fiscal_period_id AND fp.fiscal_year_id = b.fiscal_year_id
  AND (b.period_number IS NULL OR fp.period_number = b.period_number)
WHERE je.fiscal_year_id = b.fiscal_year_id
GROUP BY b.fiscal_year_id, b.account_id, a.code, a.name_ar, b.period_number, b.amount;
