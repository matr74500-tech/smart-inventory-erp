CREATE TABLE IF NOT EXISTS account_mappings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  mapping_key text NOT NULL UNIQUE,
  account_id uuid NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO account_mappings (mapping_key, account_id)
SELECT m.key, a.id FROM (VALUES
  ('sales_revenue','4000'),
  ('accounts_receivable','1200'),
  ('cogs','5000'),
  ('inventory','1300')
) AS m(key, code)
JOIN accounts a ON a.code = m.code
ON CONFLICT (mapping_key) DO NOTHING;

CREATE OR REPLACE FUNCTION fn_generate_sales_journal(p_invoice_id uuid)
RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE
  inv public.sales_invoices;
  v_fy uuid; v_fp uuid;
  v_total numeric; v_cogs numeric;
  v_ar uuid; v_sales uuid; v_cogs_acc uuid; v_inv uuid;
  v_entry uuid;
BEGIN
  SELECT * INTO inv FROM public.sales_invoices WHERE id = p_invoice_id;
  IF inv.id IS NULL THEN RAISE EXCEPTION 'Invoice not found'; END IF;
  SELECT id INTO v_fy FROM fiscal_years WHERE is_current = true LIMIT 1;
  SELECT id INTO v_fp FROM fiscal_periods WHERE fiscal_year_id = v_fy AND status='open' AND inv.posted_at::date BETWEEN start_date AND end_date LIMIT 1;
  IF v_fp IS NULL THEN SELECT id INTO v_fp FROM fiscal_periods WHERE fiscal_year_id=v_fy AND status='open' ORDER BY start_date LIMIT 1; END IF;

  SELECT account_id INTO v_ar FROM account_mappings WHERE mapping_key='accounts_receivable';
  SELECT account_id INTO v_sales FROM account_mappings WHERE mapping_key='sales_revenue';
  SELECT account_id INTO v_cogs_acc FROM account_mappings WHERE mapping_key='cogs';
  SELECT account_id INTO v_inv FROM account_mappings WHERE mapping_key='inventory';

  v_total := coalesce(inv.total_yer,0);
  SELECT coalesce(sum(si.quantity * p.cost),0) INTO v_cogs
  FROM sales_items si JOIN products p ON p.id = si.product_id
  WHERE si.invoice_id = p_invoice_id;

  INSERT INTO journal_entries (fiscal_year_id, fiscal_period_id, entry_date, entry_type, source_type, source_id, source_number, description, status, currency_code, exchange_rate, total_debit_base, total_credit_base, total_debit_foreign, total_credit_foreign)
  VALUES (v_fy, v_fp, coalesce(inv.posted_at::date, current_date), 'sales', 'sales_invoice', inv.id, inv.number::text, 'قيد فاتورة بيع ' || coalesce(inv.number::text, inv.id::text), 'posted', inv.currency_code, coalesce(inv.exchange_rate_to_yer,1), v_total + v_cogs, v_total + v_cogs, v_total + v_cogs, v_total + v_cogs)
  RETURNING id INTO v_entry;

  INSERT INTO journal_lines (journal_entry_id, line_no, account_id, debit_base, credit_base, debit_foreign, credit_foreign, currency_code)
  VALUES
    (v_entry, 1, v_ar, v_total, 0, v_total, 0, inv.currency_code),
    (v_entry, 2, v_sales, 0, v_total, 0, v_total, inv.currency_code),
    (v_entry, 3, v_cogs_acc, v_cogs, 0, v_cogs, 0, inv.currency_code),
    (v_entry, 4, v_inv, 0, v_cogs, 0, v_cogs, inv.currency_code);

  RETURN v_entry;
END;
$$;

-- Modify post_sale_offline to call fn_generate_sales_journal
CREATE OR REPLACE FUNCTION public.post_sale_offline(_id uuid, _operation_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  inv public.sales_invoices;
  line record;
  available numeric;
  paid_in_yer numeric;
  due_yer numeric;
BEGIN
  IF NOT public.employee_can(auth.uid(), 'pages', 'sales')
    OR NOT public.employee_can(auth.uid(), 'actions', 'sales.post')
    OR NOT public.employee_can(auth.uid(), 'fields', 'quantity') THEN
    RAISE EXCEPTION 'غير مصرح بترحيل فاتورة البيع';
  END IF;

  SELECT * INTO inv
  FROM public.sales_invoices
  WHERE id = _id
  FOR UPDATE;

  IF inv.id IS NULL THEN
    RAISE EXCEPTION 'الفاتورة غير موجودة';
  END IF;

  IF inv.status = 'posted' THEN
    RETURN;
  END IF;

  IF inv.status <> 'draft' THEN
    RAISE EXCEPTION 'لا يمكن ترحيل الفاتورة بحالتها الحالية: %', inv.status;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.sales_items WHERE invoice_id = inv.id) THEN
    RAISE EXCEPTION 'الفاتورة فارغة';
  END IF;

  IF coalesce(inv.affects_drawer, false) AND EXISTS (
    SELECT 1
    FROM public.daily_cash_closings
    WHERE business_date = current_date
      AND currency_code = inv.currency_code
  ) THEN
    RAISE EXCEPTION 'تم إقفال الصندوق لهذه العملة اليوم';
  END IF;

  FOR line IN
    SELECT product_id, sum(quantity) AS quantity
    FROM public.sales_items
    WHERE invoice_id = inv.id
    GROUP BY product_id
    ORDER BY product_id
  LOOP
    SELECT quantity INTO available
    FROM public.stock
    WHERE product_id = line.product_id
      AND warehouse_id = inv.warehouse_id
    FOR UPDATE;

    IF coalesce(available, 0) < line.quantity THEN
      RAISE EXCEPTION 'الرصيد غير كافٍ للصنف %', line.product_id;
    END IF;

    UPDATE public.stock
    SET quantity = quantity - line.quantity,
        updated_at = now()
    WHERE product_id = line.product_id
      AND warehouse_id = inv.warehouse_id;

    INSERT INTO public.stock_movements (
      product_id, warehouse_id, kind, quantity, user_id, note
    )
    VALUES (
      line.product_id,
      inv.warehouse_id,
      'sale',
      -line.quantity,
      auth.uid(),
      'فاتورة بيع ' || coalesce(inv.number::text, inv.id::text)
        || CASE WHEN _operation_id IS NOT NULL THEN ' [op:' || _operation_id::text || ']' ELSE '' END
    );
  END LOOP;

  paid_in_yer := coalesce(inv.paid_amount, 0) * coalesce(inv.exchange_rate_to_yer, 1);
  due_yer := greatest(0, coalesce(inv.total_yer, 0) - paid_in_yer);

  IF inv.customer_id IS NOT NULL AND due_yer > 0 THEN
    UPDATE public.customers
    SET balance_yer = coalesce(balance_yer, 0) + due_yer,
        last_sale_at = now(),
        updated_at = now()
    WHERE id = inv.customer_id;
  ELSIF inv.customer_id IS NOT NULL THEN
    UPDATE public.customers
    SET last_sale_at = now(),
        updated_at = now()
    WHERE id = inv.customer_id;
  END IF;

  IF coalesce(inv.paid_amount, 0) > 0 AND coalesce(inv.affects_drawer, false) THEN
    INSERT INTO public.cash_transactions (
      source_type, source_id, currency_code, amount, rate_to_yer,
      payment_method, affects_drawer, created_by
    )
    VALUES (
      'sale',
      inv.id,
      inv.currency_code,
      inv.paid_amount,
      coalesce(inv.exchange_rate_to_yer, 1),
      inv.payment_method,
      true,
      auth.uid()
    );
  END IF;

  UPDATE public.sales_invoices
  SET status = 'posted',
      posted_at = now(),
      updated_at = now()
  WHERE id = inv.id;

  PERFORM fn_generate_sales_journal(inv.id);
END $$;

GRANT EXECUTE ON FUNCTION public.post_sale_offline(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.fn_generate_sales_journal(uuid) TO authenticated;
