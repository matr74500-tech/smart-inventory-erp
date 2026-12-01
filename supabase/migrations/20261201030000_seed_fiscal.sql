INSERT INTO fiscal_years (code, name, start_date, end_date, status, is_current)
SELECT 'FY2026','Fiscal Year 2026','2026-01-01','2026-12-31','open',true
WHERE NOT EXISTS (SELECT 1 FROM fiscal_years);

INSERT INTO fiscal_periods (fiscal_year_id, period_number, name, start_date, end_date, status)
SELECT fy.id, m.n, to_char(make_date(2026, m.n, 1), 'Month'), make_date(2026, m.n, 1), (make_date(2026, m.n, 1) + interval '1 month' - interval '1 day')::date, 'open'
FROM fiscal_years fy CROSS JOIN generate_series(1,12) AS m(n)
WHERE fy.is_current = true
  AND NOT EXISTS (SELECT 1 FROM fiscal_periods WHERE fiscal_year_id = fy.id);
