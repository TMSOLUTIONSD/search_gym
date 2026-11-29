import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { LiveClock } from "./live-clock";
import { LocaleSwitcher } from "./locale-switcher";

export async function SiteHeader({ children }: { children?: React.ReactNode }) {
  const t = await getTranslations("Header");
  return (
    <header className="sticky top-0 z-30 border-b bg-card/95 backdrop-blur supports-[backdrop-filter]:bg-card/80">
      <div className="mx-auto flex max-w-3xl flex-col gap-3 px-4 py-3">
        <div className="flex items-center justify-between gap-2">
          <LiveClock liveLabel={t("live")} />
          <div className="flex shrink-0 items-center gap-2">
            <Link href="/" className="text-right leading-tight">
              <span className="block text-xs font-extrabold tracking-wide whitespace-nowrap min-[400px]:text-sm">{t("brand")}</span>
              <span className="block text-[0.7rem] font-semibold tracking-wide text-primary">{t("city")}</span>
              <span className="sr-only"> · {t("home")}</span>
            </Link>
            <LocaleSwitcher />
          </div>
        </div>
        {children}
      </div>
    </header>
  );
}
