export type Camera = "clinical" | "dermoscopy";

export type ScoreResponse = {
  modality: Camera;
  score: number;
  threshold: number;
  above: boolean;
  dataset: string;
  testAuc: number | null;
  testN: number | null;
  testPositives: number | null;
  testSensitivity: number | null;
  testSpecificity: number | null;
};
