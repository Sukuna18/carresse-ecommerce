import { TableCell, TableRow } from "./table";
import { Skeleton } from "./skeleton";

interface TableSkeletonRowsProps {
  rows?:    number;
  cols?:    number;
  /** Largeurs personnalisées par colonne (ex: ["w-8","w-32","w-24"]) */
  widths?:  string[];
}

export function TableSkeletonRows({ rows = 6, cols = 4, widths }: TableSkeletonRowsProps) {
  return (
    <>
      {Array.from({ length: rows }).map((_, i) => (
        <TableRow key={i}>
          {Array.from({ length: cols }).map((_, j) => (
            <TableCell key={j}>
              <Skeleton className={`h-4 ${widths?.[j] ?? "w-full"}`} />
            </TableCell>
          ))}
        </TableRow>
      ))}
    </>
  );
}
