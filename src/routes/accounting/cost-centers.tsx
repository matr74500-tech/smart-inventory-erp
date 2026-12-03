import { useState, useEffect } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";

export const Route = createFileRoute("/accounting/cost-centers")({ component: CostCentersPage });

function CostCentersPage() {
  const [centers, setCenters] = useState<any[]>([]);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ code: "", name_ar: "", name_en: "", parent_id: null });
  const [editing, setEditing] = useState<any | null>(null);

  useEffect(() => {
    supabase
      .from("cost_centers")
      .select("*")
      .order("code")
      .then(({ data }) => setCenters(data ?? []));
  }, []);

  async function save() {
    if (editing) {
      await supabase.from("cost_centers").update(form).eq("id", editing.id);
    } else {
      await supabase.from("cost_centers").insert(form);
    }
    setOpen(false);
    supabase
      .from("cost_centers")
      .select("*")
      .order("code")
      .then(({ data }) => setCenters(data ?? []));
  }

  function edit(c: any) {
    setEditing(c);
    setForm({ code: c.code, name_ar: c.name_ar, name_en: c.name_en, parent_id: c.parent_id });
    setOpen(true);
  }

  async function del(id: string) {
    await supabase.from("cost_centers").delete().eq("id", id);
    setCenters(centers.filter((c) => c.id !== id));
  }

  return (
    <AppShell>
      <div className="p-4 space-y-4">
        <div className="flex justify-between">
          <h1 className="text-xl font-bold">مراكز التكلفة</h1>
          <Button
            onClick={() => {
              setEditing(null);
              setForm({ code: "", name_ar: "", name_en: "", parent_id: null });
              setOpen(true);
            }}
          >
            إضافة
          </Button>
        </div>
        <table className="w-full border">
          <thead>
            <tr>
              <th>الكود</th>
              <th>الاسم (عربي)</th>
              <th>الاسم (إنجليزي)</th>
              <th>الأب</th>
              <th>نشط</th>
              <th>إجراءات</th>
            </tr>
          </thead>
          <tbody>
            {centers.map((c) => (
              <tr key={c.id}>
                <td>{c.code}</td>
                <td>{c.name_ar}</td>
                <td>{c.name_en}</td>
                <td>{centers.find((p) => p.id === c.parent_id)?.name_ar || "—"}</td>
                <td>{c.is_active ? "نعم" : "لا"}</td>
                <td className="flex gap-1">
                  <Button size="sm" variant="outline" onClick={() => edit(c)}>
                    تعديل
                  </Button>
                  <Button size="sm" variant="destructive" onClick={() => del(c.id)}>
                    حذف
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing ? "تعديل" : "إضافة"} مركز تكلفة</DialogTitle>
          </DialogHeader>
          <div className="space-y-2">
            <Label>الكود</Label>
            <Input value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} />
            <Label>الاسم عربي</Label>
            <Input
              value={form.name_ar}
              onChange={(e) => setForm({ ...form, name_ar: e.target.value })}
            />
            <Label>الاسم إنجليزي</Label>
            <Input
              value={form.name_en}
              onChange={(e) => setForm({ ...form, name_en: e.target.value })}
            />
            <Label>المركز الأب</Label>
            <select
              value={form.parent_id || ""}
              onChange={(e) => setForm({ ...form, parent_id: e.target.value || null })}
              className="border rounded p-2 w-full"
            >
              <option value="">—</option>
              {centers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name_ar}
                </option>
              ))}
            </select>
          </div>
          <DialogFooter>
            <Button onClick={save}>حفظ</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}
