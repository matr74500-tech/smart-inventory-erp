CREATE OR REPLACE FUNCTION fn_generate_depreciation_journal(p_asset_id uuid, p_period_id uuid)
RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE
  fa record; v_fy uuid; v_entry uuid; v_monthly numeric; v_dep_acc uuid; v_acc_dep uuid;
BEGIN
  SELECT * INTO fa FROM fixed_assets WHERE id = p_asset_id;
  IF fa.id IS NULL THEN RAISE EXCEPTION 'Asset not found'; END IF;
  SELECT id INTO v_fy FROM fiscal_years WHERE is_current = true LIMIT 1;
  SELECT account_id INTO v_dep_acc FROM account_mappings WHERE mapping_key = 'depreciation_expense';
  SELECT account_id INTO v_acc_dep FROM account_mappings WHERE mapping_key = 'accum_depreciation';
  IF v_dep_acc IS NULL THEN SELECT id INTO v_dep_acc FROM accounts WHERE code = '5010' LIMIT 1; END IF;
  IF v_acc_dep IS NULL THEN SELECT id INTO v_acc_dep FROM accounts WHERE code = '1510' LIMIT 1; END IF;
  v_monthly := fa.cost / fa.useful_life_months;
  INSERT INTO journal_entries (fiscal_year_id, fiscal_period_id, entry_date, entry_type, source_type, source_id, source_number, description, status, currency_code, exchange_rate, total_debit_base, total_credit_base, total_debit_foreign, total_credit_foreign)
  VALUES (v_fy, p_period_id, (SELECT end_date FROM fiscal_periods WHERE id = p_period_id), 'depreciation', 'fixed_asset', fa.id, fa.code, 'إهلاك ' || fa.name, 'posted', 'YER', 1, v_monthly, v_monthly, v_monthly, v_monthly)
  RETURNING id INTO v_entry;
  INSERT INTO journal_lines (journal_entry_id, line_no, account_id, debit_base, credit_base, debit_foreign, credit_foreign, currency_code)
  VALUES (v_entry, 1, v_dep_acc, v_monthly, 0, v_monthly, 0, 'YER'),
         (v_entry, 2, v_acc_dep, 0, v_monthly, 0, v_monthly, 'YER');
  UPDATE fixed_assets SET accumulated_depreciation = accumulated_depreciation + v_monthly WHERE id = p_asset_id;
  RETURN v_entry;
END;
$$;
GRANT EXECUTE ON FUNCTION fn_generate_depreciation_journal(uuid, uuid) TO authenticated;
