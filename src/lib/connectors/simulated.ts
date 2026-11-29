import { simulate, type OpeningHours, type ZoneKind } from "@/lib/simulator/simulate";
import type { Connector, ConnectorCapabilities, Reading } from "./types";

export interface SimulatedZone {
  id: string;
  kind: ZoneKind;
  capacity: number;
  correctionFactor: number;
  timezone: string;
  openingHours: OpeningHours;
}

/**
 * Produces the readings of the given zones for the given 5-minute slots.
 * Values come from the pure `simulate()` function, so generating a slot twice
 * yields identical readings.
 */
export class SimulatedConnector implements Connector {
  readonly type = "simulated" as const;
  readonly capabilities: ConnectorCapabilities = { interval_s: 300, zones: "all" };

  constructor(
    readonly id: string,
    private readonly zones: SimulatedZone[],
    private readonly slots: number[],
    private readonly seed: string,
  ) {}

  async collect(): Promise<Reading[]> {
    const readings: Reading[] = [];
    for (const zone of this.zones) {
      for (const slot of this.slots) {
        const v = simulate(zone.id, slot, this.seed, {
          kind: zone.kind,
          capacity: zone.capacity,
          correctionFactor: zone.correctionFactor,
          timezone: zone.timezone,
          openingHours: zone.openingHours,
        });
        readings.push({
          zone_id: zone.id,
          ts: new Date(slot).toISOString(),
          people_count: v.peopleCount,
          confidence: v.confidence,
        });
      }
    }
    return readings;
  }
}
