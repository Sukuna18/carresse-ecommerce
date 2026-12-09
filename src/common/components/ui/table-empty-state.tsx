import { type LucideIcon } from "lucide-react";
import { TableCell, TableRow } from "./table";

interface TableEmptyStateProps {
  colSpan:   number;
  icon:      LucideIcon;
  label?:    string;
}

export function TableEmptyState({ colSpan, icon: Icon, label = "Aucun résultat" }: TableEmptyStateProps) {
  return (
    <TableRow>
      <TableCell colSpan={colSpan} className="py-16 text-center">
        <Icon size={40} className="text-zinc-200 mx-auto mb-3" />
        <p className="text-[14px] font-medium text-zinc-400">{label}</p>
      </TableCell>
    </TableRow>
  );
}
