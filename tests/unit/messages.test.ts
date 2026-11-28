import { describe, expect, it } from "vitest";
import es from "../../messages/es.json";
import en from "../../messages/en.json";
import ru from "../../messages/ru.json";

function keys(obj: unknown, prefix = ""): string[] {
  if (typeof obj !== "object" || obj === null) return [prefix];
  return Object.entries(obj).flatMap(([k, v]) => keys(v, prefix ? `${prefix}.${k}` : k));
}

describe("i18n catalogs", () => {
  const base = keys(es).sort();
  it.each([["en", en], ["ru", ru]])("%s has exactly the same keys as es", (_, catalog) => {
    expect(keys(catalog).sort()).toEqual(base);
  });
});
