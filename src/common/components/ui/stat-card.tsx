import { type LucideIcon } from "lucide-react";
import { Card, CardContent } from "./card";

type Gradient =
  | "blue" | "orange" | "green" | "purple" | "red"
  | "indigo" | "emerald" | "amber" | "pink" | "slate";

const STYLES: Record<Gradient, { bg: string; border: string; icon: string }> = {
  blue:    { bg: "from-blue-500/14 via-blue-100/40 to-white",    border: "border-blue-200/70",    icon: "bg-gradient-to-br from-blue-500 to-cyan-500 border-blue-300/70 text-white" },
  orange:  { bg: "from-orange-500/14 via-amber-100/50 to-white", border: "border-orange-200/70",  icon: "bg-gradient-to-br from-orange-500 to-amber-500 border-orange-300/70 text-white" },
  green:   { bg: "from-emerald-500/14 via-emerald-100/40 to-white", border: "border-emerald-200/70", icon: "bg-gradient-to-br from-emerald-500 to-green-500 border-emerald-300/70 text-white" },
  purple:  { bg: "from-violet-500/14 via-violet-100/40 to-white",  border: "border-violet-200/70",  icon: "bg-gradient-to-br from-violet-500 to-purple-500 border-violet-300/70 text-white" },
  red:     { bg: "from-red-500/14 via-red-100/45 to-white",     border: "border-red-200/70",     icon: "bg-gradient-to-br from-red-500 to-rose-500 border-red-300/70 text-white" },
  indigo:  { bg: "from-indigo-500/14 via-indigo-100/45 to-white",  border: "border-indigo-200/70",  icon: "bg-gradient-to-br from-indigo-500 to-blue-500 border-indigo-300/70 text-white" },
  emerald: { bg: "from-emerald-500/14 via-emerald-100/40 to-white", border: "border-emerald-200/70", icon: "bg-gradient-to-br from-emerald-500 to-green-500 border-emerald-300/70 text-white" },
  amber:   { bg: "from-amber-500/14 via-amber-100/45 to-white",   border: "border-amber-200/70",   icon: "bg-gradient-to-br from-amber-500 to-orange-500 border-amber-300/70 text-white" },
  pink:    { bg: "from-pink-500/14 via-pink-100/45 to-white",    border: "border-pink-200/70",    icon: "bg-gradient-to-br from-pink-500 to-rose-500 border-pink-300/70 text-white" },
  slate:   { bg: "from-slate-500/12 via-slate-100/40 to-white",   border: "border-slate-200/75",   icon: "bg-gradient-to-br from-slate-500 to-slate-700 border-slate-400/60 text-white" },
};

interface StatCardProps {
  label:     string;
  value:     string | number;
  icon:      LucideIcon;
  gradient?: Gradient;
  /** Sous-texte optionnel affiché sous la valeur (ex : "transactions") */
  sub?:      string;
  /** Si true, renforce la bordure pour indiquer une alerte */
  alert?:    boolean;
}

export function StatCard({ label, value, icon: Icon, gradient = "blue", sub, alert }: StatCardProps) {
  const s = STYLES[gradient];
  const borderCls = alert ? `${s.border} ring-1 ring-red-300/60` : s.border;
  return (
    <Card className={`bg-gradient-to-br ${s.bg} ${borderCls} py-4 gap-0`}>
      <CardContent className="flex items-center gap-3 px-5">
        <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border shadow-sm ${s.icon}`}>
          <Icon size={18} />
        </div>
        <div>
          <p className="text-[22px] font-bold leading-none text-slate-900" style={{ fontFamily: "var(--font-display)" }}>
            {value}
          </p>
          {sub && <p className="mt-0.5 text-[11px] text-slate-500">{sub}</p>}
          <p className="mt-0.5 text-[11px] text-slate-600">{label}</p>
        </div>
      </CardContent>
    </Card>
  );
}
