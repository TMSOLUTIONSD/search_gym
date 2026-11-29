import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-6" aria-busy="true">
      <Skeleton className="h-8 w-56" />
      <Skeleton className="mt-3 h-5 w-72" />
      <Skeleton className="mt-4 h-12 w-full rounded-xl" />
      <Skeleton className="mt-4 h-9 w-32 rounded-full" />
      <Skeleton className="mt-4 h-[42vh] min-h-64 w-full rounded-2xl" />
      {Array.from({ length: 3 }, (_, i) => (
        <Skeleton key={i} className="mt-3 h-20 w-full rounded-2xl" />
      ))}
    </main>
  );
}
