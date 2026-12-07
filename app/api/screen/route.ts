import path from "node:path";

import { InferenceSession, Tensor } from "onnxruntime-node";

import { card } from "@/lib/card";
import { crossSiteResponse } from "@/lib/guard";
import type { Camera, ScoreResponse } from "@/lib/types";

const PIXELS = 224 * 224 * 3;
const MAX_BODY = 400_000;
const MAX_IN_FLIGHT = 2;

let inFlight = 0;
const sessions = new Map<Camera, Promise<InferenceSession>>();

function weightPath(camera: Camera): string {
  const file = camera === "clinical" ? "clinical.onnx" : "dermoscopy.onnx";
  return path.join(process.cwd(), "public", "model", file);
}

function sessionFor(camera: Camera): Promise<InferenceSession> {
  const existing = sessions.get(camera);
  if (existing) return existing;
  const created = InferenceSession.create(weightPath(camera), {
    executionProviders: ["cpu"],
  });
  sessions.set(camera, created);
  return created;
}

function sigmoid(logit: number): number {
  return 1 / (1 + Math.exp(-logit));
}

export async function POST(request: Request) {
  const blocked = crossSiteResponse(request);
  if (blocked) return blocked;

  const declared = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(declared) && declared > MAX_BODY) {
    return Response.json({ error: "That upload is too large." }, { status: 413 });
  }

  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) {
    return Response.json({ error: "Send a JSON body." }, { status: 415 });
  }

  if (!card.ready || !card.modalities) {
    return Response.json(
      { error: "The scoring model is not on this server yet." },
      { status: 503 },
    );
  }

  if (inFlight >= MAX_IN_FLIGHT) {
    return Response.json(
      { error: "The model is busy with other photos. Try again in a moment." },
      { status: 429 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "The request was not valid JSON." }, { status: 400 });
  }

  if (!body || typeof body !== "object") {
    return Response.json({ error: "Missing photo data." }, { status: 400 });
  }

  const modality = (body as { modality?: unknown }).modality;
  const pixels = (body as { pixels?: unknown }).pixels;
  if (modality !== "clinical" && modality !== "dermoscopy") {
    return Response.json({ error: "Choose a phone photo or a dermoscopy photo." }, { status: 400 });
  }
  if (typeof pixels !== "string" || pixels.length === 0 || pixels.length > 220_000) {
    return Response.json({ error: "The photo data was not the expected size." }, { status: 400 });
  }

  let bytes: Buffer;
  try {
    bytes = Buffer.from(pixels, "base64");
  } catch {
    return Response.json({ error: "The photo data could not be read." }, { status: 400 });
  }
  if (bytes.length !== PIXELS) {
    return Response.json(
      { error: "The photo has to be a 224 by 224 color square." },
      { status: 400 },
    );
  }

  const report = card.modalities[modality];
  inFlight += 1;
  try {
    const floats = new Float32Array(PIXELS);
    for (let i = 0; i < PIXELS; i += 1) floats[i] = bytes[i]!;
    const tensor = new Tensor("float32", floats, [1, 3, 224, 224]);
    const session = await sessionFor(modality);
    const output = await session.run({ image: tensor });
    const logitTensor = output.logit;
    const logit = Number(logitTensor?.data?.[0]);
    if (!Number.isFinite(logit)) {
      return Response.json({ error: "The model did not return a score." }, { status: 500 });
    }
    const score = sigmoid(logit);
    const payload: ScoreResponse = {
      modality,
      score,
      threshold: report.threshold,
      above: score >= report.threshold,
      dataset: report.dataset,
      testAuc: report.test.auc,
      testN: report.test.n,
      testPositives: report.test.positives,
      testSensitivity: report.test.sensitivity,
      testSpecificity: report.test.specificity,
    };
    return Response.json(payload);
  } catch (error) {
    const message = error instanceof Error ? error.message : "unknown error";
    console.error("score failed", message);
    return Response.json(
      { error: "The model could not score that photo." },
      { status: 500 },
    );
  } finally {
    inFlight -= 1;
  }
}
