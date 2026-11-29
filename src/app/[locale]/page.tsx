import { getTranslations, setRequestLocale } from "next-intl/server";
import { SiteHeader } from "@/components/site-header";
import { Link } from "@/i18n/navigation";
import { listGyms } from "@/lib/data/gyms";
import type { Locale } from "@/i18n/routing";

// Temporary list — replaced by search + map + list in Phase 4.
export default async function HomePage({ params }: PageProps<"/[locale]">) {
  const { locale } = await params;
  setRequestLocale(locale as Locale);
  const t = await getTranslations("Home");
  const gyms = await listGyms();

  return (
    <>
      <SiteHeader />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-6">
        <h1 className="text-2xl font-bold">{t("title")}</h1>
        <p className="mt-2 text-muted-foreground">{t("skeletonNotice")}</p>
        <ul className="mt-4 grid gap-2">
          {gyms.map((g) => (
            <li key={g.slug}>
              <Link href={`/gym/${g.slug}`} className="block rounded-xl border bg-card p-4 hover:bg-muted">
                <span className="font-semibold">{g.name}</span>
                <span className="block text-sm text-muted-foreground">{g.district} · {g.city}</span>
              </Link>
            </li>
          ))}
        </ul>
      </main>
    </>
  );
}
