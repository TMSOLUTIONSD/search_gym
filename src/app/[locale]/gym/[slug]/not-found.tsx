import { getTranslations } from "next-intl/server";
import { SearchX } from "lucide-react";
import { Link } from "@/i18n/navigation";

export default async function GymNotFound() {
  const t = await getTranslations("Gym");
  const tc = await getTranslations("Common");
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col items-center px-4 py-16 text-center">
      <SearchX className="size-10 text-muted-foreground" aria-hidden="true" />
      <h1 className="mt-4 text-2xl font-bold">{t("notFoundTitle")}</h1>
      <p className="mt-2 text-muted-foreground">{t("notFoundText")}</p>
      <Link href="/" className="mt-6 font-medium text-primary underline underline-offset-4">
        {tc("back")}
      </Link>
    </main>
  );
}
