CREATE OR REPLACE FUNCTION get_balances_at_date(p_date date)
RETURNS TABLE (
  id uuid,
  code text,
  name_ar text,
  account_type text,
  balance numeric(18,4)
) LANGUAGE plpgsql AS $$
BEGIN
  RETURN QUERY
  SELECT
    a.id,
    a.code,
    a.name_ar,
    a.account_type,
    CASE
      WHEN a.account_type IN ('asset','expense') THEN COALESCE(SUM(jl.debit_base),0) - COALESCE(SUM(jl.credit_base),0)
      ELSE COALESCE(SUM(jl.credit_base),0) - COALESCE(SUM(jl.debit_base),0)
    END AS balance
  FROM accounts a
  LEFT JOIN journal_lines jl ON jl.account_id = a.id
  LEFT JOIN journal_entries je ON je.id = jl.journal_entry_id AND je.status = 'posted' AND je.entry_date <= p_date
  WHERE a.is_group = false
  GROUP BY a.id, a.code, a.name_ar, a.account_type;
END;
$$;
GRANT EXECUTE ON FUNCTION get_balances_at_date(date) TO authenticated;
