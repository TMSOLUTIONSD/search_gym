import Image from "next/image";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { LiveClock } from "./live-clock";
import { LocaleSwitcher } from "./locale-switcher";

export async function SiteHeader({ children }: { children?: React.ReactNode }) {
  const t = await getTranslations("Header");
  return (
    <header className="metal-divider sticky top-0 z-30 bg-background/80 backdrop-blur-xl backdrop-saturate-150">
      <div className="mx-auto flex max-w-3xl flex-col gap-3 px-4 py-2.5">
        <div className="flex items-center justify-between gap-2">
          <Link href="/" className="flex min-w-0 items-center gap-2.5 rounded-full focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none">
            <span className="metal-ring inline-flex shrink-0">
              <Image
                src="/brand/logo-search-gym-192.png"
                alt=""
                width={40}
                height={40}
                priority
                className="size-9 rounded-full min-[400px]:size-10"
              />
            </span>
            <span className="flex min-w-0 flex-col leading-tight">
              <span className="truncate text-[1.0625rem] font-bold tracking-tight">{t("brand")}</span>
              <span className="text-xs text-muted-foreground">{t("city")}</span>
              <span className="sr-only"> · {t("home")}</span>
            </span>
          </Link>
          <div className="flex shrink-0 items-center gap-2">
            <LiveClock liveLabel={t("live")} />
            <LocaleSwitcher />
          </div>
        </div>
        {children}
      </div>
    </header>
  );
}
