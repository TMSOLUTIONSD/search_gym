import { getTranslations, setRequestLocale } from "next-intl/server";
import { SiteHeader } from "@/components/site-header";
import { Explorer } from "@/components/home/explorer";
import { listGyms } from "@/lib/data/gyms";
import type { Locale } from "@/i18n/routing";

export default async function HomePage({ params }: PageProps<"/[locale]">) {
  const { locale } = await params;
  setRequestLocale(locale as Locale);
  const t = await getTranslations("Home");
  const gyms = await listGyms();

  return (
    <>
      <SiteHeader />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-6">
        <h1 className="text-2xl font-bold tracking-tight">{t("title")}</h1>
        <p className="mt-1 mb-4 text-muted-foreground">{t("subtitle")}</p>
        <Explorer initialGyms={gyms} />
      </main>
    </>
  );
}
