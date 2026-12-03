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

export const Route = createFileRoute("/accounting/projects")({ component: ProjectsPage });

function ProjectsPage() {
  const [projects, setProjects] = useState<any[]>([]);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    code: "",
    name_ar: "",
    name_en: "",
    start_date: "",
    end_date: "",
  });
  const [editing, setEditing] = useState<any | null>(null);

  useEffect(() => {
    supabase
      .from("projects")
      .select("*")
      .order("code")
      .then(({ data }) => setProjects(data ?? []));
  }, []);

  async function save() {
    if (editing) await supabase.from("projects").update(form).eq("id", editing.id);
    else await supabase.from("projects").insert(form);
    setOpen(false);
    supabase
      .from("projects")
      .select("*")
      .order("code")
      .then(({ data }) => setProjects(data ?? []));
  }

  function edit(p: any) {
    setEditing(p);
    setForm({
      code: p.code,
      name_ar: p.name_ar,
      name_en: p.name_en,
      start_date: p.start_date || "",
      end_date: p.end_date || "",
    });
    setOpen(true);
  }

  async function del(id: string) {
    await supabase.from("projects").delete().eq("id", id);
    setProjects(projects.filter((p) => p.id !== id));
  }

  return (
    <AppShell>
      <div className="p-4 space-y-4">
        <div className="flex justify-between">
          <h1 className="text-xl font-bold">المشاريع</h1>
          <Button
            onClick={() => {
              setEditing(null);
              setForm({ code: "", name_ar: "", name_en: "", start_date: "", end_date: "" });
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
              <th>بداية</th>
              <th>نهاية</th>
              <th>نشط</th>
              <th>إجراءات</th>
            </tr>
          </thead>
          <tbody>
            {projects.map((p) => (
              <tr key={p.id}>
                <td>{p.code}</td>
                <td>{p.name_ar}</td>
                <td>{p.name_en}</td>
                <td>{p.start_date}</td>
                <td>{p.end_date}</td>
                <td>{p.is_active ? "نعم" : "لا"}</td>
                <td className="flex gap-1">
                  <Button size="sm" variant="outline" onClick={() => edit(p)}>
                    تعديل
                  </Button>
                  <Button size="sm" variant="destructive" onClick={() => del(p.id)}>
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
            <DialogTitle>{editing ? "تعديل" : "إضافة"} مشروع</DialogTitle>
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
            <Label>تاريخ البداية</Label>
            <Input
              type="date"
              value={form.start_date}
              onChange={(e) => setForm({ ...form, start_date: e.target.value })}
            />
            <Label>تاريخ النهاية</Label>
            <Input
              type="date"
              value={form.end_date}
              onChange={(e) => setForm({ ...form, end_date: e.target.value })}
            />
          </div>
          <DialogFooter>
            <Button onClick={save}>حفظ</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}
