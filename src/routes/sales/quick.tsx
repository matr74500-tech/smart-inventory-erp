import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { createFileRoute } from "@tanstack/react-router";
import {
  Search,
  ShoppingCart,
  Plus,
  Minus,
  Trash2,
  Printer,
  CheckCircle2,
  AlertTriangle,
  UserPlus,
  Contact,
  CreditCard,
  Wallet,
  RotateCcw,
  Save,
  Barcode,
  X,
  Zap,
} from "lucide-react";
import { toast } from "sonner";
import { AppShell } from "@/components/AppShell";
import { useInventory, type Product } from "@/hooks/use-inventory";
import { useAuth } from "@/lib/auth";
import { findByCode } from "@/lib/inventory-utils";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { enqueueRpc } from "@/lib/offline/rpc-queue";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/sales/quick")({
  head: () => ({
    meta: [
      { title: "بيع سريع | نظام المخزون الذكي" },
      { name: "description", content: "شاشة واحدة للبيع السريع - كاشير، باركود، دفع، طباعة" },
    ],
  }),
  component: QuickSalePage,
});

type CartItem = {
  id: string;
  product: Product;
  qty: number;
  price: number;
};

function QuickSalePage() {
  const { canAction } = useAuth();
  const { products: inventoryProducts } = useInventory();
  const [products, setProducts] = useState<Product[]>([]);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<"cash" | "card" | "credit">("cash");
  const [receivedAmount, setReceivedAmount] = useState(0);
  const [isPosting, setIsPosting] = useState(false);
  const [selectedWarehouse, setSelectedWarehouse] = useState<string>("");

  useEffect(() => {
    setProducts(inventoryProducts);
  }, [inventoryProducts]);

  useEffect(() => {
    
    supabase
      .from("warehouses")
      .select("id,name")
      .eq("is_active", true)
      .then(({ data }) => {
        if (data?.[0]) setSelectedWarehouse(data[0].id);
      });
  }, []);

  const totals = useMemo(() => {
    const subtotal = cart.reduce((s, i) => s + i.qty * i.price, 0);
    const tax = Math.round(subtotal * 0.15 * 100) / 100;
    const total = subtotal + tax;
    return { subtotal, tax, total };
  }, [cart]);

  const change = receivedAmount - totals.total;

  function addToCart(product: Product) {
    const stock =
      product.warehouse_id === selectedWarehouse ? (product.attributes?.stock ?? 0 as number) || 0 : 0;
    if (stock <= 0) {
      toast.error("غير متوفر");
      return;
    }
    const existing = cart.find((i) => i.product.id === product.id && i.price === product.price);
    if (existing) {
      if (existing.qty >= stock) {
        toast.error("كمية تتجاوز المخزون");
        return;
      }
      setCart((c) => c.map((i) => (i.id === existing.id ? { ...i, qty: i.qty + 1 } : i)));
    } else {
      setCart((c) => [...c, { id: crypto.randomUUID(), product, qty: 1, price: product.price }]);
    }
    toast.success(`${product.name} × 1`);
  }

  function updateQty(id: string, delta: number) {
    setCart((c) =>
      c.map((item) => {
        if (item.id !== id) return item;
        const newQty = Math.max(1, item.qty + delta);
        const stock =
          item.product.warehouse_id === item.product.warehouse_id
            ? (item.product.attributes?.stock as number) || 0
            : 0;
        if (newQty > stock) {
          toast.error("يتجاوز المخزون");
          return item;
        }
        return { ...item, qty: newQty };
      }),
    );
  }

  function removeItem(id: string) {
    setCart((c) => c.filter((i) => i.id !== id));
  }

  function clearAll() {
    if (cart.length && confirm("مسح السلة؟")) {
      setCart([]);
      setReceivedAmount(0);
    }
  }

  async function postSale() {
    if (cart.length === 0) {
      toast.error("السلة فارغة");
      return;
    }
    if (!selectedWarehouse) {
      toast.error("اختر مستودع");
      return;
    }
    if (paymentMethod !== "credit" && receivedAmount < totals.total) {
      toast.error("المبلغ المستلم أقل من الإجمالي");
      return;
    }

    setIsPosting(true);
    try {
      const invoiceNumber = Date.now().toString().slice(-8);
      const { error: invError } = await supabase.from("sales_invoices").insert({
        number: parseInt(invoiceNumber),
        customer_id: null,
        customer_name: "نقدي سريع",
        warehouse_id: selectedWarehouse,
        currency_code: "YER",
        exchange_rate_to_yer: 1,
        subtotal_yer: totals.subtotal,
        discount_yer: 0,
        tax_yer: totals.tax,
        total_yer: totals.total,
        paid_amount: paymentMethod === "credit" ? 0 : totals.total,
        payment_method: paymentMethod,
        affects_drawer: paymentMethod !== "credit",
        status: "draft",
        notes: `بيع سريع - ${paymentMethod}`,
      });
      if (invError) throw invError;

      const { data: invoice } = await supabase
        .from("sales_invoices")
        .select("id")
        .eq("number", parseInt(invoiceNumber))
        .single();
      if (!invoice) throw new Error("فشل إنشاء الفاتورة");

      const items = cart.map((item, idx) => ({
        invoice_id: invoice.id,
        product_id: item.product.id,
        quantity: item.qty,
        unit_price_yer: item.price,
        price_tier: "retail",
        total_yer: item.price * item.qty,
      }));
      await supabase.from("sales_items").insert(items);
      await enqueueRpc("post_sale_offline", [invoice.id, crypto.randomUUID()]);

      
      printQuickReceipt(invoice.id, invoiceNumber);
      toast.success(`تم البيع السريع #${invoiceNumber}`);
      setCart([]);
      setReceivedAmount(0);
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setIsPosting(false);
    }
  }

  function printQuickReceipt(invId: string, num: string) {
    const win = window.open("", "_blank", "width=320,height=500");
    if (!win) return;
    win.document.write(`
      <html dir="rtl"><head><meta charset="UTF-8"><style>
        body{font-family:monospace;font-size:11px;padding:8px;margin:0}
        .c{text-align:center}.b{font-weight:bold}
        .l{display:flex;justify-content:space-between;margin:2px 0}
        hr{border:none;border-top:1px dashed #000;margin:4px 0}
      </style></head><body>
        <div class="c b">فاتورة سريعة #${num}</div>
        <div class="c">${new Date().toLocaleString("ar-SA")}</div>
        <hr>
        ${cart.map((i) => `<div class="l">${i.product.name} x${i.qty}<span>${(i.price * i.qty).toFixed(2)}</span></div>`).join("")}
        <hr>
        <div class="l">المجموع<span>${totals.subtotal.toFixed(2)}</span></div>
        <div class="l">ضريبة 15%<span>${totals.tax.toFixed(2)}</span></div>
        <div class="l b">الإجمالي<span>${totals.total.toFixed(2)}</span></div>
        <div class="l">${paymentMethod === "cash" ? "نقدي" : paymentMethod}<span>${paymentMethod === "credit" ? "0" : totals.total.toFixed(2)}</span></div>
        ${paymentMethod === "cash" ? `<div class="l">المستلم<span>${receivedAmount.toFixed(2)}</span></div><div class="l b">الباقي<span>${change.toFixed(2)}</span></div>` : ""}
        <hr><div class="c">شكراً</div>
        <script>window.onload=()=>{window.print();setTimeout(()=>window.close(),500)}</script>
      </body></html>
    `);
    win.document.close();
  }

  function handleBarcode(e: React.KeyboardEvent) {
    
    if (e.key === "Enter") {
      const code = e.currentTarget.value.trim();
      if (!code) return;
      const product = findByCode(products, code);
      if (product) addToCart(product);
      else toast.error("غير موجود");
      e.currentTarget.value = "";
    }
  }

  return (
    <AppShell>
      <div className="h-full flex flex-col">
        <header className="sticky top-0 z-10 bg-card border-b p-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Zap className="h-6 w-6 text-yellow-500" />
            <h1 className="font-bold text-xl">بيع سريع</h1>
          </div>
          <div className="flex items-center gap-2">
            <Select value={selectedWarehouse} onValueChange={setSelectedWarehouse} className="w-48">
              <SelectTrigger>
                <SelectValue placeholder="مستودع" />
              </SelectTrigger>
              <SelectContent>{/* populated by effect */}</SelectContent>
            </Select>
          </div>
        </header>

        <main className="flex-1 flex overflow-hidden">
          {/* Left: Search + Cart */}
          <div className="w-full md:w-2/3 border-r flex flex-col">
            <div className="p-3 border-b flex gap-2">
              <div className="flex-1 relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="بحث اسم/كود/باركود..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-10"
                />
              </div>
              <div className="relative w-48">
                <Barcode className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input placeholder="مسح باركود..." onKeyDown={handleBarcode} className="pl-10" />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-3">
              {cart.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-full text-muted-foreground">
                  <ShoppingCart className="h-16 w-16 mb-4 opacity-30" />
                  <p className="text-lg">سلة فارغة</p>
                  <p className="text-sm">ابحث أو امسح باركود</p>
                </div>
              ) : (
                <div className="space-y-2">
                  {cart.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center gap-2 p-2 bg-card border rounded"
                    >
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => updateQty(item.id, -1)}
                        className="h-8 w-8"
                      >
                        <Minus className="h-4 w-4" />
                      </Button>
                      <span className="w-10 text-center font-bold">{item.qty}</span>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => updateQty(item.id, 1)}
                        className="h-8 w-8"
                      >
                        <Plus className="h-4 w-4" />
                      </Button>
                      <div className="flex-1 min-w-0">
                        <div className="font-medium truncate">{item.product.name}</div>
                        <div className="text-sm text-muted-foreground">
                          {item.price.toFixed(2)} ر.ي
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="font-bold">{(item.price * item.qty).toFixed(2)}</div>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => removeItem(item.id)}
                          className="h-6 w-6 text-red-600"
                        >
                          <X className="h-3 w-3" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Right: Totals + Payment (Sticky) */}
          <div className="md:w-1/3 flex flex-col min-w-0">
            <div className="p-3 border-b sticky top-0 bg-card/95 backdrop-blur z-10">
              <div className="space-y-2">
                <div className="flex justify-between">
                  <span>المجموع</span>
                  <span>{totals.subtotal.toFixed(2)}</span>
                </div>
                <div className="flex justify-between">
                  <span>ضريبة 15%</span>
                  <span>{totals.tax.toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-xl font-bold border-t pt-2">
                  <span>الإجمالي</span>
                  <span>{totals.total.toFixed(2)}</span>
                </div>
              </div>
            </div>

            <div className="flex-1 p-3 space-y-3 overflow-y-auto">
              <Label>طريقة الدفع</Label>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { id: "cash", name: "نقدي", icon: Wallet, color: "bg-green-600" },
                  { id: "card", name: "بطاقة", icon: CreditCard, color: "bg-blue-600" },
                  { id: "credit", name: "آجل", icon: RotateCcw, color: "bg-orange-600" },
                ].map((m) => (
                  <Button
                    key={m.id}
                    variant={paymentMethod === m.id ? "default" : "outline"}
                    className={cn(
                      "h-14 flex flex-col items-center gap-1",
                      paymentMethod === m.id && m.color,
                    )}
                    onClick={() => setPaymentMethod(m.id as any)}
                  >
                    <m.icon className="h-6 w-6" />
                    <span className="text-sm">{m.name}</span>
                  </Button>
                ))}
              </div>

              {paymentMethod !== "credit" && (
                <div className="space-y-2">
                  <Label>المبلغ المستلم</Label>
                  <Input
                    type="number"
                    step="0.1"
                    value={receivedAmount}
                    onChange={(e) => setReceivedAmount(Number(e.target.value) || 0)}
                    className="text-2xl text-center font-bold"
                    placeholder="0.00"
                    autoFocus
                  />
                  <div
                    className={cn(
                      "text-center text-lg font-bold",
                      change >= 0 ? "text-green-600" : "text-red-600",
                    )}
                  >
                    الباقي: {change.toFixed(2)}
                  </div>
                </div>
              )}

              <Button
                className="w-full h-14 text-lg font-bold"
                onClick={postSale}
                disabled={
                  isPosting ||
                  cart.length === 0 ||
                  (paymentMethod !== "credit" && receivedAmount < totals.total)
                }
                style={{ background: paymentMethod === "credit" ? "#ea580c" : "#22c55e" }}
              >
                {isPosting ? "جاري..." : paymentMethod === "credit" ? "بيع آجل" : "إتمام البيع"}
              </Button>

              <Button
                variant="outline"
                className="w-full"
                onClick={clearAll}
                disabled={cart.length === 0}
              >
                <Trash2 className="h-4 w-4 mr-1" /> مسح الكل
              </Button>
            </div>
          </div>
        </main>
      </div>
    </AppShell>
  );
}
