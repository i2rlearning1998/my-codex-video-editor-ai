// Phase 1 / M8: what My library needs from the cloud to keep its AI cards there (the Studio side is
// src/studio-mode/card-sync.ts). The standalone editor passes nothing and keeps cards in the browser only.
export interface CloudCard {
  /** The card's id in the One Library. */
  readonly id: string;
  /** The editor (video) the card was made in. */
  readonly videoId: string;
}
export interface CardSync {
  /** The cards of this editor (video), oldest first. */
  mine(): Promise<CloudCard[]>;
  /** Cards of the person's other editors (newest `limit`), for Import AI templates. */
  others(limit: number): Promise<CloudCard[]>;
  /** The hidden document of a card (a CreatorEntry). */
  doc(id: string): Promise<unknown>;
  /** Keep one more card; returns its id. Never replaces an earlier card. */
  push(entry: unknown, label: string, thumbnail?: string): Promise<string>;
  trash(id: string): Promise<void>;
  restore(id: string): Promise<void>;
  rename(id: string, name: string): Promise<void>;
}
