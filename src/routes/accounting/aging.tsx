import { useState, useEffect } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/AppShell";
import { supabase } from "@/integrations/supabase/client";

export type InvoiceRow = {
  customer_id: string | null;
  total_yer: number;
  posted_at: string;
  customer_name: string;
};

export const Route = createFileRoute("/accounting/aging")({ component: AgingPage });

function AgingPage() {
  const [aging, setAging] = useState<
    Map<string, { name: string; b0: number; b1: number; b2: number; b3: number }>
  >(new Map());
  useEffect(() => {
    supabase
      .from("sales_invoices")
      .select("customer_id, total_yer, posted_at, customers(name)")
      .eq("status", "posted")
      .then(({ data }) => {
        const now = Date.now();
        const map = new Map<
          string,
          { name: string; b0: number; b1: number; b2: number; b3: number }
        >();
        (data ?? []).forEach((inv) => {
          const key = inv.customer_id ?? "unknown";
          if (!map.has(key))
            map.set(key, { name: inv.customers?.name ?? key, b0: 0, b1: 0, b2: 0, b3: 0 });
          const posted = inv.posted_at ?? "";
          const days = Math.floor((now - new Date(posted).getTime()) / 86400000);
          const amt = inv.total_yer || 0;
          if (days <= 0) map.get(key)!.b0 += amt;
          else if (days <= 30) map.get(key)!.b1 += amt;
          else if (days <= 60) map.get(key)!.b2 += amt;
          else map.get(key)!.b3 += amt;
        });
        setAging(map);
      });
  }, []);
  return (
    <AppShell title="أعمار الديون">
      <div className="p-4">
        <h1 className="text-xl font-bold mb-4">أعمار الديون</h1>
        <table className="w-full border">
          <thead>
            <tr>
              <th>العميل</th>
              <th>غير مستحق</th>
              <th>1-30</th>
              <th>31-60</th>
              <th>90+</th>
            </tr>
          </thead>
          <tbody>
            {Array.from(aging.entries()).map(([customer_id, data]) => (
              <tr key={customer_id}>
                <td>{data.name}</td>
                <td>{data.b0}</td>
                <td>{data.b1}</td>
                <td>{data.b2}</td>
                <td>{data.b3}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </AppShell>
  );
}
