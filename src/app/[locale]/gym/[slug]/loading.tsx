import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-6" aria-busy="true">
      <div className="rounded-3xl border bg-card p-5 sm:p-7">
        <Skeleton className="h-7 w-48 rounded-full" />
        <Skeleton className="mt-4 h-9 w-3/4" />
        <Skeleton className="mt-3 h-5 w-full" />
        <Skeleton className="mt-5 h-10 w-full rounded-xl" />
        <Skeleton className="mt-4 h-11 w-full rounded-xl" />
        <Skeleton className="mt-8 h-20 w-full rounded-2xl" />
      </div>
      <Skeleton className="mt-8 h-8 w-64" />
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-44 rounded-2xl" />
        ))}
      </div>
    </main>
  );
}
