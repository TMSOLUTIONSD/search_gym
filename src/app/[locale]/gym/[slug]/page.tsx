import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { setRequestLocale } from "next-intl/server";
import { SiteHeader } from "@/components/site-header";
import { GymLive } from "@/components/gym/gym-live";
import { PeakHours } from "@/components/peak/peak-hours";
import { getGymView, listGyms } from "@/lib/data/gyms";
import { getPeakHours } from "@/lib/data/peak-hours";
import { todayIn } from "@/lib/peak-hours";
import type { Locale } from "@/i18n/routing";

export async function generateMetadata({ params }: PageProps<"/[locale]/gym/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const gym = await getGymView(slug);
  return gym ? { title: `${gym.name} · Search Gym` } : {};
}

export default async function GymPage({ params }: PageProps<"/[locale]/gym/[slug]">) {
  const { locale, slug } = await params;
  setRequestLocale(locale as Locale);
  const [gym, gyms] = await Promise.all([getGymView(slug), listGyms()]);
  if (!gym) notFound();
  const peak = await getPeakHours(gym.id);
  const today = todayIn(peak?.timezone ?? "Europe/Madrid");

  return (
    <>
      <SiteHeader />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-6">
        <GymLive key={gym.id} initial={gym} gyms={gyms} />
        {peak && (
          <div className="mt-8">
            <PeakHours key={gym.id} data={peak} initialDay={today} />
          </div>
        )}
      </main>
    </>
  );
}
