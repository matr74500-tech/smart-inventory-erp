import { useState, useEffect } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export const Route = createFileRoute("/accounting/budget-vs-actual")({
  component: BudgetVsActualPage,
});

function BudgetVsActualPage() {
  const [years, setYears] = useState<any[]>([]);
  const [yearId, setYearId] = useState("");
  const [rows, setRows] = useState<any[]>([]);

  useEffect(() => {
    supabase
      .from("fiscal_years")
      .select("*")
      .order("start_date", { ascending: false })
      .then(({ data }) => setYears(data ?? []));
  }, []);

  useEffect(() => {
    if (!yearId) return;
    supabase
      .from("v_budget_vs_actual")
      .select("*")
      .eq("fiscal_year_id", yearId)
      .then(({ data }) => setRows(data ?? []));
  }, [yearId]);

  return (
    <AppShell>
      <div className="p-4 space-y-4">
        <h1 className="text-xl font-bold">الموازنة مقابل الفعلي</h1>
        <div className="flex gap-2">
          <Select value={yearId} onValueChange={setYearId}>
            <SelectTrigger className="w-64">
              <SelectValue placeholder="اختر السنة" />
            </SelectTrigger>
            <SelectContent>
              {years.map((y) => (
                <SelectItem key={y.id} value={y.id}>
                  {y.code} - {y.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <table className="w-full border text-sm">
          <thead>
            <tr>
              <th>الحساب</th>
              <th>الفترة</th>
              <th>الموازنة</th>
              <th>الفعلي</th>
              <th>الانحراف</th>
              <th>%</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i}>
                <td>
                  {r.code} {r.name_ar}
                </td>
                <td>{r.period_number ?? "سنوي"}</td>
                <td>{r.budget_amount}</td>
                <td>{r.actual_amount}</td>
                <td className={r.variance >= 0 ? "text-green-600" : "text-red-600"}>
                  {r.variance}
                </td>
                <td>
                  {r.budget_amount !== 0
                    ? ((r.variance / r.budget_amount) * 100).toFixed(1) + "%"
                    : "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </AppShell>
  );
}
