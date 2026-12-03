import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/accounting/customer-statement")({
  component: CustomerStatementPage,
});

function CustomerStatementPage() {
  const [customerId, setCustomerId] = useState("");
  const [rows, setRows] = useState<any[]>([]);
  async function load() {
    const { data: invs } = await supabase
      .from("sales_invoices")
      .select("posted_at, number, total_yer")
      .eq("customer_id", customerId)
      .eq("status", "posted");
    const { data: vchs } = await supabase
      .from("vouchers")
      .select("posted_at, number, amount, kind")
      .eq("customer_id", customerId);
    const combined = [
      ...(invs ?? []).map((i: any) => ({
        date: i.posted_at,
        ref: "INV-" + i.number,
        debit: i.total_yer,
        credit: 0,
      })),
      ...(vchs ?? []).map((v: any) => ({
        date: v.posted_at,
        ref: "VCH-" + v.number,
        debit: 0,
        credit: v.amount,
      })),
    ].sort((a, b) => String(a.date).localeCompare(String(b.date)));
    let bal = 0;
    setRows(
      combined.map((r) => {
        bal += (r.debit || 0) - (r.credit || 0);
        return { ...r, balance: bal };
      }),
    );
  }
  return (
    <AppShell>
      <div className="p-4 space-y-4">
        <h1 className="text-xl font-bold">كشف حساب عميل</h1>
        <div className="flex gap-2">
          <Input
            placeholder="Customer ID"
            value={customerId}
            onChange={(e) => setCustomerId(e.target.value)}
          />
          <Button onClick={load}>عرض</Button>
        </div>
        <table className="w-full border">
          <thead>
            <tr>
              <th>التاريخ</th>
              <th>المرجع</th>
              <th>مدين</th>
              <th>دائن</th>
              <th>الرصيد</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i}>
                <td>{r.date}</td>
                <td>{r.ref}</td>
                <td>{r.debit}</td>
                <td>{r.credit}</td>
                <td>{r.balance}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </AppShell>
  );
}
