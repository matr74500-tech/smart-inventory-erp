"use client";

import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { Search, X, ChevronDown, ChevronUp, Package, Barcode, Tag } from "lucide-react";
import { cn } from "@/lib/utils";
import { searchProducts, type ProductSearchResult } from "@/lib/arabic";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";

interface Product {
  id: string;
  name: string;
  code?: string | null;
  barcode?: string | null;
  custom_barcode?: string | null;
  price: number;
  warehouse_id?: string | null;
  attributes?: Record<string, unknown>;
}

interface ProductSearchProps {
  products: Product[];
  onSelect: (product: Product) => void;
  warehouseId?: string;
  minStock?: number;
  placeholder?: string;
  className?: string;
  autoFocus?: boolean;
  maxResults?: number;
}

export function ProductSearch({
  products,
  onSelect,
  warehouseId,
  minStock = 1,
  placeholder = "اكتب للبحث...",
  className,
  autoFocus = false,
  maxResults = 20,
}: ProductSearchProps) {
  const [query, setQuery] = useState("");
  const [isOpen, setIsOpen] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(-1);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const results = useMemo(
    () =>
      searchProducts(products, query, {
        limit: maxResults,
        warehouseId,
        minStock,
      }),
    [products, query, warehouseId, minStock, maxResults]
  );

  useEffect(() => {
    if (autoFocus && inputRef.current) {
      inputRef.current.focus();
    }
  }, [autoFocus]);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (inputRef.current && !inputRef.current.contains(e.target as Node)) {
        if (listRef.current && !listRef.current.contains(e.target as Node)) {
          setIsOpen(false);
          setHighlightedIndex(-1);
        }
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (!isOpen) {
        if (e.key === "ArrowDown" || e.key === "Enter") {
          e.preventDefault();
          setIsOpen(true);
          setHighlightedIndex(0);
        }
        return;
      }

      switch (e.key) {
        case "ArrowDown":
          e.preventDefault();
          setHighlightedIndex((prev) => Math.min(prev + 1, results.length - 1));
          break;
        case "ArrowUp":
          e.preventDefault();
          setHighlightedIndex((prev) => Math.max(prev - 1, -1));
          break;
        case "Enter":
          e.preventDefault();
          if (highlightedIndex >= 0 && results[highlightedIndex]) {
            onSelect(results[highlightedIndex].product);
            setQuery("");
            setIsOpen(false);
            setHighlightedIndex(-1);
            inputRef.current?.blur();
          }
          break;
        case "Escape":
          e.preventDefault();
          setIsOpen(false);
          setHighlightedIndex(-1);
          inputRef.current?.blur();
          break;
      }
    },
    [isOpen, results, highlightedIndex, onSelect]
  );

  const handleSelect = (product: Product) => {
    onSelect(product);
    setQuery("");
    setIsOpen(false);
    setHighlightedIndex(-1);
    inputRef.current?.blur();
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setQuery(e.target.value);
    setIsOpen(true);
    setHighlightedIndex(0);
  };

  const handleClear = () => {
    setQuery("");
    setIsOpen(false);
    setHighlightedIndex(-1);
    inputRef.current?.focus();
  };

  const getMatchTypeLabel = (type: string) => {
    switch (type) {
      case "exact":
        return "مطابقة تامة";
      case "prefix":
        return "بداية الاسم";
      case "word-start":
        return "بداية كلمة";
      case "contains":
        return "يحتوي على";
      default:
        return "";
    }
  };

  const getMatchTypeColor = (type: string) => {
    switch (type) {
      case "exact":
        return "bg-green-100 text-green-700";
      case "prefix":
        return "bg-blue-100 text-blue-700";
      case "word-start":
        return "bg-purple-100 text-purple-700";
      case "contains":
        return "bg-gray-100 text-gray-700";
      default:
        return "bg-gray-100 text-gray-700";
    }
  };

  return (
    <div className={cn("relative w-full", className)}>
      <div className="relative">
        <Search className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input
          ref={inputRef}
          placeholder={placeholder}
          value={query}
          onChange={handleInputChange}
          onKeyDown={handleKeyDown}
          onFocus={() => query && setIsOpen(true)}
          className={cn("pr-10", query && "pl-8")}
        />
        {query && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="absolute left-2 top-1/2 -translate-y-1/2"
            onClick={handleClear}
          >
            <X className="h-4 w-4" />
          </Button>
        )}
        {(isOpen || query) && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="absolute left-2 top-1/2 -translate-y-1/2"
            onClick={() => setIsOpen(!isOpen)}
          >
            {isOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </Button>
        )}
      </div>

      {isOpen && query && (
        <div
          ref={listRef}
          className="absolute top-full right-0 left-0 z-50 mt-1 bg-popover border shadow-lg rounded-md overflow-hidden max-h-96"
        >
          {results.length === 0 ? (
            <div className="p-4 text-center text-muted-foreground">
              لا توجد أصناف مطابقة لـ "{query}"
            </div>
          ) : (
            <ScrollArea className="max-h-96">
              <div className="p-1">
                {results.map((result, index) => (
                  <Button
                    key={result.product.id}
                    variant={highlightedIndex === index ? "default" : "ghost"}
                    className={cn(
                      "w-full justify-start gap-3 text-start p-2 transition-colors",
                      highlightedIndex === index && "bg-primary text-primary-foreground"
                    )}
                    onClick={() => handleSelect(result.product)}
                    onMouseEnter={() => setHighlightedIndex(index)}
                  >
                    <div className="flex-1 text-start min-w-0">
                      <div
                        className="font-medium truncate"
                        dangerouslySetInnerHTML={{ __html: result.highlightedName }}
                      />
                      <div className="flex flex-wrap items-center gap-2 mt-1 text-xs text-muted-foreground">
                        {result.product.code && (
                          <span className="flex items-center gap-1">
                            <Barcode className="h-3 w-3" />
                            {result.product.code}
                          </span>
                        )}
                        {result.product.barcode && (
                          <span className="flex items-center gap-1">
                            <Tag className="h-3 w-3" />
                            {result.product.barcode}
                          </span>
                        )}
                        <Badge
                          variant="secondary"
                          className={cn(
                            "text-[10px] px-1.5 py-0.5",
                            highlightedIndex === index && "bg-primary/20 text-primary"
                          )}
                        >
                          {getMatchTypeLabel(result.matchType)}
                        </Badge>
                      </div>
                    </div>
                    <div className="flex flex-col items-end gap-1 text-sm">
                      <span
                        className={cn(
                          "font-bold",
                          highlightedIndex === index ? "text-primary-foreground" : "text-foreground"
                        )}
                      >
                        {result.product.price.toLocaleString("ar-EG", {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                      </span>
                      <span
                        className={cn(
                          "text-[10px]",
                          highlightedIndex === index ? "text-primary-foreground/80" : "text-muted-foreground"
                        )}
                      >
                        مخزن: {result.product.attributes?.stock || 0}
                      </span>
                    </div>
                  </Button>
                ))}
              </div>
            </ScrollArea>
          )}
        </div>
      )}
    </div>
  );
}