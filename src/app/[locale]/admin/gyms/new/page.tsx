import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { GymForm } from "@/components/admin/gym-form";
import { requireAdminPage } from "@/lib/admin/auth";

export default async function NewGymPage() {
  await requireAdminPage();
  const t = await getTranslations("Admin");
  return (
    <div className="grid gap-4">
      <Link href="/admin" className="text-sm font-medium underline underline-offset-4">← {t("back")}</Link>
      <h1 className="text-2xl font-bold">{t("gymForm.titleNew")}</h1>
      <GymForm />
    </div>
  );
}
