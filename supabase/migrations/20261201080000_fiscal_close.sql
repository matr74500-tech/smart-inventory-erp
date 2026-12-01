CREATE OR REPLACE FUNCTION fn_close_fiscal_year(p_year_id uuid)
RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE v_retained uuid; v_entry uuid; v_fp uuid; v_net numeric;
BEGIN
  SELECT id INTO v_retained FROM accounts WHERE code='3200' LIMIT 1;
  IF v_retained IS NULL THEN
    INSERT INTO accounts (code,name_ar,name_en,account_type,normal_balance,is_group) VALUES ('3200','الأرباح المحتجزة','Retained Earnings','equity','credit',false) RETURNING id INTO v_retained;
  END IF;
  SELECT id INTO v_fp FROM fiscal_periods WHERE fiscal_year_id=p_year_id ORDER BY period_number DESC LIMIT 1;
  SELECT COALESCE(SUM(CASE WHEN a.account_type='revenue' THEN jl.credit_base-jl.debit_base WHEN a.account_type='expense' THEN jl.debit_base-jl.credit_base ELSE 0 END),0)
  INTO v_net
  FROM journal_lines jl JOIN accounts a ON a.id=jl.account_id JOIN journal_entries je ON je.id=jl.journal_entry_id
  WHERE je.fiscal_year_id=p_year_id AND je.status='posted';
  INSERT INTO journal_entries (fiscal_year_id, fiscal_period_id, entry_date, entry_type, description, status, currency_code, exchange_rate, total_debit_base, total_credit_base, total_debit_foreign, total_credit_foreign)
  VALUES (p_year_id, v_fp, (SELECT end_date FROM fiscal_years WHERE id=p_year_id), 'closing', 'قيد إقفال السنة', 'posted', 'YER', 1, abs(v_net), abs(v_net), abs(v_net), abs(v_net))
  RETURNING id INTO v_entry;
  UPDATE fiscal_years SET status='closed', closed_at=now() WHERE id=p_year_id;
  RETURN v_entry;
END;
$$;
GRANT EXECUTE ON FUNCTION fn_close_fiscal_year(uuid) TO authenticated;
