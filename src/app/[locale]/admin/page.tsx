import { getTranslations } from "next-intl/server";
import { Plus } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { requireAdminPage } from "@/lib/admin/auth";
import { adminListGyms } from "@/lib/admin/data";
import { cn } from "@/lib/utils";

export default async function AdminHome() {
  await requireAdminPage();
  const t = await getTranslations("Admin");
  const gyms = await adminListGyms();
  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{t("gyms.title")}</h1>
          <p className="text-sm text-muted-foreground">{t("internalNote")}</p>
        </div>
        <Link
          href="/admin/gyms/new"
          className="inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground"
        >
          <Plus className="size-4" aria-hidden="true" /> {t("gyms.new")}
        </Link>
      </div>
      {gyms.length === 0 ? (
        <p className="mt-6 rounded-2xl border bg-card p-5 text-muted-foreground">{t("gyms.empty")}</p>
      ) : (
        <ul className="mt-6 grid gap-3">
          {gyms.map((g) => (
            <li key={g.id} className="flex flex-wrap items-center gap-3 rounded-2xl border bg-card p-4">
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{g.name}</p>
                <p className="text-sm text-muted-foreground">
                  {g.district} · {g.city} · {t("gyms.summary", { zones: g.zones, cameras: g.cameras })}
                </p>
              </div>
              <span
                className={cn(
                  "rounded-full border px-2 py-0.5 text-xs font-medium",
                  g.is_active ? "bg-level-green-soft text-level-green-ink" : "bg-level-gray-soft text-level-gray-ink",
                )}
              >
                {g.is_active ? t("gyms.active") : t("gyms.inactive")}
              </span>
              <Link href={`/admin/gyms/${g.id}`} className="font-medium text-primary underline underline-offset-4">
                {t("gyms.edit")}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
