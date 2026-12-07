import raw from "@/model/card.json";

export type Metrics = {
  n: number;
  positives: number;
  auc: number | null;
  averagePrecision: number | null;
  sensitivity: number | null;
  specificity: number | null;
  tp: number | null;
  fp: number | null;
  tn: number | null;
  fn: number | null;
};

export type ModalityCard = {
  label: string;
  dataset: string;
  threshold: number;
  rule: string;
  validation: Metrics;
  test: Metrics;
};

export type Card = {
  ready: boolean;
  generatedAt?: string | null;
  imageSize: number;
  architecture?: string;
  fusion?: string;
  selection?: string;
  split?: string;
  epochsRan?: number;
  seconds?: number;
  modalities?: {
    clinical: ModalityCard;
    dermoscopy: ModalityCard;
  } | null;
  counts?: {
    clinical: Record<string, { n: number; positives: number; negatives: number }>;
    dermoscopy: Record<string, { n: number; positives: number; negatives: number }>;
  };
  fitzpatrick?: Record<string, number>;
  hamLabelSource?: Record<string, number>;
  positiveClasses?: { clinical: string[]; dermoscopy: string[] };
  negativeClasses?: { clinical: string[]; dermoscopy: string[] };
  licenses?: { dataset: string; license: string; citation: string }[];
  population?: {
    padPatients: number;
    hamLesions: number;
    padImages: number;
    hamImages: number;
  };
  history?: {
    epoch: number;
    trainLoss: number;
    valAucClinical: number | null;
    valAucDermoscopy: number | null;
  }[];
};

export const card = raw as Card;

export function formatAuc(value: number | null | undefined): string {
  if (value == null || Number.isNaN(value)) return "—";
  return value.toFixed(3);
}

export function formatPercent(value: number | null | undefined): string {
  if (value == null || Number.isNaN(value)) return "—";
  return `${(value * 100).toFixed(1)}%`;
}

export function formatPacific(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const formatted = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Los_Angeles",
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(iso));
  return `${formatted} Pacific`;
}
