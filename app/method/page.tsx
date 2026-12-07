import type { Metadata } from "next";

import { card } from "@/lib/card";

export const metadata: Metadata = {
  title: "Method",
  description: "How Dermbridge trains on smartphone photos and dermoscopy, then scores a phone photo alone.",
};

export default function MethodPage() {
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-12 px-4 py-10">
      <div className="max-w-3xl">
        <p className="text-sm font-medium tracking-wide text-primary uppercase">Training</p>
        <h1 className="mt-2 text-4xl leading-tight sm:text-5xl">
          Both cameras teach the trunk. Only one has to show up later.
        </h1>
        <p className="mt-4 text-lg leading-relaxed text-muted-foreground">
          A dermatoscope shows pigment and vessels a phone camera smears together.
          The useful trick is to let those sharper pictures shape the features,
          while still demanding that a phone photo can be scored by itself.
        </p>
      </div>

      <section className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr] lg:items-center">
        <Diagram />
        <div className="flex flex-col gap-4 text-sm leading-relaxed text-muted-foreground">
          <p>
            <span className="font-medium text-foreground">Shared trunk.</span>{" "}
            MobileNetV3-Small starts from ImageNet. The early stages stay frozen,
            including their batch-norm statistics. The last stages are fine-tuned
            on both datasets, so dermoscopy and phone photos update the same filters.
          </p>
          <p>
            <span className="font-medium text-foreground">Separate scores.</span>{" "}
            PAD-UFES-20 phone photos and HAM10000 dermoscopic photos are not
            pictures of the same lesions. A fused head would be asked to judge a
            pair it never saw. Each camera has its own linear score instead.
          </p>
          <p>
            <span className="font-medium text-foreground">No average.</span>{" "}
            If you upload both, the site shows both numbers and points at the
            higher one. Averaging would hide a warning from either camera.
          </p>
        </div>
      </section>

      <section className="max-w-3xl">
        <h2 className="text-3xl">What “suspicious” means here</h2>
        <p className="mt-3 leading-relaxed text-muted-foreground">
          The positive class is not only invasive cancer. It includes actinic
          keratosis, a precancer, because the point of a screen is to send those
          lesions to a person. Benign labels are nevi, seborrheic and other benign
          keratoses, dermatofibroma, and vascular lesions.
        </p>
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <ClassList
            title="Phone photos, PAD-UFES-20"
            positive={card.positiveClasses?.clinical}
            negative={card.negativeClasses?.clinical}
            fallbackPositive={["Actinic keratosis", "Basal cell carcinoma", "Melanoma", "Squamous cell carcinoma"]}
            fallbackNegative={["Nevus", "Seborrheic keratosis"]}
          />
          <ClassList
            title="Dermoscopy, HAM10000"
            positive={card.positiveClasses?.dermoscopy}
            negative={card.negativeClasses?.dermoscopy}
            fallbackPositive={["Actinic keratosis and Bowen’s", "Basal cell carcinoma", "Melanoma"]}
            fallbackNegative={["Nevus", "Benign keratosis", "Dermatofibroma", "Vascular lesion"]}
          />
        </div>
      </section>

      <section className="max-w-3xl">
        <h2 className="text-3xl">How the line is chosen</h2>
        <p className="mt-3 leading-relaxed text-muted-foreground">
          {card.split ??
            "Lesions and patients are kept inside a single split, so two photos of one person are not both in training and in the test."}{" "}
          {card.selection ??
            "The saved checkpoint is the one with the best validation score on phone photos."}{" "}
          The screening line is picked on the validation photos: among thresholds
          that still catch at least 85% of suspicious lesions, the one with the
          highest specificity. The test set is scored once, after that choice, and
          those test numbers are what the screen shows beside a result.
        </p>
        {card.architecture ? (
          <p className="mt-3 leading-relaxed text-muted-foreground">{card.architecture}</p>
        ) : null}
      </section>
    </main>
  );
}

function ClassList({
  title,
  positive,
  negative,
  fallbackPositive,
  fallbackNegative,
}: {
  title: string;
  positive?: string[];
  negative?: string[];
  fallbackPositive: string[];
  fallbackNegative: string[];
}) {
  const pos = positive?.length ? positive : fallbackPositive;
  const neg = negative?.length ? negative : fallbackNegative;
  return (
    <div className="rounded-2xl border border-border bg-card p-4">
      <h3 className="text-lg">{title}</h3>
      <p className="mt-3 text-xs font-medium tracking-wide text-muted-foreground uppercase">
        Suspicious, including precancer
      </p>
      <ul className="mt-1 list-disc pl-4 text-sm leading-relaxed">
        {pos.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
      <p className="mt-3 text-xs font-medium tracking-wide text-muted-foreground uppercase">Benign</p>
      <ul className="mt-1 list-disc pl-4 text-sm leading-relaxed">
        {neg.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </div>
  );
}

function Diagram() {
  return (
    <svg viewBox="0 0 560 280" className="w-full rounded-2xl border border-border bg-card" role="img" aria-label="Diagram of a shared trunk with two camera-specific scores">
      <rect x="24" y="36" width="150" height="64" rx="14" fill="oklch(0.93 0.016 85)" />
      <text x="99" y="64" textAnchor="middle" fill="oklch(0.24 0.025 200)" fontSize="15" fontFamily="Georgia, serif">
        Phone photo
      </text>
      <text x="99" y="84" textAnchor="middle" fill="oklch(0.42 0.02 200)" fontSize="12">
        required at home
      </text>
      <rect x="24" y="168" width="150" height="64" rx="14" fill="oklch(0.93 0.016 85)" />
      <text x="99" y="196" textAnchor="middle" fill="oklch(0.24 0.025 200)" fontSize="15" fontFamily="Georgia, serif">
        Dermoscopy
      </text>
      <text x="99" y="216" textAnchor="middle" fill="oklch(0.42 0.02 200)" fontSize="12">
        optional later
      </text>
      <rect x="230" y="78" width="140" height="112" rx="16" fill="oklch(0.36 0.055 196)" />
      <text x="300" y="128" textAnchor="middle" fill="oklch(0.98 0.01 90)" fontSize="15" fontFamily="Georgia, serif">
        Shared trunk
      </text>
      <text x="300" y="150" textAnchor="middle" fill="oklch(0.92 0.02 90)" fontSize="12">
        trained on both
      </text>
      <rect x="420" y="36" width="116" height="64" rx="14" fill="oklch(0.46 0.04 70)" />
      <text x="478" y="74" textAnchor="middle" fill="oklch(0.2 0.03 70)" fontSize="14" fontFamily="Georgia, serif">
        Phone score
      </text>
      <rect x="420" y="168" width="116" height="64" rx="14" fill="oklch(0.46 0.04 70)" />
      <text x="478" y="206" textAnchor="middle" fill="oklch(0.2 0.03 70)" fontSize="14" fontFamily="Georgia, serif">
        Scope score
      </text>
      <path d="M174 68 H230" stroke="oklch(0.36 0.055 196)" strokeWidth="2" fill="none" />
      <path d="M174 200 H210 V134 H230" stroke="oklch(0.36 0.055 196)" strokeWidth="2" fill="none" />
      <path d="M370 110 H420" stroke="oklch(0.46 0.08 70)" strokeWidth="2" fill="none" />
      <path d="M370 158 H390 V200 H420" stroke="oklch(0.46 0.08 70)" strokeWidth="2" fill="none" />
    </svg>
  );
}
