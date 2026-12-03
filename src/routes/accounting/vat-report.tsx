import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/accounting/vat-report")({ component: VatReportPage });

function VatReportPage() {
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [out, setOut] = useState(0);
  const [inp, setInp] = useState(0);
  async function load() {
    const { data } = await supabase.from("v_trial_balance").select("*");
    setOut((data ?? []).find((r: any) => r.code === "2400")?.total_credit ?? 0);
    setInp((data ?? []).find((r: any) => r.code === "1400")?.total_debit ?? 0);
  }
  return (
    <AppShell>
      <div className="p-4 space-y-4">
        <h1 className="text-xl font-bold">تقرير الإقرار الضريبي</h1>
        <div className="flex gap-2">
          <div>
            <Label>من</Label>
            <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          </div>
          <div>
            <Label>إلى</Label>
            <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
          </div>
          <Button onClick={load}>عرض</Button>
        </div>
        <div>ضريبة المخرجات: {out}</div>
        <div>ضريبة المدخلات: {inp}</div>
        <div>الصافي المستحق: {out - inp}</div>
      </div>
    </AppShell>
  );
}
