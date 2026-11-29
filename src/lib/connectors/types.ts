/**
 * A Connector is any source of zone people counts: the simulator today, the
 * on-site camera agent, turnstiles or sensors tomorrow. Every connector's
 * readings go through the same ingestion path (`ingestReadings`), which
 * validates them and computes occupancy and level on the server. Connectors
 * never send colours.
 */

export type SourceType = "simulated" | "camera_agent" | "turnstile" | "sensor";

export interface Reading {
  zone_id: string;
  /** ISO-8601 timestamp of the measurement (5-minute slot start). */
  ts: string;
  /** Raw people count seen by the source. */
  people_count: number;
  confidence?: number | null;
}

export interface ConnectorCapabilities {
  /** Seconds between readings. */
  interval_s?: number;
  /** "all" or the list of zone ids this source can measure. */
  zones?: "all" | string[];
  [key: string]: unknown;
}

export interface Connector {
  /** data_sources.id */
  id: string;
  type: SourceType;
  capabilities: ConnectorCapabilities;
  collect(): Promise<Reading[]>;
}
