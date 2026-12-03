import { useState, useEffect } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/accounting/income-statement")({
  component: IncomeStatementPage,
});

function IncomeStatementPage() {
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [revenue, setRevenue] = useState<any[]>([]);
  const [expenses, setExpenses] = useState<any[]>([]);

  useEffect(() => {
    if (!to) return;
    supabase.rpc("get_balances_at_date", { p_date: to }).then(({ data }) => {
      setRevenue((data ?? []).filter((r: any) => r.account_type === "revenue"));
      setExpenses((data ?? []).filter((r: any) => r.account_type === "expense"));
    });
  }, [to]);

  const sum = (arr: any[]) => arr.reduce((s, r) => s + (r.amount || 0), 0);
  const net = sum(revenue) - sum(expenses);

  return (
    <AppShell>
      <div className="p-4 space-y-4">
        <h1 className="text-xl font-bold">قائمة الدخل</h1>
        <div className="flex gap-2">
          <div>
            <Label>من</Label>
            <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          </div>
          <div>
            <Label>إلى</Label>
            <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
          </div>
        </div>
        <div className="border p-4">
          <h3 className="font-bold mb-2">الإيرادات</h3>
          {revenue.map((r) => (
            <div key={r.id} className="flex justify-between">
              <span>
                {r.code} {r.name_ar}
              </span>
              <span>{r.amount}</span>
            </div>
          ))}
          <div className="border-t pt-2 font-bold flex justify-between">
            <span>إجمالي الإيرادات</span>
            <span>{sum(revenue)}</span>
          </div>
        </div>
        <div className="border p-4">
          <h3 className="font-bold mb-2">المصروفات</h3>
          {expenses.map((e) => (
            <div key={e.id} className="flex justify-between">
              <span>
                {e.code} {e.name_ar}
              </span>
              <span>{e.amount}</span>
            </div>
          ))}
          <div className="border-t pt-2 font-bold flex justify-between">
            <span>إجمالي المصروفات</span>
            <span>{sum(expenses)}</span>
          </div>
        </div>
        <div className="font-bold text-lg border-t pt-2 flex justify-between">
          <span>صافي الربح / الخسارة</span>
          <span className={net >= 0 ? "text-green-600" : "text-red-600"}>{net}</span>
        </div>
      </div>
    </AppShell>
  );
}
