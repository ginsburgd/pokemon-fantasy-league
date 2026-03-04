import { Card } from "@/components/ui/card";
import { TypeBadge } from "@/components/type-badge";
import { StatBar } from "@/components/stat-bar";
import type { Pokemon } from "@shared/schema";

const TYPE_GRADIENTS: Record<string, string> = {
  normal: "from-stone-200/20 to-transparent dark:from-stone-700/20",
  fire: "from-orange-200/20 to-transparent dark:from-orange-800/20",
  water: "from-blue-200/20 to-transparent dark:from-blue-800/20",
  electric: "from-yellow-200/20 to-transparent dark:from-yellow-800/20",
  grass: "from-green-200/20 to-transparent dark:from-green-800/20",
  ice: "from-cyan-200/20 to-transparent dark:from-cyan-800/20",
  fighting: "from-red-200/20 to-transparent dark:from-red-900/20",
  poison: "from-purple-200/20 to-transparent dark:from-purple-800/20",
  ground: "from-amber-200/20 to-transparent dark:from-amber-800/20",
  flying: "from-indigo-200/20 to-transparent dark:from-indigo-800/20",
  psychic: "from-pink-200/20 to-transparent dark:from-pink-800/20",
  bug: "from-lime-200/20 to-transparent dark:from-lime-800/20",
  rock: "from-yellow-300/20 to-transparent dark:from-yellow-900/20",
  ghost: "from-purple-300/20 to-transparent dark:from-purple-900/20",
  dragon: "from-indigo-300/20 to-transparent dark:from-indigo-900/20",
  fairy: "from-pink-200/20 to-transparent dark:from-pink-800/20",
};

export function PokemonCard({ pokemon }: { pokemon: Pokemon }) {
  const totalStats =
    pokemon.hp + pokemon.attack + pokemon.defense +
    pokemon.specialAttack + pokemon.specialDefense + pokemon.speed;

  const gradient = TYPE_GRADIENTS[pokemon.primaryType] || TYPE_GRADIENTS.normal;

  return (
    <Card
      className={`group relative bg-gradient-to-br ${gradient} bg-card transition-transform duration-200 hover:scale-[1.02]`}
      data-testid={`card-pokemon-${pokemon.id}`}
    >
      <div className="p-4">
        <div className="flex items-start justify-between gap-1 mb-2">
          <div className="flex-1 min-w-0">
            <p className="text-[10px] font-mono text-muted-foreground font-semibold">
              #{String(pokemon.id).padStart(3, "0")}
            </p>
            <h3 className="text-sm font-bold truncate text-foreground" data-testid={`text-name-${pokemon.id}`}>
              {pokemon.name}
            </h3>
          </div>
          <div className="flex flex-wrap gap-1 justify-end">
            <TypeBadge type={pokemon.primaryType} />
            {pokemon.secondaryType && <TypeBadge type={pokemon.secondaryType} />}
          </div>
        </div>

        <div className="relative flex justify-center py-3">
          <div className="absolute inset-0 flex items-center justify-center">
            <div className="w-20 h-20 rounded-full bg-muted/30" />
          </div>
          <img
            src={pokemon.artworkUrl}
            alt={pokemon.name}
            className="relative w-24 h-24 object-contain drop-shadow-lg transition-transform duration-300 group-hover:scale-110"
            loading="lazy"
            data-testid={`img-pokemon-${pokemon.id}`}
          />
        </div>

        <div className="space-y-1 mt-2">
          <StatBar label="HP" value={pokemon.hp} />
          <StatBar label="ATK" value={pokemon.attack} />
          <StatBar label="DEF" value={pokemon.defense} />
          <StatBar label="SP.A" value={pokemon.specialAttack} />
          <StatBar label="SP.D" value={pokemon.specialDefense} />
          <StatBar label="SPD" value={pokemon.speed} />
        </div>

        <div className="flex items-center justify-between mt-3 pt-2 border-t border-border/50">
          <span className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider">
            Total
          </span>
          <span className="text-xs font-mono font-bold text-foreground" data-testid={`text-total-${pokemon.id}`}>
            {totalStats}
          </span>
        </div>
      </div>
    </Card>
  );
}
