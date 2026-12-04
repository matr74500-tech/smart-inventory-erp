import { useState, useEffect, useAsync } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useSearch } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";

interface GeneralLedgerEntry {
  id: string;
  account_code: string;
  debit: number;
  credit: number;
  currency_code: string;
  source_table: string;
  source_key: string;
  description: string;
  source_date: string;
  created_at: string;
}

export const Route = createFileRoute("/accounting/general-ledger")({
  component: GeneralLedgerPage,
});

export function GeneralLedgerPage() {
  const searchParams = useSearch({ strict: false });
  const page = Number(searchParams.page) || 1;
  const limit = 20;
  const offset = (page - 1) * limit;

  const { data, isLoading, error } = useAsync(
    async () => {
      const { data, error: supaError } = await supabase
        .from("general_ledger")
        .select("*", { count: "exact" })
        .order("source_date", { ascending: false })
        .range(offset, offset + limit - 1);

      if (supaError) throw supaError;
      return data as GeneralLedgerEntry[];
    },
    []
  );

  const entries: GeneralLedgerEntry[] = data || [];
  const total = data?.length || 0;

  // تحويل التواريخ لتنسيق عربي
  const formatDate = (dateStr: string) => {
    if (!dateStr) return "";
    const date = new Date(dateStr);
    return `${date.getDate()}/${date.getMonth() + 1}/${date.getFullYear()}`;
  };

  // فلترة محلية basada على البارامترات
  const filteredEntries = entries.filter((entry) => {
    const from = searchParams.get("from");
    const to = searchParams.get("to");
    const account = searchParams.get("account");

    if (from) {
      const entryDate = new Date(entry.source_date);
      const fromDate = new Date(from);
      if (entryDate < fromDate) return false;
    }
    if (to) {
      const entryDate = new Date(entry.source_date);
      const toDate = new Date(to);
      if (entryDate > toDate) return false;
    }
    if (account && entry.account_code !== account) return false;

    return true;
  });

  return (
    <AppShell>
      <div className="p-4">
        <h2 className="text-xl font-bold mb-4">السجل المحاسبي العام</h2>

        {isLoading && <p>جاري تحميل البيانات...</p>}

        {error && <p className="text-red-600">حدث خطأ: {error.message}</p>}

        {filteredEntries.length === 0 && (
          <p className="text-gray-600">
            لا توجد قيود تطابق معايير الفلترة
          </p>
        )}

        {/* ملفات الفلترة */}
        <div className="flex gap-4 mb-4">
          <div>
            <Label>من التاريخ</Label>
            <Input
              type="date"
              placeholder="YYYY-MM-DD"
              onChange={(e) => {
                const newParams = new URLSearchParams(searchParams.toString());
                newParams.set("from", e.target.value);
                // Navigation logic would go here
              }}
            />
          </div>
          <div>
            <Label>إلى التاريخ</Label>
            <Input
              type="date"
              placeholder="YYYY-MM-DD"
              onChange={(e) => {
                const newParams = new URLSearchParams(searchParams.toString());
                newParams.set("to", e.target.value);
                // Navigation logic would go here
              }}
            />
          </div>
          <div>
            <Label>كود الحساب</Label>
            <Input
              type="text"
              placeholder="e.g., 1000, 4000, 6000"
              onChange={(e) => {
                const newParams = new URLSearchParams(searchParams.toString());
                newParams.set("account", e.target.value);
                // Navigation logic would go here
              }}
            />
          </div>
        </div>

        {/* جدول القيود */}
        {filteredEntries.length > 0 && (
          <Table>
            <TableHead>
              <TableRow>
                <TableHead>التاريخ</TableHead>
                <TableHead>الوصف</TableHead>
                <TableHead>كود الحساب</TableHead>
                <TableHead className="text-right">الدائن (debit)</TableHead>
                <TableHead className="text-right">المدين (credit)</TableHead>
                <TableHead>العملة</TableHead>
                <TableHead>المصدر</TableHead>
                <TableHead>التفاصيل</TableHead>
              </TableRow>
            </TableHead>
            <TableBody>
              {filteredEntries.map((entry) => (
                <TableRow key={entry.id}>
                  <TableCell>{formatDate(entry.source_date)}</TableCell>
                  <TableCell>{entry.description}</TableCell>
                  <TableCell>{entry.account_code}</TableCell>
                  <TableCell className="text-right">
                    {entry.debit.toLocaleString()}
                  </TableCell>
                  <TableCell className="text-right">
                    {entry.credit.toLocaleString()}
                  </TableCell>
                  <TableCell>{entry.currency_code}</TableCell>
                  <TableCell>{entry.source_table}</TableCell>
                  <TableCell>
                    <Button
                      size="icon"
                      aria-label="View details"
                      className="h-4 w-4"
                    >
                      <Eye className="h-4 w-4" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}

        {/* ملخص totals */}
        {filteredEntries.length > 0 && (
          <div className="mt-4 p-3 border-t pt-4">
            <div className="flex justify-between">
              <span>إجمالي المدين (debit):</span>
              <span className="font-bold text-primary">
                {filteredEntries.reduce(
                  (sum, e) => sum + e.debit,
                  0
                ).toLocaleString()}
              </span>
            </div>
            <div className="flex justify-between">
              <span>إجمالي المدين (credit):</span>
              <span className="font-bold text-primary">
                {filteredEntries.reduce(
                  (sum, e) => sum + e.credit,
                  0
                ).toLocaleString()}
              </span>
            </div>
          </div>
        )}

        {/* pagination info */}
        {total > 0 && (
          <div className="mt-4">
            <span>
              {filteredEntries.length} من {total} قيد
            </span>
          </div>
        )}
      </div>
    </AppShell>
  );
}