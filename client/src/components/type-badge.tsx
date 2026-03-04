import { Badge } from "@/components/ui/badge";

const TYPE_COLORS: Record<string, string> = {
  normal: "bg-stone-400 dark:bg-stone-500 text-white",
  fire: "bg-orange-500 dark:bg-orange-600 text-white",
  water: "bg-blue-500 dark:bg-blue-600 text-white",
  electric: "bg-yellow-400 dark:bg-yellow-500 text-black dark:text-black",
  grass: "bg-green-500 dark:bg-green-600 text-white",
  ice: "bg-cyan-400 dark:bg-cyan-500 text-black dark:text-black",
  fighting: "bg-red-700 dark:bg-red-800 text-white",
  poison: "bg-purple-500 dark:bg-purple-600 text-white",
  ground: "bg-amber-600 dark:bg-amber-700 text-white",
  flying: "bg-indigo-400 dark:bg-indigo-500 text-white",
  psychic: "bg-pink-500 dark:bg-pink-600 text-white",
  bug: "bg-lime-500 dark:bg-lime-600 text-white",
  rock: "bg-yellow-700 dark:bg-yellow-800 text-white",
  ghost: "bg-purple-700 dark:bg-purple-800 text-white",
  dragon: "bg-indigo-600 dark:bg-indigo-700 text-white",
  fairy: "bg-pink-400 dark:bg-pink-500 text-white",
};

export function TypeBadge({ type }: { type: string }) {
  const colorClass = TYPE_COLORS[type] || TYPE_COLORS.normal;

  return (
    <Badge
      className={`${colorClass} text-[10px] uppercase tracking-wider font-semibold no-default-hover-elevate no-default-active-elevate`}
      data-testid={`badge-type-${type}`}
    >
      {type}
    </Badge>
  );
}
