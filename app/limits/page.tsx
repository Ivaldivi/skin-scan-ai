import type { Metadata } from "next";

import { Disclaimer } from "@/components/disclaimer";
import {
  card,
  formatAuc,
  formatPacific,
  formatPercent,
  type Metrics,
  type ModalityCard,
} from "@/lib/card";

export const metadata: Metadata = {
  title: "Model card",
  description: "What Dermbridge was trained on, how it was tested, and where it fails.",
};

export default function LimitsPage() {
  const when = formatPacific(card.generatedAt);
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-10 px-4 py-10">
      <div className="max-w-3xl">
        <p className="text-sm font-medium tracking-wide text-primary uppercase">Model card</p>
        <h1 className="mt-2 text-4xl leading-tight sm:text-5xl">Limits, sources, and the numbers</h1>
        <p className="mt-4 text-lg leading-relaxed text-muted-foreground">
          This page is the record of the model behind the score. Read it before
          you treat a number as information about your skin.
        </p>
        {when ? <p className="mt-2 text-sm text-muted-foreground">Weights exported {when}.</p> : null}
      </div>

      <Disclaimer />

      {!card.ready || !card.modalities ? (
        <p className="rounded-2xl border border-border bg-card p-5 text-sm leading-relaxed">
          The held-out numbers are not in this build yet. Scoring stays off until
          the trained weights and this card are written together.
        </p>
      ) : (
        <>
          <section className="grid gap-4 md:grid-cols-2">
            <MetricPanel report={card.modalities.clinical} />
            <MetricPanel report={card.modalities.dermoscopy} />
          </section>

          <section className="max-w-3xl">
            <h2 className="text-3xl">Who is in the pictures</h2>
            <p className="mt-3 leading-relaxed text-muted-foreground">
              PAD-UFES-20 is smartphone photos collected in Brazil
              {card.population
                ? ` (${card.population.padImages.toLocaleString("en-US")} images, ${card.population.padPatients.toLocaleString("en-US")} patients)`
                : ""}
              . HAM10000 is dermoscopic images from Austria and Australia
              {card.population
                ? ` (${card.population.hamImages.toLocaleString("en-US")} images, ${card.population.hamLesions.toLocaleString("en-US")} lesions)`
                : ""}
              . The test patients were held out by person, but they still come from these
              same studies. That number is not performance on a new phone, a new country,
              or a clinic the model has never seen. HAM10000 does not record Fitzpatrick skin type. Published audits of
              HAM10000 and the broader ISIC archive find that darker skin is
              under-represented, so a phone score can be less reliable on skin the
              training photos rarely show. PAD-UFES-20 does record Fitzpatrick type,
              under the column name <span className="font-medium text-foreground">fitspatrick</span>.
              The counts below are every PAD photo used, not a claim about the population at large.
            </p>
            {card.fitzpatrick ? (
              <dl className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {["1", "2", "3", "4", "5", "6", "unknown"].map((key) => (
                  <div key={key} className="rounded-xl border border-border bg-card px-3 py-2">
                    <dt className="text-xs text-muted-foreground">
                      {key === "unknown" ? "Unrecorded" : `Type ${key}`}
                    </dt>
                    <dd className="font-heading text-2xl">{card.fitzpatrick?.[key] ?? 0}</dd>
                  </div>
                ))}
              </dl>
            ) : null}
            <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
              Fitzpatrick types 5 and 6 are almost absent in these counts. A score on
              darker skin is the situation this training set is least able to support.
            </p>
            {card.hamLabelSource ? (
              <p className="mt-4 text-sm leading-relaxed text-muted-foreground">
                HAM10000 ground truth is mixed. Counts by confirmation method:{" "}
                {Object.entries(card.hamLabelSource)
                  .map(([name, count]) => `${name} ${count.toLocaleString("en-US")}`)
                  .join(", ")}
                . Follow-up and consensus labels are not the same thing as a biopsy.
              </p>
            ) : null}
          </section>
        </>
      )}

      <section className="max-w-3xl">
        <h2 className="text-3xl">Where it fails</h2>
        <ul className="mt-3 flex list-disc flex-col gap-2 pl-5 leading-relaxed text-muted-foreground">
          <li>More than one lesion in the frame, or a lesion that is a small part of a wide photo.</li>
          <li>Blur, glare, heavy filters, tattoos, marker ink, hair, and rulers laid across the skin.</li>
          <li>Lesions that are ulcerated, crusted, or on palms, soles, nails, or mucosa. Those patterns are scarce here.</li>
          <li>Skin tones and body sites poorly covered by the two source clinics.</li>
          <li>Any diagnosis outside the seven HAM10000 categories and the six PAD-UFES-20 categories. This is not a general rash classifier.</li>
          <li>Change over time. The model sees one still photo. It cannot tell you a mole is evolving.</li>
        </ul>
      </section>

      <section className="max-w-3xl">
        <h2 className="text-3xl">Licenses</h2>
        <p className="mt-3 leading-relaxed text-muted-foreground">
          The weights are a non-commercial research demonstration. HAM10000 is
          CC BY-NC 4.0, so these weights are not for sale, advertising, or a
          clinical product. PAD-UFES-20 is CC BY 4.0. Training images are not
          shipped with the site.
        </p>
        <ul className="mt-3 flex flex-col gap-2 text-sm leading-relaxed text-muted-foreground">
          {(card.licenses ?? [
            {
              dataset: "PAD-UFES-20",
              license: "CC BY 4.0",
              citation: "Pacheco et al., Data in Brief, 2020. DOI: 10.17632/zr7vgbcyr2.1",
            },
            {
              dataset: "HAM10000",
              license: "CC BY-NC 4.0",
              citation: "Tschandl, Rosendahl, and Kittler, Scientific Data, 2018. DOI: 10.1038/sdata.2018.161",
            },
          ]).map((item) => (
            <li key={item.dataset}>
              <span className="font-medium text-foreground">{item.dataset}</span> ({item.license}). {item.citation}
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}

function MetricPanel({ report }: { report: ModalityCard }) {
  return (
    <article className="rounded-2xl border border-border bg-card p-5">
      <h2 className="text-2xl">{report.label}</h2>
      <p className="mt-1 text-sm text-muted-foreground">{report.dataset}</p>
      <p className="mt-4 font-heading text-4xl tabular-nums">
        {formatAuc(report.test.auc)}
        <span className="ml-2 text-base text-muted-foreground">test ROC AUC</span>
      </p>
      <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
        <Stat label="Test photos" value={String(report.test.n)} />
        <Stat label="Suspicious in test" value={String(report.test.positives)} />
        <Stat label="Sensitivity" value={formatPercent(report.test.sensitivity)} />
        <Stat label="Specificity" value={formatPercent(report.test.specificity)} />
        <Stat label="Average precision" value={formatAuc(report.test.averagePrecision)} />
        <Stat label="Screening line" value={report.threshold.toFixed(3)} />
      </dl>
      <p className="mt-4 text-sm leading-relaxed text-muted-foreground">{report.rule}</p>
      <Counts title="Validation, same line" metrics={report.validation} />
    </article>
  );
}

function Counts({ title, metrics }: { title: string; metrics: Metrics }) {
  return (
    <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
      {title}: n = {metrics.n}, suspicious = {metrics.positives}, sensitivity{" "}
      {formatPercent(metrics.sensitivity)}, specificity {formatPercent(metrics.specificity)},
      ROC AUC {formatAuc(metrics.auc)}. True positives {metrics.tp ?? "—"}, false positives{" "}
      {metrics.fp ?? "—"}, true negatives {metrics.tn ?? "—"}, false negatives {metrics.fn ?? "—"}.
    </p>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-medium text-foreground">{value}</dd>
    </div>
  );
}
