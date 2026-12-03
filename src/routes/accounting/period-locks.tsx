import { useState, useEffect } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { Badge } from "@/components/ui/badge";

export const Route = createFileRoute("/accounting/period-locks")({ component: PeriodLocksPage });

function PeriodLocksPage() {
  const [years, setYears] = useState<any[]>([]);
  const [periods, setPeriods] = useState<any[]>([]);
  const [selectedYear, setSelectedYear] = useState("");

  useEffect(() => {
    supabase
      .from("fiscal_years")
      .select("*")
      .order("start_date", { ascending: false })
      .then(({ data }) => setYears(data ?? []));
  }, []);

  useEffect(() => {
    if (selectedYear) {
      supabase
        .from("fiscal_periods")
        .select("*")
        .eq("fiscal_year_id", selectedYear)
        .order("period_number")
        .then(({ data }) => setPeriods(data ?? []));
    }
  }, [selectedYear]);

  async function toggle(period: any) {
    const newStatus = period.status === "open" ? "temporarily_closed" : "open";
    await supabase
      .from("fiscal_periods")
      .update({
        status: newStatus,
        closed_at: newStatus !== "open" ? new Date().toISOString() : null,
        closed_by: newStatus !== "open" ? (await supabase.auth.getUser()).data.user?.id : null,
      })
      .eq("id", period.id);
    setPeriods(periods.map((p) => (p.id === period.id ? { ...p, status: newStatus } : p)));
  }

  return (
    <AppShell>
      <div className="p-4 space-y-4">
        <h1 className="text-xl font-bold">قفل الفترات المحاسبية</h1>
        <div className="flex gap-2">
          <select
            value={selectedYear}
            onChange={(e) => setSelectedYear(e.target.value)}
            className="border rounded p-2"
          >
            <option value="">اختر سنة</option>
            {years.map((y) => (
              <option key={y.id} value={y.id}>
                {y.code} - {y.name}
              </option>
            ))}
          </select>
        </div>
        <table className="w-full border">
          <thead>
            <tr>
              <th>الفترة</th>
              <th>من</th>
              <th>إلى</th>
              <th>الحالة</th>
              <th>إجراء</th>
            </tr>
          </thead>
          <tbody>
            {periods.map((p) => (
              <tr key={p.id}>
                <td>{p.name}</td>
                <td>{p.start_date}</td>
                <td>{p.end_date}</td>
                <td>
                  <Badge variant={p.status === "open" ? "default" : "destructive"}>
                    {p.status}
                  </Badge>
                </td>
                <td>
                  <Button size="sm" variant="outline" onClick={() => toggle(p)}>
                    {p.status === "open" ? "قفل" : "فتح"}
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </AppShell>
  );
}
