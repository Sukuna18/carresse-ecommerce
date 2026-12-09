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

interface Client {
  id: number;
  nomEntreprise: string;
  telephone?: string | null;
  ville?: string | null;
}

interface Props {
  clients: Client[];
  value: number | null | undefined;
  onChange: (clientId: number | null) => void;
  loading?: boolean;
  className?: string;
  /** Afficher "Comptoir / Sans client" comme option */
  nullLabel?: string;
}

export function ClientCombobox({
  clients, value, onChange, loading, className, nullLabel = "Sans client",
}: Props) {
  const [open, setOpen] = useState(false);

  const selected = clients.find((c) => c.id === value);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          role="combobox"
          aria-expanded={open}
          className={cn("h-10 w-full justify-between font-normal px-3", className)}
        >
          {loading ? (
            <span className="flex items-center gap-2 text-muted-foreground text-sm">
              <Loader2 className="h-3.5 w-3.5 animate-spin" /> Chargement...
            </span>
          ) : selected ? (
            <span className="truncate text-sm">{selected.nomEntreprise}</span>
          ) : (
            <span className="text-muted-foreground text-sm">{nullLabel}</span>
          )}
          <ChevronsUpDown className="ml-1 h-3.5 w-3.5 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="p-0 w-[320px]" align="start">
        <Command>
          <CommandInput placeholder="Rechercher un client..." className="h-9 text-sm" />
          <CommandList>
            <CommandEmpty className="text-xs py-4">Aucun client trouvé.</CommandEmpty>
            <CommandGroup>
              <CommandItem
                value="__none__"
                onSelect={() => { onChange(null); setOpen(false); }}
                className="text-sm text-muted-foreground italic"
              >
                <Check className={cn("mr-2 h-3.5 w-3.5", !value ? "opacity-100" : "opacity-0")} />
                {nullLabel}
              </CommandItem>
              {clients.map((c) => (
                <CommandItem
                  key={c.id}
                  value={`${c.nomEntreprise} ${c.telephone ?? ""} ${c.ville ?? ""}`}
                  onSelect={() => { onChange(c.id); setOpen(false); }}
                  className="text-sm"
                >
                  <Check className={cn("mr-2 h-3.5 w-3.5", value === c.id ? "opacity-100" : "opacity-0")} />
                  <div className="flex flex-col min-w-0">
                    <span className="truncate font-medium">{c.nomEntreprise}</span>
                    {(c.telephone || c.ville) && (
                      <span className="text-muted-foreground text-[10px]">
                        {[c.telephone, c.ville].filter(Boolean).join(" · ")}
                      </span>
                    )}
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
