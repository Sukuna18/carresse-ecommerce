"use client";
import { Search } from "lucide-react";
import { Input } from "./input";

interface TableToolbarProps {
  /** Nombre affiché côté gauche */
  count?:        number;
  /** Libellé du compteur (ex : "produit", "vente") */
  countLabel?:   string;
  /** Valeur de la recherche */
  search:        string;
  onSearch:      (v: string) => void;
  placeholder?:  string;
  /** Slot pour boutons/filtres à droite de la recherche */
  actions?:      React.ReactNode;
}

export function TableToolbar({
  count,
  countLabel = "élément",
  search,
  onSearch,
  placeholder = "Rechercher...",
  actions,
}: TableToolbarProps) {
  const plural = (count ?? 0) !== 1 ? "s" : "";
  return (
    <div className="flex items-center justify-between gap-3">
      {count !== undefined ? (
        <p className="text-[13px] text-zinc-500 shrink-0">
          {count} {countLabel}{plural}
        </p>
      ) : <span />}
      <div className="flex items-center gap-2">
        {actions}
        <div className="relative">
          <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-400 pointer-events-none" />
          <Input
            value={search}
            onChange={(e) => onSearch(e.target.value)}
            placeholder={placeholder}
            className="pl-8 w-52 text-[13px] h-9"
          />
        </div>
      </div>
    </div>
  );
}
