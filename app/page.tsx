import Link from "next/link";

import { Disclaimer } from "@/components/disclaimer";
import { buttonVariants } from "@/components/ui/button";
import { card, formatAuc, formatPercent } from "@/lib/card";
import { cn } from "cn";

export default function HomePage() {
  const phone = card.ready ? card.modalities?.clinical : null;
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-16 px-4 py-12 sm:py-16">
      <section className="max-w-3xl">
        <p className="text-sm font-medium tracking-wide text-primary uppercase">
          Research prototype
        </p>
        <h1 className="mt-3 text-4xl leading-[1.05] text-balance sm:text-6xl">
          The dermatoscope teaches it. A phone photo is what you use.
        </h1>
        <p className="mt-5 max-w-2xl text-lg leading-relaxed text-muted-foreground">
          Most people will never own a dermatoscope. Dermbridge is trained on both
          kinds of pictures anyway: smartphone photos of lesions, and the
          close-up dermoscopic images dermatologists use. When you screen a spot,
          the phone photo is enough. A dermoscopic picture is a second reading,
          only if you already have one.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link
            href="/screen"
            className={cn(buttonVariants({ size: "lg" }), "h-11 px-5 text-base")}
          >
            Screen a photo
          </Link>
          <Link
            href="/method"
            className={cn(buttonVariants({ variant: "outline", size: "lg" }), "h-11 px-5 text-base")}
          >
            How the training works
          </Link>
        </div>
      </section>

      <Disclaimer />

      <section className="grid gap-4 md:grid-cols-3">
        <article className="rounded-2xl border border-border bg-card p-5">
          <h2 className="text-xl">Two cameras in training</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            A shared visual trunk sees both smartphone photos and dermoscopy.
            Each camera keeps its own score, because the pictures are not paired
            views of the same lesion.
          </p>
        </article>
        <article className="rounded-2xl border border-border bg-card p-5">
          <h2 className="text-xl">One camera at home</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            The phone score does not need a dermatoscope. That is the pathway
            the checkpoint was chosen for.
          </p>
        </article>
        <article className="rounded-2xl border border-border bg-card p-5">
          <h2 className="text-xl">A score, with the test next to it</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            {phone ? (
              <>
                On held-out smartphone photos from the same study, ROC AUC is {formatAuc(phone.test.auc)}.
                At the screening line, sensitivity is {formatPercent(phone.test.sensitivity)} and
                specificity is {formatPercent(phone.test.specificity)}. That is not a new-clinic result.
              </>
            ) : (
              <>Held-out accuracy is printed beside every score. Nothing here is a clearance.</>
            )}
          </p>
        </article>
      </section>

      <section className="grid gap-8 md:grid-cols-[1.1fr_0.9fr] md:items-start">
        <div>
          <h2 className="text-3xl">What you actually do</h2>
          <ol className="mt-4 flex flex-col gap-4 text-base leading-relaxed">
            <li>
              <span className="font-medium">1. Photograph one lesion.</span>{" "}
              <span className="text-muted-foreground">
                Even light, no beauty filter, the spot filling the frame. Hair, ink marks, and rulers can confuse the score.
              </span>
            </li>
            <li>
              <span className="font-medium">2. Add dermoscopy only if you have it.</span>{" "}
              <span className="text-muted-foreground">
                It produces a separate number. The two scores are not blended into a false sense of agreement.
              </span>
            </li>
            <li>
              <span className="font-medium">3. Read the line, then decide on a real visit.</span>{" "}
              <span className="text-muted-foreground">
                The screening line was set to catch more suspicious lesions, which means it also flags benign ones.
              </span>
            </li>
          </ol>
        </div>
        <aside className="rounded-2xl bg-primary px-5 py-6 text-primary-foreground">
          <h2 className="text-2xl text-primary-foreground">What the number is</h2>
          <p className="mt-3 text-sm leading-relaxed text-primary-foreground/90">
            The score runs from 0 to 100. Higher means the photo looks more like
            the malignant and precancerous cases in the training sets: melanoma,
            basal cell carcinoma, squamous cell carcinoma, and actinic keratosis.
            It is not the chance that you have cancer, and it says nothing about
            a lesion the camera did not see.
          </p>
        </aside>
      </section>
    </main>
  );
}
