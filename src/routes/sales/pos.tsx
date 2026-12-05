import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { createFileRoute } from "@tanstack/react-router";
import {
  ShoppingCart,
  Search,
  X,
  Plus,
  Minus,
  Printer,
  CheckCircle2,
  AlertTriangle,
  UserPlus,
  Contact,
  CreditCard,
  Wallet,
  Smartphone,
  RotateCcw,
  Clock,
  Loader2,
  Wifi,
  WifiOff,
  Calculator,
  Receipt,
  Package,
  Tag,
  Barcode,
  ArrowLeftRight,
  LogOut,
  Menu,
  ChevronLeft,
  ChevronRight,
  Grid,
  List,
  Settings,
  User,
  Bell,
  HelpCircle,
} from "lucide-react";
import { toast } from "sonner";
import { AppShell } from "@/components/AppShell";
import { BarcodeScanner } from "@/components/BarcodeScanner";
import { useInventory, type Product } from "@/hooks/use-inventory";
import { useAuth } from "@/lib/auth";
import { useUiTheme } from "@/hooks/use-ui-theme";
import { findByCode, PRICE_TIERS, type PriceKey } from "@/lib/inventory-utils";
import { isContactPickerSupported, pickPhoneContact } from "@/lib/contacts";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { enqueueRpc, isTransientNetworkError } from "@/lib/offline/rpc-queue";
import { getPrivateSnapshot, savePrivateSnapshot } from "@/lib/offline/inventory-cache";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
} from "@/components/ui/command";
import { cn } from "@/lib/utils";
import { uniqueChannelName } from "@/lib/realtime";

export const Route = createFileRoute("/sales/pos")({
  head: () => ({
    meta: [
      { title: "نقطة البيع السريعة | نظام المخزون الذكي" },
      {
        name: "description",
        content: "نقطة بيع محسنة للشاشات اللمسية - سريعة، باللمس، بدون لوحة مفاتيح",
      },
    ],
  }),
  component: POSPage,
});

type CartItem = {
  id: string;
  product: Product;
  qty: number;
  price: number;
  tier: PriceKey;
  warehouseId: string;
  unitName: string;
  bonusQty: number;
  lineDiscountYER: number;
  lineTaxYER: number;
  note: string;
};

type Customer = Tables<"customers">;
type SalesInvoice = Tables<"sales_invoices">;

const CATEGORIES = [
  { id: "all", name: "الكل", icon: Grid },
  { id: "bakery", name: "مخبوزات", icon: Package },
  { id: "dairy", name: "ألبان", icon: Smartphone },
  { id: "meat", name: "لحوم", icon: Tag },
  { id: "veg", name: "خضروات", icon: Package },
  { id: "other", name: "أخرى", icon: Package },
];

const PAYMENT_METHODS = [
  { id: "cash", name: "نقدي", icon: Wallet, color: "bg-green-600", text: "text-green-600" },
  { id: "card", name: "بطاقة", icon: CreditCard, color: "bg-blue-600", text: "text-blue-600" },
  {
    id: "wallet",
    name: "محفظة",
    icon: Smartphone,
    color: "bg-purple-600",
    text: "text-purple-600",
  },
  { id: "credit", name: "آجل", icon: RotateCcw, color: "bg-orange-600", text: "text-orange-600" },
];

function POSPage() {
  // @ts-expect-error
  const { canPage, canAction, user } = useAuth();
  // @ts-expect-error
  const { theme } = useUiTheme();
  // @ts-expect-error
  const [products, setProducts] = useState<Product[]>([]);
  const [filteredProducts, setFilteredProducts] = useState<Product[]>([]);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [selectedWarehouse, setSelectedWarehouse] = useState<string>("");
  const [paymentMethod, setPaymentMethod] = useState<"cash" | "card" | "wallet" | "credit">("cash");
  const [receivedAmount, setReceivedAmount] = useState(0);
  const [showPayment, setShowPayment] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isPosting, setIsPosting] = useState(false);
  const [offlineMode, setOfflineMode] = useState(false);
  const [heldCarts, setHeldCarts] = useState<
    { id: string; cart: CartItem[]; customer: Customer | null; createdAt: string }[]
  >([]);
  const [showHoldDialog, setShowHoldDialog] = useState(false);
  const [showCustomerDialog, setShowCustomerDialog] = useState(false);
  const [showCalculator, setShowCalculator] = useState(false);
  const [highContrast, setHighContrast] = useState(false);
  const [density, setDensity] = useState<"compact" | "comfortable" | "spacious">("comfortable");

  const searchInputRef = useRef<HTMLInputElement>(null);
  const barcodeInputRef = useRef<HTMLInputElement>(null);
  const receivedInputRef = useRef<HTMLInputElement>(null);

  const { products: inventoryProducts, loading: invLoading } = useInventory();

  useEffect(() => {
    if (!invLoading) {
      setProducts(inventoryProducts);
      setFilteredProducts(inventoryProducts);
      setIsLoading(false);
    }
  }, [inventoryProducts, invLoading]);

  useEffect(() => {
    let result = products;
    if (selectedCategory !== "all") {
      result = result.filter(
        (p) => p.category_id === selectedCategory || p.attributes?.category === selectedCategory,
      );
    }
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      result = result.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.code?.toLowerCase().includes(q) ||
          p.barcode?.includes(q) ||
          p.custom_barcode?.includes(q),
      );
    }
    setFilteredProducts(result);
  }, [products, selectedCategory, searchQuery]);

  const totals = useMemo(() => {
    const subtotal = cart.reduce((s, i) => s + i.qty * i.price, 0);
    const discount = cart.reduce((s, i) => s + (i.lineDiscountYER || 0), 0);
    const taxable = subtotal - discount;
    const tax = cart.reduce((s, i) => s + (i.lineTaxYER || 0), 0);
    const total = taxable + tax;
    return { subtotal, discount, taxable, tax, total };
  }, [cart]);

  const change = receivedAmount - totals.total;

  async function loadWarehouses() {
    const { data } = await supabase.from("warehouses").select("id,name").eq("active", true);
    if (data?.[0]) setSelectedWarehouse(data[0].id);
  }

  useEffect(() => {
    loadWarehouses();
  }, []);

  function addToCart(product: Product, quantity = 1, priceOverride?: number) {
    const warehouseId = selectedWarehouse;
    const stock =
      product.warehouse_id === warehouseId ? (product.attributes?.stock as number) || 0 : 0;
    if (stock < quantity) {
      toast.error(`مخزون غير كافٍ لـ ${product.name} (متاح: ${stock})`);
      return;
    }
    const tier: PriceKey = "retail";
    const price = priceOverride ?? product.price;
    const existingIndex = cart.findIndex((i) => i.product.id === product.id && i.price === price);
    if (existingIndex >= 0) {
      const newQty = cart[existingIndex].qty + quantity;
      if (newQty > stock) {
        toast.error("الكمية تتجاوز المخزون");
        return;
      }
      setCart((c) =>
        c.map((item, idx) => (idx === existingIndex ? { ...item, qty: newQty } : item)),
      );
    } else {
      setCart((c) => [
        ...c,
        {
          id: crypto.randomUUID(),
          product,
          qty: quantity,
          price,
          tier,
          warehouseId,
          unitName: product.unit,
          bonusQty: 0,
          lineDiscountYER: 0,
          lineTaxYER: Math.round(price * quantity * 0.15 * 100) / 100,
          note: "",
        },
      ]);
    }
    toast.success(`أضيف ${product.name} × ${quantity}`);
  }

  function updateQty(id: string, delta: number) {
    setCart((c) =>
      c.map((item) => {
        if (item.id !== id) return item;
        const newQty = Math.max(1, item.qty + delta);
        const stock =
          item.product.warehouse_id === item.warehouseId
            ? (item.product.attributes?.stock as number) || 0
            : 0;
        if (newQty > stock) {
          toast.error("الكمية تتجاوز المخزون");
          return item;
        }
        return {
          ...item,
          qty: newQty,
          lineTaxYER: Math.round(item.price * newQty * 0.15 * 100) / 100,
        };
      }),
    );
  }

  function removeFromCart(id: string) {
    setCart((c) => c.filter((item) => item.id !== id));
  }

  function clearCart() {
    if (cart.length === 0) return;
    if (confirm("مسح السلة بالكامل؟")) {
      setCart([]);
      setSelectedCustomer(null);
      setReceivedAmount(0);
      setShowPayment(false);
    }
  }

  function holdCart() {
    if (cart.length === 0) {
      toast.error("السلة فارغة");
      return;
    }
    const held = {
      id: crypto.randomUUID(),
      cart: [...cart],
      customer: selectedCustomer,
      createdAt: new Date().toISOString(),
    };
    setHeldCarts((prev) => [held, ...prev].slice(0, 10));
    setCart([]);
    setSelectedCustomer(null);
    setReceivedAmount(0);
    setShowPayment(false);
    toast.success("تم تعليق الفاتورة");
  }

  function recallCart(held: (typeof heldCarts)[0]) {
    setCart(held.cart);
    setSelectedCustomer(held.customer);
    setHeldCarts((prev) => prev.filter((h) => h.id !== held.id));
    toast.success("تم استرجاع الفاتورة المعلقة");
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
    if (paymentMethod !== "credit" && !selectedCustomer) {
      if (!confirm("لا يوجد عميل محدد. المتابعة كعميل نقدي؟")) return;
    }

    setIsPosting(true);
    try {
      const { data: settings } = await supabase.from("sales_settings").select("*").single();
      const invoiceNumber = Date.now().toString().slice(-8);
      const subtotalYER = totals.subtotal;
      const discountYER = totals.discount;
      const taxYER = totals.tax;
      const totalYER = totals.total;
      const paidYER = paymentMethod === "credit" ? 0 : totalYER;

      const { error: invError } = await supabase.from("sales_invoices").insert({
        number: parseInt(invoiceNumber),
        customer_id: selectedCustomer?.id ?? null,
        customer_name: selectedCustomer?.name ?? "نقدي",
        warehouse_id: selectedWarehouse,
        currency_code: "YER",
        exchange_rate_to_yer: 1,
        subtotal_yer: subtotalYER,
        discount_yer: discountYER,
        tax_yer: taxYER,
        total_yer: totalYER,
        paid_amount: paidYER,
        payment_method: paymentMethod,
        affects_drawer: paymentMethod !== "credit",
        status: "draft",
        notes: `POS - ${paymentMethod}`,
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
        price_tier: item.tier,
        total_yer: item.price * item.qty,
      }));

      const { error: itemsError } = await supabase.from("sales_items").insert(items);
      if (itemsError) throw itemsError;

      // Try direct RPC first (online), fallback to offline queue
      if (navigator.onLine) {
        const opId = crypto.randomUUID();
        const { error } = await supabase.rpc("post_sale_offline", { _id: invoice.id, _operation_id: opId } as never);
        if (error) throw error;
      } else {
        await enqueueRpc({
          id: crypto.randomUUID(),
          name: "post_sale_offline",
          args: { _id: invoice.id, _operation_id: crypto.randomUUID() },
        });
      }

      toast.success(`تم البيع - فاتورة #${invoiceNumber}`);
      printReceipt(invoice.id, invoiceNumber);
      setCart([]);
      setSelectedCustomer(null);
      setReceivedAmount(0);
      setShowPayment(false);
      setPaymentMethod("cash");
    } catch (e: any) {
      toast.error(e.message || "فشل الترحيل");
    } finally {
      setIsPosting(false);
    }
  }

  function printReceipt(invoiceId: string, number: string) {
    const win = window.open("", "_blank", "width=320,height=600");
    if (!win) return;
    win.document.write(`
      <html dir="rtl"><head><meta charset="UTF-8"><style>
        body{font-family:monospace;font-size:12px;padding:10px;margin:0}
        .center{text-align:center}.bold{font-weight:bold}
        .line{display:flex;justify-content:space-between;margin:4px 0}
        hr{border:none;border-top:1px dashed #000;margin:8px 0}
        @media print{body{width:280px}.no-print{display:none}}
      </style></head><body>
        <div class="center bold">متجر المثال</div>
        <div class="center">فاتورة مبيعات #${number}</div>
        <div class="center">${new Date().toLocaleString("ar-SA")}</div>
        <hr>
        ${cart.map((i) => `<div class="line">${i.product.name} x${i.qty}<span>${(i.price * i.qty).toFixed(2)}</span></div>`).join("")}
        <hr>
        <div class="line">المجموع<span>${totals.subtotal.toFixed(2)}</span></div>
        <div class="line">الخصم<span>-${totals.discount.toFixed(2)}</span></div>
        <div class="line">ضريبة 15%<span>${totals.tax.toFixed(2)}</span></div>
        <div class="line bold">الإجمالي<span>${totals.total.toFixed(2)}</span></div>
        <div class="line">${paymentMethod === "cash" ? "نقدي" : paymentMethod}<span>${paymentMethod === "credit" ? "0.00" : totals.total.toFixed(2)}</span></div>
        ${paymentMethod === "cash" ? `<div class="line">المستلم<span>${receivedAmount.toFixed(2)}</span></div><div class="line bold">الباقي<span>${change.toFixed(2)}</span></div>` : ""}
        <hr>
        <div class="center">شكراً لتعاملكم</div>
        <script>window.onload=()=>{window.print();setTimeout(()=>window.close(),1000)}</script>
      </body></html>
    `);
    win.document.close();
  }

  function handleBarcodeScan(code: string) {
    const product = findByCode(products, code);
    if (product) addToCart(product);
    else toast.error("صنف غير موجود");
    if (barcodeInputRef.current) barcodeInputRef.current.value = "";
  }

  function handleKeyDown(e: KeyboardEvent) {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    switch (e.key) {
      case "F1":
        e.preventDefault();
        setShowCustomerDialog(true);
        break;
      case "F2":
        e.preventDefault();
        searchInputRef.current?.focus();
        break;
      case "F3":
        e.preventDefault();
        setShowPayment(true);
        break;
      case "F4":
        e.preventDefault();
        holdCart();
        break;
      case "F5":
        e.preventDefault();
        postSale();
        break;
      case "Escape":
        e.preventDefault();
        clearCart();
        break;
      case "*":
        e.preventDefault();
        openQtyMultiplier();
        break;
    }
  }

  useEffect(() => {
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  function openQtyMultiplier() {
    const mult = prompt("مضرب الكمية (مثال: 3 ثم مسح الباركود):");
    if (mult && !isNaN(Number(mult))) {
      const n = Number(mult);
      const originalAdd = addToCart;
      (window as any)._pendingMultiplier = n;
      toast.info(`المضرب: ×${n} - امسح الباركود`);
      setTimeout(() => {
        delete (window as any)._pendingMultiplier;
      }, 10000);
    }
  }

  const densityClasses = {
    compact: "p-1 text-sm",
    comfortable: "p-2 text-base",
    spacious: "p-3 text-lg",
  };

  const buttonSize = {
    compact: "h-20 w-28 text-xs",
    comfortable: "h-28 w-36 text-sm",
    spacious: "h-36 w-44 text-base",
  };

  if (isLoading)
    return (
      <AppShell>
        <div className="flex h-[60vh] items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin" />
        </div>
      </AppShell>
    );

  return (
    <AppShell className={cn(highContrast && "invert", densityClasses[density])}>
      <div className="h-full flex flex-col" onKeyDown={handleKeyDown}>
        {/* Header */}
        <header className="flex items-center gap-4 p-3 bg-card border-b sticky top-0 z-10">
          <h1 className="font-bold text-xl flex-1">نقطة البيع</h1>
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <span className="flex items-center gap-1">
              <User className="h-4 w-4" />
              {user?.email?.split("@")[0] || "كاشير"}
            </span>
            <span className="flex items-center gap-1">
              <Clock className="h-4 w-4" />
              {new Date().toLocaleTimeString("ar-SA")}
            </span>
            <span
              className={cn(
                "flex items-center gap-1 px-2 py-1 rounded",
                offlineMode ? "bg-red-100 text-red-700" : "bg-green-100 text-green-700",
              )}
            >
              {offlineMode ? <WifiOff className="h-4 w-4" /> : <Wifi className="h-4 w-4" />}
              {offlineMode ? "غير متصل" : "متصل"}
            </span>
          </div>
          <div className="flex items-center gap-1">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setHighContrast(!highContrast)}
              title="تباين عالي"
            >
              {highContrast ? (
                <span className="text-xs">HC</span>
              ) : (
                <HelpCircle className="h-4 w-4" />
              )}
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                setDensity((d) =>
                  d === "compact" ? "spacious" : d === "spacious" ? "comfortable" : "compact",
                )
              }
              title="كثافة"
            >
              <Grid className="h-4 w-4" />
            </Button>
          </div>
        </header>

        {/* Main Content */}
        <main className="flex-1 overflow-hidden flex">
          {/* Left: Categories + Product Grid */}
          <aside className="w-52 border-r flex flex-col flex-shrink-0">
            {/* Categories */}
            <div className="p-2 border-b">
              <Label className="block text-xs font-medium mb-1">الأقسام</Label>
              <div className="flex flex-col gap-1">
                {CATEGORIES.map((cat) => (
                  <Button
                    key={cat.id}
                    variant={selectedCategory === cat.id ? "default" : "outline"}
                    className="w-full justify-start gap-2 text-sm h-10"
                    onClick={() => setSelectedCategory(cat.id)}
                  >
                    <cat.icon className="h-4 w-4" />
                    {cat.name}
                  </Button>
                ))}
              </div>
            </div>

            {/* Search + Barcode */}
            <div className="p-2 border-b flex flex-col gap-2">
              <div className="relative">
                <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  ref={searchInputRef}
                  placeholder="بحث صنف..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-8"
                />
              </div>
              <div className="relative">
                <Barcode className="absolute left-2 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  ref={barcodeInputRef}
                  placeholder="مسح باركود..."
                  onKeyDown={(e) => e.key === "Enter" && handleBarcodeScan(e.target.value)}
                  className="pl-8"
                />
              </div>
            </div>

            {/* Product Grid */}
            <div className="flex-1 overflow-y-auto p-2" role="list">
              {filteredProducts.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-full text-muted-foreground">
                  <Package className="h-12 w-12 mb-2 opacity-50" />
                  <p className="text-sm">لا توجد أصناف</p>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2" role="list">
                  {filteredProducts.map((product) => (
                    <Button
                      key={product.id}
                      variant="outline"
                      className={cn(
                        buttonSize[density],
                        "flex flex-col items-center gap-1 text-start",
                        !product.attributes?.stock && "opacity-50",
                      )}
                      onClick={() => addToCart(product)}
                      onContextMenu={(e) => {
                        e.preventDefault(); /* could open detail */
                      }}
                      disabled={!(product.attributes?.stock as number) > 0}
                    >
                      <div className="font-medium truncate w-full">{product.name}</div>
                      <div className="text-xs text-muted-foreground">{product.code}</div>
                      <div className="text-xs font-bold text-primary">
                        {product.price.toFixed(2)} ر.ي
                      </div>
                      <div
                        className={cn(
                          "text-xs",
                          (product.attributes?.stock as number) > 0
                            ? "text-green-600"
                            : "text-red-600",
                        )}
                      >
                        مخزن: {(product.attributes?.stock as number) || 0}
                      </div>
                    </Button>
                  ))}
                </div>
              )}
            </div>
          </aside>

          {/* Right: Cart + Totals + Payment */}
          <div className="flex-1 flex flex-col min-w-0">
            {/* Cart */}
            <div className="flex-1 overflow-y-auto border-b p-3">
              <div className="flex items-center justify-between mb-2">
                <h3 className="font-medium">السلة ({cart.reduce((s, i) => s + i.qty, 0)} أصناف)</h3>
                {cart.length > 0 && (
                  <Button variant="ghost" size="sm" onClick={clearCart} className="text-red-600">
                    <X className="h-4 w-4 mr-1" /> مسح الكل
                  </Button>
                )}
              </div>

              {cart.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-[300px] text-muted-foreground">
                  <ShoppingCart className="h-16 w-16 mb-4 opacity-30" />
                  <p className="text-lg">السلة فارغة</p>
                  <p className="text-sm">اضغط على صنف أو امسح باركود</p>
                  <div className="mt-4 flex gap-2 text-xs text-muted-foreground">
                    <kbd className="px-2 py-1 bg-muted rounded">F1</kbd> عميل
                    <kbd className="px-2 py-1 bg-muted rounded">F2</kbd> بحث
                    <kbd className="px-2 py-1 bg-muted rounded">F3</kbd> دفع
                    <kbd className="px-2 py-1 bg-muted rounded">F4</kbd> تعليق
                    <kbd className="px-2 py-1 bg-muted rounded">F5</kbd> ترحيل
                    <kbd className="px-2 py-1 bg-muted rounded">Esc</kbd> مسح
                  </div>
                </div>
              ) : (
                <div className="space-y-2" role="list">
                  {cart.map((item, idx) => (
                    <div
                      key={item.id}
                      className={cn(
                        "flex items-center gap-2 p-2 bg-card border rounded-lg",
                        densityClasses[density],
                      )}
                      role="listitem"
                    >
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => updateQty(item.id, -1)}
                        className="h-8 w-8"
                      >
                        <Minus className="h-4 w-4" />
                      </Button>
                      <span className="w-8 text-center font-bold">{item.qty}</span>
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
                        <div className="text-xs text-muted-foreground">
                          {item.price.toFixed(2)} ر.ي × {item.qty}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="font-bold">{(item.price * item.qty).toFixed(2)}</div>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-6 w-6 text-red-600"
                          onClick={() => removeFromCart(item.id)}
                        >
                          <X className="h-3 w-3" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Held Carts */}
              {heldCarts.length > 0 && (
                <div className="mt-4 p-2 bg-amber-50 border rounded-lg">
                  <div className="font-medium mb-2">فواتير معلقة ({heldCarts.length})</div>
                  <div className="space-y-1 max-h-32 overflow-y-auto">
                    {heldCarts.map((h) => (
                      <Button
                        key={h.id}
                        variant="outline"
                        size="sm"
                        className="w-full justify-start gap-2"
                        onClick={() => recallCart(h)}
                      >
                        <RotateCcw className="h-4 w-4" />
                        <div className="flex-1 text-start">
                          <div className="text-xs font-medium">
                            {h.cart.length} أصناف -{" "}
                            {h.cart.reduce((s, i) => s + i.price * i.qty, 0).toFixed(2)} ر.ي
                          </div>
                          <div className="text-xs text-muted-foreground">
                            {h.customer?.name || "نقدي"} •{" "}
                            {new Date(h.createdAt).toLocaleTimeString("ar-SA")}
                          </div>
                        </div>
                      </Button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Totals + Payment - Sticky Bottom */}
            <div className="border-t bg-card/95 backdrop-blur supports-[backdrop-filter]:bg-card/80 sticky bottom-0">
              <div className="grid md:grid-cols-3 gap-3 p-3">
                {/* Totals */}
                <div className="md:col-span-2 space-y-2">
                  <div className="flex justify-between text-sm">
                    <span>المجموع</span>
                    <span>{totals.subtotal.toFixed(2)}</span>
                  </div>
                  {totals.discount > 0 && (
                    <div className="flex justify-between text-sm text-green-600">
                      <span>الخصم</span>
                      <span>-{totals.discount.toFixed(2)}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-sm">
                    <span>الضريبة (15%)</span>
                    <span>{totals.tax.toFixed(2)}</span>
                  </div>
                  <Separator />
                  <div className="flex justify-between text-xl font-bold">
                    <span>الإجمالي</span>
                    <span>{totals.total.toFixed(2)} ر.ي</span>
                  </div>

                  {/* Customer */}
                  <div className="pt-2 space-y-2">
                    <Label>العميل</Label>
                    <div className="flex gap-2">
                      <Button
                        variant={selectedCustomer ? "default" : "outline"}
                        className="flex-1 justify-start"
                        onClick={() => setShowCustomerDialog(true)}
                      >
                        {selectedCustomer ? (
                          <>
                            <User className="h-4 w-4 mr-1" />
                            {selectedCustomer.name}
                          </>
                        ) : (
                          <>
                            <UserPlus className="h-4 w-4 mr-1" />
                            اختر عميل (F1)
                          </>
                        )}
                      </Button>
                      {selectedCustomer && (
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => setSelectedCustomer(null)}
                        >
                          <X className="h-4 w-4" />
                        </Button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Payment */}
                <div className="space-y-3">
                  <Label>طريقة الدفع</Label>
                  <div className="grid grid-cols-2 gap-2">
                    {PAYMENT_METHODS.map((m) => (
                      <Button
                        key={m.id}
                        variant={paymentMethod === m.id ? "default" : "outline"}
                        className={cn(
                          "h-16 flex flex-col items-center gap-1",
                          paymentMethod === m.id && m.color,
                        )}
                        onClick={() => {
                          setPaymentMethod(m.id);
                          if (m.id !== "credit") setShowPayment(true);
                        }}
                      >
                        <m.icon className="h-6 w-6" />
                        <span className="text-sm">{m.name}</span>
                      </Button>
                    ))}
                  </div>

                  {paymentMethod !== "credit" && (
                    <div className="space-y-2">
                      <Label>المبلغ المستلم</Label>
                      <div className="relative">
                        <Input
                          ref={receivedInputRef}
                          type="number"
                          step="0.1"
                          value={receivedAmount}
                          onChange={(e) => setReceivedAmount(Number(e.target.value) || 0)}
                          className="text-2xl text-center font-bold"
                          placeholder="0.00"
                        />
                        <Calculator
                          className="absolute right-2 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground"
                          onClick={() => setShowCalculator(true)}
                        />
                      </div>
                      <div
                        className={cn(
                          "text-center text-lg font-bold",
                          change >= 0 ? "text-green-600" : "text-red-600",
                        )}
                      >
                        الباقي: {change.toFixed(2)} ر.ي
                      </div>

                      <Button
                        className="w-full h-14 text-lg font-bold bg-primary text-primary-foreground"
                        onClick={postSale}
                        disabled={
                          isPosting || (paymentMethod === "cash" && receivedAmount < totals.total)
                        }
                      >
                        {isPosting ? (
                          <Loader2 className="h-5 w-5 animate-spin mr-2" />
                        ) : (
                          "إتمام البيع (F5)"
                        )}
                      </Button>
                    </div>
                  )}

                  {paymentMethod === "credit" && (
                    <Button
                      className="w-full h-14 text-lg font-bold bg-orange-600 text-white"
                      onClick={postSale}
                      disabled={isPosting}
                    >
                      {isPosting ? (
                        <Loader2 className="h-5 w-5 animate-spin mr-2" />
                      ) : (
                        "بيع آجل (F5)"
                      )}
                    </Button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </main>
      </div>

      {/* Customer Dialog */}
      <Dialog open={showCustomerDialog} onOpenChange={setShowCustomerDialog}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>اختر عميل</DialogTitle>
          </DialogHeader>
          <CustomerSelector
            onSelect={(c) => {
              setSelectedCustomer(c);
              setShowCustomerDialog(false);
            }}
          />
        </DialogContent>
      </Dialog>

      {/* Calculator Dialog */}
      <Dialog open={showCalculator} onOpenChange={setShowCalculator}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>آلة حاسبة</DialogTitle>
          </DialogHeader>
          <CalculatorPad
            value={receivedAmount}
            onChange={setReceivedAmount}
            onEnter={() => setShowCalculator(false)}
          />
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}

/* ---------- Helper Components ---------- */

function CustomerSelector({ onSelect }: { onSelect: (c: Customer) => void }) {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    supabase
      .from("customers")
      .select("*")
      .eq("active", true)
      .order("name")
      .then(({ data }) => {
        setCustomers(data ?? []);
        setLoading(false);
      });
  }, []);

  const filtered = customers.filter(
    (c) =>
      c.name.toLowerCase().includes(search.toLowerCase()) ||
      c.phone?.includes(search) ||
      c.code?.toString().includes(search),
  );

  return (
    <div className="space-y-2">
      <Input
        placeholder="بحث عميل..."
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        className="mb-2"
      />
      {loading ? (
        <div className="flex justify-center py-4">
          <Loader2 className="h-6 w-6 animate-spin" />
        </div>
      ) : (
        <div className="max-h-96 overflow-y-auto space-y-1">
          {filtered.map((c) => (
            <Button
              key={c.id}
              variant="outline"
              className="w-full justify-start gap-3 text-start"
              onClick={() => onSelect(c)}
            >
              <div className="flex-1 text-start">
                <div className="font-medium">{c.name}</div>
                <div className="text-xs text-muted-foreground">
                  {c.phone || "بدون هاتف"} • رصيد: {c.balance_yer?.toFixed(2) || "0"} ر.ي
                </div>
              </div>
            </Button>
          ))}
          {filtered.length === 0 && !loading && (
            <Button
              variant="outline"
              className="w-full"
              onClick={() => {
                /* create new */
              }}
            >
              <UserPlus className="h-4 w-4 mr-2" /> عميل جديد
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

function CalculatorPad({
  value,
  onChange,
  onEnter,
}: {
  value: number;
  onChange: (v: number) => void;
  onEnter: () => void;
}) {
  const keys = [
    "7",
    "8",
    "9",
    "⌫",
    "4",
    "5",
    "6",
    "C",
    "1",
    "2",
    "3",
    "00",
    "0",
    ".",
    "=",
    "Enter",
  ];
  return (
    <div className="grid grid-cols-4 gap-2 p-2">
      <div className="col-span-4">
        <Input value={value.toFixed(2)} readOnly className="text-right text-2xl font-bold" />
      </div>
      {keys.map((k) => (
        <Button
          key={k}
          className="h-14 text-xl"
          variant={["⌫", "C", "=", "Enter"].includes(k) ? "outline" : "default"}
          onClick={() => {
            if (k === "⌫") onChange(Math.floor(value * 10) / 100);
            else if (k === "C") onChange(0);
            else if (k === "=" || k === "Enter") onEnter();
            else if (k === "00") onChange(value * 100);
            else if (k === ".") {
              /* handled by input */
            } else onChange(value * 10 + Number(k));
          }}
        >
          {k === "⌫" && <X className="h-5 w-5" />}
          {k === "C" && <span>C</span>}
          {k === "=" && <CheckCircle2 className="h-5 w-5" />}
          {k === "Enter" && <span className="font-bold">↵</span>}
          {!["⌫", "C", "=", "Enter"].includes(k) && k}
        </Button>
      ))}
    </div>
  );
}
