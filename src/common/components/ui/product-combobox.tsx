"use client";
import { useState } from "react";
import { Check, ChevronsUpDown, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/common/components/ui/button";
import {
  Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList,
} from "@/common/components/ui/command";
import {
  Popover, PopoverContent, PopoverTrigger,
} from "@/common/components/ui/popover";

interface Produit {
  id: number;
  nom: string;
  code: string;
  prixVente?: number | string;
  coutProduction?: number | string;
  format?: string | null;
  stockItem?: { quantite: number } | null;
}

interface Props {
  produits: Produit[];
  value: number | null | undefined;
  onChange: (produitId: number, prix?: number) => void;
  loading?: boolean;
  className?: string;
  showStock?: boolean;
  placeholder?: string;
  /** Show "Sans produit" option that calls onChange with 0 */
  nullable?: boolean;
}

export function ProductCombobox({
  produits, value, onChange, loading, className,
  showStock = false, placeholder = "Choisir un produit...", nullable = false,
}: Props) {
  const [open, setOpen] = useState(false);

  const selected = produits.find((p) => p.id === value);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          role="combobox"
          aria-expanded={open}
          className={cn("h-9 w-full justify-between text-xs font-normal px-3", className)}
        >
          {loading ? (
            <span className="flex items-center gap-1.5 text-muted-foreground">
              <Loader2 className="h-3 w-3 animate-spin" /> Chargement...
            </span>
          ) : selected ? (
            <span className="truncate">
              {selected.nom}{selected.format ? ` (${selected.format})` : ""}
              {showStock && selected.stockItem != null && (
                <span className="ml-1 text-muted-foreground">— stock: {selected.stockItem.quantite}</span>
              )}
            </span>
          ) : (
            <span className="text-muted-foreground">{placeholder}</span>
          )}
          <ChevronsUpDown className="ml-1 h-3.5 w-3.5 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="p-0 w-[320px]" align="start">
        <Command>
          <CommandInput placeholder="Rechercher..." className="h-9 text-xs" />
          <CommandList>
            <CommandEmpty className="text-xs py-4">Aucun produit trouvé.</CommandEmpty>
            <CommandGroup>
              {nullable && (
                <CommandItem
                  value="__none__"
                  onSelect={() => { onChange(0); setOpen(false); }}
                  className="text-xs text-muted-foreground italic"
                >
                  <Check className={cn("mr-2 h-3.5 w-3.5", !value ? "opacity-100" : "opacity-0")} />
                  Sans produit
                </CommandItem>
              )}
              {produits.map((p) => (
                <CommandItem
                  key={p.id}
                  value={`${p.nom} ${p.format ?? ""} ${p.code}`}
                  onSelect={() => {
                    const prix = p.prixVente !== undefined ? Number(p.prixVente)
                      : p.coutProduction !== undefined ? Number(p.coutProduction)
                      : undefined;
                    onChange(p.id, prix);
                    setOpen(false);
                  }}
                  className="text-xs"
                >
                  <Check className={cn("mr-2 h-3.5 w-3.5", value === p.id ? "opacity-100" : "opacity-0")} />
                  <div className="flex flex-col min-w-0">
                    <span className="truncate">
                      {p.nom}{p.format ? ` (${p.format})` : ""}
                    </span>
                    <span className="text-muted-foreground font-mono text-[10px]">
                      {p.code}
                      {showStock && p.stockItem != null && ` — stock: ${p.stockItem.quantite}`}
                    </span>
                  </div>
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
