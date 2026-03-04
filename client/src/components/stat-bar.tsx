const STAT_COLORS: Record<string, string> = {
  HP: "bg-red-500",
  ATK: "bg-orange-500",
  DEF: "bg-yellow-500",
  "SP.A": "bg-blue-500",
  "SP.D": "bg-green-500",
  SPD: "bg-pink-500",
};

export function StatBar({ label, value, max = 255 }: { label: string; value: number; max?: number }) {
  const percentage = Math.min((value / max) * 100, 100);
  const colorClass = STAT_COLORS[label] || "bg-primary";

  return (
    <div className="flex items-center gap-2" data-testid={`stat-${label.toLowerCase()}`}>
      <span className="text-[10px] font-mono font-bold text-muted-foreground w-7 text-right uppercase">
        {label}
      </span>
      <span className="text-[11px] font-mono font-semibold w-7 text-right text-foreground">
        {value}
      </span>
      <div className="flex-1 h-1.5 rounded-full bg-muted overflow-hidden">
        <div
          className={`h-full rounded-full ${colorClass} transition-all duration-500 ease-out`}
          style={{ width: `${percentage}%` }}
        />
      </div>
    </div>
  );
}
