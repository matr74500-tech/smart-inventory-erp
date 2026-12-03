import { useState, useEffect } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/AppShell";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/accounting/trial-balance")({ component: TrialBalancePage });

function TrialBalancePage() {
  const [rows, setRows] = useState<any[]>([]);
  useEffect(() => {
    supabase
      .from("v_trial_balance")
      .select("*")
      .order("code")
      .then(({ data }) => setRows(data ?? []));
  }, []);
  const td = rows.reduce((s, r) => s + (r.total_debit || 0), 0);
  const tc = rows.reduce((s, r) => s + (r.total_credit || 0), 0);
  return (
    <AppShell>
      <div className="p-4">
        <h1 className="text-xl font-bold mb-4">ميزان المراجعة</h1>
        <table className="w-full border">
          <thead>
            <tr>
              <th>الكود</th>
              <th>الحساب</th>
              <th>مدين</th>
              <th>دائن</th>
              <th>الرصيد</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.account_id}>
                <td>{r.code}</td>
                <td>{r.name_ar}</td>
                <td>{r.total_debit}</td>
                <td>{r.total_credit}</td>
                <td>{r.net_balance}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td colSpan={2}>الإجمالي</td>
              <td>{td}</td>
              <td>{tc}</td>
              <td>{td - tc}</td>
            </tr>
          </tfoot>
        </table>
      </div>
    </AppShell>
  );
}
