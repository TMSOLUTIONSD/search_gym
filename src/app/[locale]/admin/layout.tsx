import type { Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getMessages, getTranslations } from "next-intl/server";
import { ADMIN_NAMESPACES, pickMessages } from "@/i18n/client-messages";
import { Link } from "@/i18n/navigation";
import { LocaleSwitcher } from "@/components/locale-switcher";
import { getAdmin } from "@/lib/admin/auth";
import { signOut } from "@/lib/admin/actions";

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function AdminLayout({ children }: LayoutProps<"/[locale]/admin">) {
  const t = await getTranslations("Admin");
  const th = await getTranslations("Header");
  const admin = await getAdmin();
  const messages = pickMessages(await getMessages(), ADMIN_NAMESPACES);
  return (
    <NextIntlClientProvider messages={messages}>
      <header className="border-b bg-card">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <Link href="/admin" className="leading-tight">
            <span className="block text-sm font-extrabold tracking-wide">{th("brand")}</span>
            <span className="block text-xs font-semibold text-primary">{t("title")}</span>
          </Link>
          <div className="flex items-center gap-3 text-sm">
            {admin && (
              <>
                <span className="hidden text-muted-foreground sm:inline">{t("signedInAs", { email: admin.email ?? "" })}</span>
                <form action={signOut}>
                  <button type="submit" className="font-medium underline underline-offset-4">
                    {t("signOut")}
                  </button>
                </form>
              </>
            )}
            <LocaleSwitcher />
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6">{children}</main>
    </NextIntlClientProvider>
  );
}
