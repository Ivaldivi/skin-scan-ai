"use client";

import { useRef, useState } from "react";

import { PhotoField, type PhotoHandle } from "@/components/photo-field";
import { Button } from "@/components/ui/button";
import { formatAuc, formatPercent } from "@/lib/card";
import type { Camera, ScoreResponse } from "@/lib/types";

type Reading = ScoreResponse & { soft: boolean };

export function Screener() {
  const phoneRef = useRef<PhotoHandle>(null);
  const scopeRef = useRef<PhotoHandle>(null);
  const [phoneOn, setPhoneOn] = useState(false);
  const [scopeOn, setScopeOn] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [readings, setReadings] = useState<Reading[] | null>(null);

  async function onScore() {
    setError(null);
    setReadings(null);
    const jobs: { camera: Camera; handle: PhotoHandle }[] = [];
    if (phoneOn && phoneRef.current) jobs.push({ camera: "clinical", handle: phoneRef.current });
    if (scopeOn && scopeRef.current) jobs.push({ camera: "dermoscopy", handle: scopeRef.current });
    if (jobs.length === 0) {
      setError("Add a phone photo, a dermoscopic photo, or both.");
      return;
    }
    setPending(true);
    try {
      const next: Reading[] = [];
      for (const job of jobs) {
        const pixels = job.handle.toPixels();
        if (!pixels) {
          throw new Error("One of the photos could not be prepared. Try replacing it.");
        }
        const soft = (job.handle.softness() ?? 99) < 1.6;
        const scored = await scorePhoto(pixels, job.camera);
        next.push({ ...scored, soft });
      }
      setReadings(next);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Scoring failed.");
    } finally {
      setPending(false);
    }
  }

  const aboveAny = readings?.some((reading) => reading.above) ?? false;

  return (
    <div className="flex flex-col gap-8">
      <div className="grid gap-8 lg:grid-cols-2">
        <PhotoField
          ref={phoneRef}
          title="Phone or regular camera"
          hint="This is the photo the model is built to use on its own. Crop until one lesion fills the frame."
          onPresence={setPhoneOn}
        />
        <PhotoField
          ref={scopeRef}
          title="Dermoscopy, if you have it"
          hint="Optional. A dermatoscope photo gets its own score. It is not required, and it is not averaged with the phone score."
          onPresence={setScopeOn}
        />
      </div>
      <div className="flex flex-col items-start gap-3">
        <Button
          type="button"
          size="lg"
          className="h-11 px-5 text-base"
          disabled={pending || (!phoneOn && !scopeOn)}
          onClick={() => void onScore()}
        >
          {pending ? "Scoring…" : phoneOn && scopeOn ? "Score both photos" : "Score this photo"}
        </Button>
        <p className="max-w-xl text-sm leading-relaxed text-muted-foreground">
          A 224 pixel square from the photo is sent so the model can score it. The picture is
          not saved and is not added to the training set.
        </p>
      </div>
      {error ? (
        <p className="rounded-xl border border-destructive/30 bg-card px-4 py-3 text-sm text-destructive" role="alert">
          {error}
        </p>
      ) : null}
      <div aria-live="polite" className="flex flex-col gap-4">
        {readings?.map((reading) => (
          <ScoreCard key={reading.modality} reading={reading} />
        ))}
        {readings && readings.length === 2 ? (
          <p className="text-sm leading-relaxed text-muted-foreground">
            {aboveAny
              ? "At least one camera is at or above its screening line. These are two separate readings. The higher one is the cautious reading, because a warning is not averaged away."
              : "Both cameras are under their screening lines. That still does not clear the lesion."}
          </p>
        ) : null}
      </div>
    </div>
  );
}

function ScoreCard({ reading }: { reading: Reading }) {
  const scorePct = Math.round(reading.score * 1000) / 10;
  const linePct = Math.round(reading.threshold * 1000) / 10;
  const title = reading.modality === "clinical" ? "Phone-photo score" : "Dermoscopy score";
  return (
    <article className="rounded-2xl border border-border bg-card p-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h3 className="text-2xl">{title}</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            {reading.above ? "At or above the screening line." : "Under the screening line."}{" "}
            This is not a diagnosis of cancer, and it is not a clearance.
          </p>
        </div>
        <p className="font-heading text-4xl tabular-nums tracking-tight">
          {scorePct.toFixed(1)}
          <span className="ml-1 text-base text-muted-foreground">/ 100</span>
        </p>
      </div>
      <div className="mt-5">
        <div
          className="relative h-3 rounded-full bg-muted"
          role="img"
          aria-label={`${title} ${scorePct.toFixed(1)} out of 100. Screening line at ${linePct.toFixed(1)}.`}
        >
          <div
            className="absolute inset-y-0 left-0 rounded-full"
            style={{
              width: `${Math.min(scorePct, 100)}%`,
              background: reading.above ? "var(--above)" : "var(--primary)",
            }}
          />
          <div
            className="absolute top-[-5px] h-6 w-0.5 bg-foreground"
            style={{ left: `calc(${Math.min(linePct, 100)}% - 1px)` }}
            title={`Screening line ${linePct.toFixed(1)}`}
          />
        </div>
        <div className="mt-2 flex justify-between text-xs text-muted-foreground">
          <span>0, further from the suspicious training cases</span>
          <span>Line at {linePct.toFixed(1)}</span>
        </div>
      </div>
      {reading.soft ? (
        <p className="mt-4 text-sm text-muted-foreground">
          This crop looks very smooth. If the photo is blurry or the lesion is tiny in the frame,
          retake it in brighter light before you put weight on the number.
        </p>
      ) : null}
      <p className="mt-4 text-sm leading-relaxed text-muted-foreground">
        Held-out {reading.dataset} photos from the same study, kept out of training
        (n = {reading.testN ?? "—"}, suspicious = {reading.testPositives ?? "—"}, benign ={" "}
        {reading.testN != null && reading.testPositives != null
          ? reading.testN - reading.testPositives
          : "—"}
        ). ROC AUC was {formatAuc(reading.testAuc)}. At this screening line, sensitivity was{" "}
        {formatPercent(reading.testSensitivity)} and specificity was{" "}
        {formatPercent(reading.testSpecificity)}. Same-study patients are not a new clinic
        or a new phone, so this is a ceiling, not a promise about the next photo you take.
      </p>
      {reading.threshold >= 0.75 ? (
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
          On this camera the suspicious and benign scores separate toward opposite
          ends of the scale, so the screening line sits high. A mid-range score can
          still be under the line.
        </p>
      ) : null}
      <p className="mt-3 text-sm leading-relaxed">
        {reading.above
          ? "Arrange a visit with a dermatologist to look at the lesion itself. Do not wait on this score if it is changing or bleeding."
          : "A lower score is not reassurance. See a dermatologist if the spot is new, changing, symptomatic, or worrying you."}
      </p>
    </article>
  );
}

async function scorePhoto(pixels: Uint8Array, modality: Camera): Promise<ScoreResponse> {
  const response = await fetch("/api/screen", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ modality, pixels: bytesToBase64(pixels) }),
  });
  const data = (await response.json()) as ScoreResponse & { error?: string };
  if (!response.ok) {
    throw new Error(data.error || "Scoring failed.");
  }
  return data;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunk = 0x8000;
  for (let index = 0; index < bytes.length; index += chunk) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunk));
  }
  return btoa(binary);
}
