import { z } from "zod";

export const MAX_READINGS_PER_REQUEST = 1000;

export const readingSchema = z.object({
  zone_id: z.uuid(),
  ts: z.iso.datetime({ offset: true }),
  people_count: z.number().finite().min(0).max(10_000),
  confidence: z.number().min(0).max(1).nullish(),
});

export const ingestBodySchema = z
  .object({
    source_id: z.uuid(),
    readings: z.array(readingSchema).min(1).max(MAX_READINGS_PER_REQUEST),
  })
  .superRefine((body, ctx) => {
    const seen = new Set<string>();
    body.readings.forEach((r, i) => {
      const key = `${r.zone_id}|${Date.parse(r.ts)}`;
      if (seen.has(key)) {
        ctx.addIssue({ code: "custom", path: ["readings", i], message: "duplicate (zone_id, ts) in request" });
      }
      seen.add(key);
    });
  });

export type IngestBody = z.infer<typeof ingestBodySchema>;
