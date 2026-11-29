import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import { notFound } from "next/navigation";
import { hasLocale, NextIntlClientProvider } from "next-intl";
import { getMessages, getTranslations, setRequestLocale } from "next-intl/server";
import { pickMessages, PUBLIC_NAMESPACES } from "@/i18n/client-messages";
import { routing } from "@/i18n/routing";
import "../globals.css";

// `subsets` only decides what is preloaded: Cyrillic still loads on demand
// (unicode-range) for Russian. Monospace digits use the system font.
const sans = Inter({ subsets: ["latin"], variable: "--font-sans-face", display: "swap" });

export async function generateMetadata({ params }: LayoutProps<"/[locale]">): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale: hasLocale(routing.locales, locale) ? locale : routing.defaultLocale, namespace: "Meta" });
  return { title: t("title"), description: t("description") };
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#ffffff",
};

export default async function LocaleLayout({ children, params }: LayoutProps<"/[locale]">) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  // Only the namespaces public pages use are sent to the browser.
  const messages = pickMessages(await getMessages(), PUBLIC_NAMESPACES);

  return (
    <html lang={locale} className={`${sans.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        <NextIntlClientProvider messages={messages}>{children}</NextIntlClientProvider>
      </body>
    </html>
  );
}
