import { useState, useEffect } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/accounting/fx-revaluation")({
  component: FxRevaluationPage,
});

function FxRevaluationPage() {
  const [currencies, setCurrencies] = useState<any[]>([]);
  const [rates, setRates] = useState<Record<string, string>>({});
  const [results, setResults] = useState<any[]>([]);

  useEffect(() => {
    supabase
      .from("currencies")
      .select("*")
      .then(({ data }) => setCurrencies(data ?? []));
  }, []);

  async function revalue() {
    const { data: balances } = await supabase.from("v_trial_balance").select("*");
    const { data: journalBalances } = await supabase
      .from("journal_lines")
      .select("account_id, debit_base, credit_base, debit_foreign, credit_foreign, currency_code");
    const out: any[] = [];
    for (const cur of currencies) {
      if (cur.code === "YER") continue;
      const rate = Number(rates[cur.code] || 1);
      for (const bal of balances ?? []) {
        const lines = (journalBalances ?? []).filter(
          (l) => l.currency_code === cur.code && l.account_id === bal.account_id,
        );
        const foreignBal = lines.reduce(
          (s, l) => s + (l.debit_foreign || 0) - (l.credit_foreign || 0),
          0,
        );
        const newBase = foreignBal * rate;
        const diff = newBase - bal.net_balance;
        if (Math.abs(diff) > 0.01)
          out.push({
            account_id: bal.account_id,
            code: bal.code,
            currency: cur.code,
            old_rate: 1,
            new_rate: rate,
            diff,
          });
      }
    }
    setResults(out);
  }

  async function post() {
    if (!results.length) return;
    const { data: fy } = await supabase
      .from("fiscal_years")
      .select("id")
      .eq("is_current", true)
      .single();
    const { data: fp } = await supabase
      .from("fiscal_periods")
      .select("id")
      .eq("fiscal_year_id", fy?.id)
      .eq("status", "open")
      .single();
    const entry = await supabase
      .from("journal_entries")
      .insert({
        fiscal_year_id: fy.id,
        fiscal_period_id: fp.id,
        entry_date: new Date().toISOString().slice(0, 10),
        entry_type: "fx_revaluation",
        description: "إعادة تقييم العملات",
        status: "posted",
        currency_code: "YER",
        exchange_rate: 1,
        total_debit_base: results.filter((r) => r.diff > 0).reduce((s, r) => s + r.diff, 0),
        total_credit_base: results.filter((r) => r.diff < 0).reduce((s, r) => s - r.diff, 0),
        total_debit_foreign: 0,
        total_credit_foreign: 0,
      })
      .select()
      .single();
    if (entry.data) {
      for (const r of results) {
        await supabase.from("journal_lines").insert({
          journal_entry_id: entry.data.id,
          line_no: 1,
          account_id: r.account_id,
          debit_base: r.diff > 0 ? r.diff : 0,
          credit_base: r.diff < 0 ? -r.diff : 0,
          currency_code: r.currency,
        });
      }
    }
    setResults([]);
  }

  return (
    <AppShell>
      <div className="p-4 space-y-4">
        <h1 className="text-xl font-bold">إعادة تقييم العملات</h1>
        <div className="flex gap-2 flex-wrap">
          {currencies
            .filter((c) => c.code !== "YER")
            .map((c) => (
              <div key={c.code} className="w-48">
                <Label>{c.code}</Label>
                <Input
                  type="number"
                  step="0.0001"
                  value={rates[c.code] || ""}
                  onChange={(e) => setRates({ ...rates, [c.code]: e.target.value })}
                  placeholder="سعر جديد"
                />
              </div>
            ))}
          <Button onClick={revalue} className="mt-6">
            حساب الفروقات
          </Button>
          <Button onClick={post} variant="destructive" className="mt-6" disabled={!results.length}>
            ترحيل قيود إعادة التقييم
          </Button>
        </div>
        {results.length > 0 && (
          <table className="w-full border text-sm">
            <thead>
              <tr>
                <th>الحساب</th>
                <th>العملة</th>
                <th>السعر القديم</th>
                <th>السعر الجديد</th>
                <th>الفرق (قاعدة)</th>
              </tr>
            </thead>
            <tbody>
              {results.map((r, i) => (
                <tr key={i}>
                  <td>{r.code}</td>
                  <td>{r.currency}</td>
                  <td>{r.old_rate}</td>
                  <td>{r.new_rate}</td>
                  <td>{r.diff}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </AppShell>
  );
}
