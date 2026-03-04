import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

export function PokemonCardSkeleton() {
  return (
    <Card className="bg-card">
      <div className="p-4">
        <div className="flex items-start justify-between gap-1 mb-2">
          <div className="flex-1">
            <Skeleton className="h-3 w-8 mb-1" />
            <Skeleton className="h-4 w-20" />
          </div>
          <Skeleton className="h-5 w-12 rounded-full" />
        </div>

        <div className="flex justify-center py-3">
          <Skeleton className="w-24 h-24 rounded-full" />
        </div>

        <div className="space-y-2 mt-2">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="flex items-center gap-2">
              <Skeleton className="h-3 w-7" />
              <Skeleton className="h-3 w-7" />
              <Skeleton className="h-1.5 flex-1 rounded-full" />
            </div>
          ))}
        </div>

        <div className="flex items-center justify-between mt-3 pt-2 border-t border-border/50">
          <Skeleton className="h-3 w-8" />
          <Skeleton className="h-3 w-10" />
        </div>
      </div>
    </Card>
  );
}
