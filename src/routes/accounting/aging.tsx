import { useState, useEffect } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/AppShell";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/accounting/aging")({ component: AgingPage });

function AgingPage() {
  const [rows, setRows] = useState<any[]>([]);
  useEffect(() => {
    supabase.from("sales_invoices").select("customer_id, total_yer, posted_at, customers(name)").eq("status","posted").then(({ data }) => {
      const now = Date.now();
      const map: Record<string, any> = {};
      (data ?? []).forEach((inv: any) => {
        const key = inv.customer_id ?? "unknown";
        if (!map[key]) map[key] = { name: inv.customers?.name ?? key, b0:0,b1:0,b2:0,b3:0 };
        const days = Math.floor((now - new Date(inv.posted_at).getTime())/86400000);
        const amt = inv.total_yer || 0;
        if (days <= 0) map[key].b0 += amt;
        else if (days <= 30) map[key].b1 += amt;
        else if (days <= 60) map[key].b2 += amt;
        else map[key].b3 += amt;
      });
      setRows(Object.values(map));
    });
  }, []);
  return (
    <AppShell>
      <div className="p-4">
        <h1 className="text-xl font-bold mb-4">أعمار الديون</h1>
        <table className="w-full border">
          <thead><tr><th>العميل</th><th>غير مستحق</th><th>1-30</th><th>31-60</th><th>90+</th></tr></thead>
          <tbody>{rows.map((r,i)=><tr key={i}><td>{r.name}</td><td>{r.b0}</td><td>{r.b1}</td><td>{r.b2}</td><td>{r.b3}</td></tr>)}</tbody>
        </table>
      </div>
    </AppShell>
  );
}
