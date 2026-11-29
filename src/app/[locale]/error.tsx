"use client";

import { CloudOff } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";

export default function LocaleError({ retry }: { error: unknown; retry: () => void }) {
  const t = useTranslations("Error");
  const tc = useTranslations("Common");
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col items-center px-4 py-16 text-center">
      <CloudOff className="size-10 text-muted-foreground" aria-hidden="true" />
      <h1 className="mt-4 text-2xl font-bold">{t("title")}</h1>
      <p className="mt-2 text-muted-foreground">{t("text")}</p>
      <Button className="mt-6" onClick={() => retry()}>
        {tc("retry")}
      </Button>
    </main>
  );
}
