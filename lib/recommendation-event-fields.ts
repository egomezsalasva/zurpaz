export type RecommendationEvent = {
  id: string;
  title: string;
  note: string;
  /** ISO timestamp — change went live at/after this instant. */
  occurredAt: string;
  promptIds: string[];
  createdAt: string;
  updatedAt: string;
};

export type EventImpactWindow = {
  mentioned: number;
  total: number;
  share: string;
  sampleCount: number;
};

export type EventImpact = {
  before: EventImpactWindow;
  after: EventImpactWindow;
  /** After − before in percentage points; null if either side has no answers. */
  deltaPp: number | null;
};
