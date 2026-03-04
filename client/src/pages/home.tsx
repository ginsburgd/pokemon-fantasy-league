import { useState, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { PokemonCard } from "@/components/pokemon-card";
import { PokemonCardSkeleton } from "@/components/pokemon-card-skeleton";
import { ThemeToggle } from "@/components/theme-toggle";
import type { Pokemon } from "@shared/schema";
import { Search, Zap, Shield, Swords, LayoutGrid, List } from "lucide-react";

const ALL_TYPES = [
  "fire", "water", "grass", "electric", "normal", "ice",
  "fighting", "poison", "ground", "flying", "psychic",
  "bug", "rock", "ghost", "dragon", "fairy",
];

type ViewMode = "draftable" | "pokedex";

export default function Home() {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedType, setSelectedType] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>("draftable");

  const { data: draftable, isLoading: isDraftableLoading } = useQuery<Pokemon[]>({
    queryKey: ["/api/draftable"],
  });

  const { data: pokedex, isLoading: isPokedexLoading } = useQuery<Pokemon[]>({
    queryKey: ["/api/pokedex"],
  });

  const currentData = viewMode === "draftable" ? draftable : pokedex;
  const isLoading = viewMode === "draftable" ? isDraftableLoading : isPokedexLoading;

  const filteredPokemon = useMemo(() => {
    if (!currentData) return [];
    return currentData.filter((p) => {
      const matchesSearch = p.name.toLowerCase().includes(searchQuery.toLowerCase());
      const matchesType =
        !selectedType ||
        p.primaryType === selectedType ||
        p.secondaryType === selectedType;
      return matchesSearch && matchesType;
    });
  }, [currentData, searchQuery, selectedType]);

  const typeCountMap = useMemo(() => {
    if (!currentData) return {};
    const map: Record<string, number> = {};
    for (const p of currentData) {
      map[p.primaryType] = (map[p.primaryType] || 0) + 1;
      if (p.secondaryType) {
        map[p.secondaryType] = (map[p.secondaryType] || 0) + 1;
      }
    }
    return map;
  }, [currentData]);

  const availableTypes = ALL_TYPES.filter((t) => (typeCountMap[t] || 0) > 0);

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-50 border-b border-border bg-background/80 backdrop-blur-xl">
        <div className="max-w-7xl mx-auto px-4 py-3">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-full bg-primary flex items-center justify-center">
                  <Zap className="w-4 h-4 text-primary-foreground" />
                </div>
                <div>
                  <h1 className="text-base font-bold tracking-tight text-foreground leading-none" data-testid="text-app-title">
                    Pokemon League
                  </h1>
                  <p className="text-[10px] text-muted-foreground font-medium uppercase tracking-widest">
                    Gen 1 Fantasy Manager
                  </p>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <div className="hidden sm:flex items-center bg-secondary rounded-md p-0.5">
                <button
                  onClick={() => setViewMode("draftable")}
                  className={`px-3 py-1.5 text-xs font-medium rounded transition-colors ${
                    viewMode === "draftable"
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground"
                  }`}
                  data-testid="button-view-draftable"
                >
                  <Swords className="w-3 h-3 inline-block mr-1" />
                  Draftable
                </button>
                <button
                  onClick={() => setViewMode("pokedex")}
                  className={`px-3 py-1.5 text-xs font-medium rounded transition-colors ${
                    viewMode === "pokedex"
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground"
                  }`}
                  data-testid="button-view-pokedex"
                >
                  <LayoutGrid className="w-3 h-3 inline-block mr-1" />
                  Full Pokedex
                </button>
              </div>
              <ThemeToggle />
            </div>
          </div>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-4 py-6">
        <div className="mb-8">
          <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between mb-4">
            <div>
              <h2 className="text-2xl font-bold text-foreground" data-testid="text-section-title">
                {viewMode === "draftable" ? "Draftable Pokemon" : "Complete Pokedex"}
              </h2>
              <p className="text-sm text-muted-foreground mt-1">
                {viewMode === "draftable"
                  ? "Base-form, non-legendary Pokemon available for your starting draft"
                  : "All 151 Generation 1 Pokemon"}
              </p>
            </div>

            <div className="sm:hidden flex items-center bg-secondary rounded-md p-0.5">
              <button
                onClick={() => setViewMode("draftable")}
                className={`px-3 py-1.5 text-xs font-medium rounded transition-colors ${
                  viewMode === "draftable"
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground"
                }`}
                data-testid="button-view-draftable-mobile"
              >
                Draftable
              </button>
              <button
                onClick={() => setViewMode("pokedex")}
                className={`px-3 py-1.5 text-xs font-medium rounded transition-colors ${
                  viewMode === "pokedex"
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground"
                }`}
                data-testid="button-view-pokedex-mobile"
              >
                Pokedex
              </button>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input
                type="search"
                placeholder="Search Pokemon..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9"
                data-testid="input-search"
              />
            </div>

            {!isLoading && currentData && (
              <div className="flex items-center gap-1">
                <Badge variant="secondary" className="text-xs" data-testid="badge-count">
                  {filteredPokemon.length} Pokemon
                </Badge>
              </div>
            )}
          </div>

          <div className="flex flex-wrap gap-1.5 mt-3">
            <button
              onClick={() => setSelectedType(null)}
              className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors ${
                !selectedType
                  ? "bg-primary text-primary-foreground"
                  : "bg-secondary text-muted-foreground"
              }`}
              data-testid="button-type-all"
            >
              All Types
            </button>
            {availableTypes.map((type) => (
              <button
                key={type}
                onClick={() => setSelectedType(selectedType === type ? null : type)}
                className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors capitalize ${
                  selectedType === type
                    ? "bg-primary text-primary-foreground"
                    : "bg-secondary text-muted-foreground"
                }`}
                data-testid={`button-type-${type}`}
              >
                {type}
              </button>
            ))}
          </div>
        </div>

        {isLoading ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3">
            {Array.from({ length: 18 }).map((_, i) => (
              <PokemonCardSkeleton key={i} />
            ))}
          </div>
        ) : filteredPokemon.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-center">
            <Shield className="w-12 h-12 text-muted-foreground/30 mb-4" />
            <h3 className="text-lg font-semibold text-foreground mb-1" data-testid="text-empty-title">
              No Pokemon Found
            </h3>
            <p className="text-sm text-muted-foreground max-w-sm">
              Try adjusting your search or type filter to find what you're looking for.
            </p>
            <Button
              variant="secondary"
              className="mt-4"
              onClick={() => {
                setSearchQuery("");
                setSelectedType(null);
              }}
              data-testid="button-clear-filters"
            >
              Clear Filters
            </Button>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3">
            {filteredPokemon.map((p) => (
              <PokemonCard key={p.id} pokemon={p} />
            ))}
          </div>
        )}
      </div>

      <footer className="border-t border-border mt-12 py-6">
        <div className="max-w-7xl mx-auto px-4 text-center">
          <p className="text-xs text-muted-foreground">
            Gen-1 Fantasy Pokemon League Manager &middot; Data from PokeAPI &middot; Generation I (Kanto)
          </p>
        </div>
      </footer>
    </div>
  );
}
