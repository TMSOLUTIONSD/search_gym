import { getLocale, getTranslations } from "next-intl/server";
import { redirect } from "@/i18n/navigation";
import { getAdmin } from "@/lib/admin/auth";
import { LoginForm } from "@/components/admin/login-form";

export default async function LoginPage() {
  if (await getAdmin()) redirect({ href: "/admin", locale: await getLocale() });
  const t = await getTranslations("Admin");
  return (
    <div className="mx-auto max-w-sm">
      <h1 className="text-2xl font-bold">{t("login.title")}</h1>
      <p className="mt-1 text-sm text-muted-foreground">{t("internalNote")}</p>
      <LoginForm />
    </div>
  );
}
