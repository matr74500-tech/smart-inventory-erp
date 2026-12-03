import { useState, useEffect } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/AppShell";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/accounting/audit-log")({ component: AuditLogPage });

function AuditLogPage() {
  const [rows, setRows] = useState<any[]>([]);
  const [table, setTable] = useState("");
  const [recordId, setRecordId] = useState("");

  useEffect(() => {
    const q = supabase
      .from("audit_log")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(200);
    if (table) q = q.eq("table_name", table);
    if (recordId) q = q.eq("record_id", recordId);
    q.then(({ data }) => setRows(data ?? []));
  }, [table, recordId]);

  return (
    <AppShell>
      <div className="p-4 space-y-4">
        <h1 className="text-xl font-bold">سجل التدقيق</h1>
        <div className="flex gap-2">
          <div>
            <Label>الجدول</Label>
            <Input
              value={table}
              onChange={(e) => setTable(e.target.value)}
              placeholder="اسم الجدول"
            />
          </div>
          <div>
            <Label>معرف السجل</Label>
            <Input
              value={recordId}
              onChange={(e) => setRecordId(e.target.value)}
              placeholder="UUID"
            />
          </div>
        </div>
        <table className="w-full border text-sm">
          <thead>
            <tr>
              <th>الوقت</th>
              <th>المستخدم</th>
              <th>الإجراء</th>
              <th>الجدول</th>
              <th>السجل</th>
              <th>البيانات القديمة</th>
              <th>البيانات الجديدة</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i}>
                <td>{r.created_at}</td>
                <td>{r.actor_id}</td>
                <td>{r.action}</td>
                <td>{r.table_name}</td>
                <td>{r.record_id}</td>
                <td>
                  <pre className="max-w-xs overflow-auto">
                    {JSON.stringify(r.old_data, null, 2)}
                  </pre>
                </td>
                <td>
                  <pre className="max-w-xs overflow-auto">
                    {JSON.stringify(r.new_data, null, 2)}
                  </pre>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </AppShell>
  );
}
