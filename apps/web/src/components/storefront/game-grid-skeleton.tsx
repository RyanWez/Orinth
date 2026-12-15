import { Skeleton } from "@orinth/ui";

export function GameGridSkeleton({ count = 8 }: { count?: number }) {
  return (
    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
      {Array.from({ length: count }).map((_, index) => (
        <div
          key={index}
          className="border-border bg-card flex flex-col overflow-hidden rounded-2xl border p-2.5"
        >
          <Skeleton className="aspect-[4/3] w-full rounded-xl" />
          <div className="space-y-2.5 px-1.5 pt-3 pb-1">
            <Skeleton className="h-3 w-16 rounded-md" />
            <Skeleton className="h-5 w-3/4 rounded-md" />
            <div className="border-border/60 flex items-center justify-between border-t pt-2.5">
              <div className="space-y-1">
                <Skeleton className="h-2.5 w-14 rounded-md" />
                <Skeleton className="h-4 w-20 rounded-md" />
              </div>
              <Skeleton className="size-8 rounded-full" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
