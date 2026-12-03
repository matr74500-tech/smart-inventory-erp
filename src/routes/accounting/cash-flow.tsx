import { useState, useEffect } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/accounting/cash-flow")({ component: CashFlowPage });

function CashFlowPage() {
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [rows, setRows] = useState<any[]>([]);

  useEffect(() => {
    if (!from || !to) return;
    supabase
      .from("journal_lines")
      .select(
        "debit_base, credit_base, journal_entries(entry_date, entry_type), accounts!inner(code, name_ar)",
      )
      .gte("journal_entries.entry_date", from)
      .lte("journal_entries.entry_date", to)
      .eq("journal_entries.status", "posted")
      .in("accounts.code", ["1000", "1100"])
      .then(({ data }) => {
        const byType: Record<string, { in: number; out: number }> = {};
        (data ?? []).forEach((l: any) => {
          const amt = (l.debit_base || 0) - (l.credit_base || 0);
          const type = l.journal_entries.entry_type;
          if (!byType[type]) byType[type] = { in: 0, out: 0 };
          if (amt > 0) byType[type].in += amt;
          else byType[type].out += -amt;
        });
        setRows(
          Object.entries(byType).map(([type, v]) => ({
            type,
            inflows: v.in,
            outflows: v.out,
            net: v.in - v.out,
          })),
        );
      });
  }, [from, to]);

  return (
    <AppShell>
      <div className="p-4 space-y-4">
        <h1 className="text-xl font-bold">قائمة التدفقات النقدية</h1>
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
        <table className="w-full border">
          <thead>
            <tr>
              <th>النوع</th>
              <th>تدفقات داخلة</th>
              <th>تدفقات خارجة</th>
              <th>صافي</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i}>
                <td>{r.type}</td>
                <td>{r.inflows}</td>
                <td>{r.outflows}</td>
                <td>{r.net}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td className="font-bold">الإجمالي</td>
              <td className="font-bold">{rows.reduce((s, r) => s + r.inflows, 0)}</td>
              <td className="font-bold">{rows.reduce((s, r) => s + r.outflows, 0)}</td>
              <td className="font-bold">{rows.reduce((s, r) => s + r.net, 0)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
    </AppShell>
  );
}
