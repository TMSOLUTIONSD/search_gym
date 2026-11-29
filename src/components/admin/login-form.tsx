"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { signIn, type SignInState } from "@/lib/admin/actions";

export function LoginForm() {
  const t = useTranslations("Admin.login");
  const [state, action, pending] = useActionState<SignInState, FormData>(signIn, null);
  return (
    <form action={action} className="mt-6 grid gap-4 rounded-2xl border bg-card p-5">
      <div className="grid gap-1.5">
        <Label htmlFor="email">{t("email")}</Label>
        <Input id="email" name="email" type="email" autoComplete="username" required />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="password">{t("password")}</Label>
        <Input id="password" name="password" type="password" autoComplete="current-password" required />
      </div>
      {state?.error && (
        <p role="alert" className="text-sm text-level-red-ink">
          {t(state.error === "notAdmin" ? "notAdmin" : "error")}
        </p>
      )}
      <Button type="submit" disabled={pending} className="h-10">
        {t("submit")}
      </Button>
    </form>
  );
}
