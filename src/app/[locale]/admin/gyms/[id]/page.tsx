import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { CamerasPanel } from "@/components/admin/cameras-panel";
import { GymForm } from "@/components/admin/gym-form";
import { SourcesPanel } from "@/components/admin/sources-panel";
import { requireAdminPage } from "@/lib/admin/auth";
import { adminGetGym } from "@/lib/admin/data";

export default async function EditGymPage({ params }: PageProps<"/[locale]/admin/gyms/[id]">) {
  await requireAdminPage();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const data = await adminGetGym(id);
  if (!data) notFound();
  const t = await getTranslations("Admin");

  return (
    <div className="grid gap-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link href="/admin" className="text-sm font-medium underline underline-offset-4">← {t("back")}</Link>
        <Link href={`/gym/${data.gym.slug}`} className="text-sm font-medium text-primary underline underline-offset-4">
          {t("gyms.viewPublic")}
        </Link>
      </div>
      <div className="grid gap-4">
        <h1 className="text-2xl font-bold">{t("gymForm.titleEdit")} · {data.gym.name}</h1>
        <GymForm gym={data.gym} />
      </div>
      <CamerasPanel gymId={data.gym.id} cameras={data.cameras} zones={data.zones} />
      <SourcesPanel gymId={data.gym.id} sources={data.sources} />
    </div>
  );
}
