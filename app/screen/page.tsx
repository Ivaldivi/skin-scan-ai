import type { Metadata } from "next";

import { Disclaimer } from "@/components/disclaimer";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";

import { Screener } from "./screener";

export const metadata: Metadata = {
  title: "Screen a photo",
  description:
    "Score a smartphone or dermoscopic photo of one skin lesion. Research prototype, not a diagnosis.",
};

const checks = [
  {
    value: "asymmetry",
    title: "Asymmetry",
    body: "One half of the lesion does not match the other in shape or color.",
  },
  {
    value: "border",
    title: "Border",
    body: "The edge is ragged, notched, or fading rather than a smooth oval.",
  },
  {
    value: "color",
    title: "Color",
    body: "More than one shade of brown, black, red, white, or blue inside the same lesion.",
  },
  {
    value: "diameter",
    title: "Diameter",
    body: "Larger than about 6 millimeters, roughly the size of a pencil eraser. Smaller lesions can still be serious.",
  },
  {
    value: "evolving",
    title: "Evolving",
    body: "Any change in size, shape, color, or symptoms. A new spot that looks different from your other moles — the ugly duckling — belongs in this list too.",
  },
];

export default function ScreenPage() {
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-8 px-4 py-10">
      <div className="max-w-3xl">
        <h1 className="text-4xl leading-tight sm:text-5xl">Screen a lesion photo</h1>
        <p className="mt-3 text-lg leading-relaxed text-muted-foreground">
          Use a phone picture, a dermoscopic picture, or both. The model scores
          each camera with the pathway trained for that camera.
        </p>
      </div>
      <Disclaimer />
      <Screener />
      <section className="mt-4 max-w-3xl">
        <h2 className="text-2xl">What clinicians look for, in plain language</h2>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          The ABCDE list is a public teaching aid for melanoma, not a checklist this
          model computes, and not a rule that covers every skin cancer. Basal cell
          and squamous cell carcinomas often look like a sore that does not heal,
          a pearly bump, or a scaly patch.
        </p>
        <Accordion className="mt-4">
          {checks.map((item) => (
            <AccordionItem key={item.value} value={item.value}>
              <AccordionTrigger>{item.title}</AccordionTrigger>
              <AccordionContent>
                <p>{item.body}</p>
              </AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </section>
    </main>
  );
}
