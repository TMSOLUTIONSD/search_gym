import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { ZoneEditor } from "@/components/admin/zone-editor";
import { requireAdminPage } from "@/lib/admin/auth";
import { adminGetGym } from "@/lib/admin/data";

export default async function CameraEditorPage({ params }: PageProps<"/[locale]/admin/gyms/[id]/cameras/[cameraId]">) {
  await requireAdminPage();
  const { id, cameraId } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const data = await adminGetGym(id);
  const camera = data?.cameras.find((c) => c.id === cameraId);
  if (!data || !camera) notFound();
  const t = await getTranslations("Admin");

  return (
    <div className="grid gap-4">
      <Link href={`/admin/gyms/${id}`} className="text-sm font-medium underline underline-offset-4">
        ← {data.gym.name}
      </Link>
      <h1 className="text-2xl font-bold">{t("editor.title", { camera: camera.name })}</h1>
      <ZoneEditor key={camera.id} gymId={id} camera={camera} cameras={data.cameras} zones={data.zones} />
    </div>
  );
}
