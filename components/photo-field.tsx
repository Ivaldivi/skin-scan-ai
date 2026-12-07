"use client";

import {
  useEffect,
  useId,
  useImperativeHandle,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
  type Ref,
} from "react";

import { Button } from "@/components/ui/button";

const SIZE = 224;

export type PhotoHandle = {
  toPixels: () => Uint8Array | null;
  softness: () => number | null;
};

type Crop = { x: number; y: number; w: number; h: number };

type Props = {
  ref: Ref<PhotoHandle>;
  title: string;
  hint: string;
  onPresence: (present: boolean) => void;
};

export function PhotoField({ ref, title, hint, onPresence }: Props) {
  const inputId = useId();
  const imgRef = useRef<HTMLImageElement | null>(null);
  const loadedRef = useRef<HTMLImageElement | null>(null);
  const cropRef = useRef<Crop | null>(null);
  const dragRef = useRef<{ x: number; y: number } | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [crop, setCrop] = useState<Crop | null>(null);
  const [layout, setLayout] = useState<ImageLayout | null>(null);

  useEffect(() => {
    cropRef.current = crop;
  }, [crop]);

  useEffect(() => {
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [url]);

  useEffect(() => {
    const element = imgRef.current;
    if (!element || !url) return;
    const measure = () => {
      const rect = element.getBoundingClientRect();
      setLayout({
        width: rect.width,
        height: rect.height,
        naturalWidth: element.naturalWidth,
        naturalHeight: element.naturalHeight,
      });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [url, crop]);

  useImperativeHandle(ref, () => ({
    toPixels: () => drawSquare(loadedRef.current, cropRef.current),
    softness: () => {
      const pixels = drawSquare(loadedRef.current, cropRef.current);
      if (!pixels) return null;
      return edgeEnergy(pixels);
    },
  }));

  function clear() {
    setUrl(null);
    setCrop(null);
    setError(null);
    setLayout(null);
    loadedRef.current = null;
    onPresence(false);
  }

  async function takeFile(file: File) {
    setError(null);
    setCrop(null);
    const name = file.name.toLowerCase();
    if (file.type === "image/heic" || name.endsWith(".heic") || name.endsWith(".heif")) {
      setError("This is a HEIC photo. Save a JPEG copy from your camera roll and try that.");
      onPresence(false);
      return;
    }
    if (file.type && !["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setError("Use a JPEG, PNG, or WebP photo.");
      onPresence(false);
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      setError("That file is over 15 MB. Export a smaller JPEG.");
      onPresence(false);
      return;
    }
    const nextUrl = URL.createObjectURL(file);
    try {
      const image = await loadImage(nextUrl);
      if (image.naturalWidth < 64 || image.naturalHeight < 64) {
        URL.revokeObjectURL(nextUrl);
        setError("That photo is too small to score. Use one at least 64 pixels on each side.");
        onPresence(false);
        return;
      }
      loadedRef.current = image;
      setUrl((current) => {
        if (current) URL.revokeObjectURL(current);
        return nextUrl;
      });
      onPresence(true);
    } catch {
      URL.revokeObjectURL(nextUrl);
      setError("This browser could not read that file. Try a JPEG or PNG.");
      onPresence(false);
    }
  }

  function onPointerDown(event: PointerEvent<HTMLImageElement>) {
    const point = pointToFraction(event, event.currentTarget);
    if (!point) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = point;
    setCrop({ x: point.x, y: point.y, w: 0, h: 0 });
  }

  function onPointerMove(event: PointerEvent<HTMLImageElement>) {
    const start = dragRef.current;
    if (!start) return;
    const point = pointToFraction(event, event.currentTarget);
    if (!point) return;
    setCrop(boxFromPoints(start, point));
  }

  function onPointerUp(event: PointerEvent<HTMLImageElement>) {
    const start = dragRef.current;
    dragRef.current = null;
    if (!start) return;
    const point = pointToFraction(event, event.currentTarget) ?? start;
    const next = boxFromPoints(start, point);
    if (next.w < 0.04 || next.h < 0.04) setCrop(null);
    else setCrop(next);
  }

  const overlay = crop && layout ? overlayFromLayout(layout, crop) : null;

  return (
    <div className="flex flex-col gap-3">
      <div>
        <h2 className="text-xl text-foreground">{title}</h2>
        <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{hint}</p>
      </div>
      <div
        className="relative overflow-hidden rounded-2xl border border-dashed border-border bg-card"
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => {
          event.preventDefault();
          const file = event.dataTransfer.files?.[0];
          if (file) void takeFile(file);
        }}
      >
        {url ? (
          <div className="relative aspect-[4/3] bg-secondary/60">
            {/* The displayed bitmap is the user's own photo. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              ref={imgRef}
              src={url}
              alt="Selected lesion photo. Drag to crop around one lesion."
              draggable={false}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              className="h-full w-full touch-none object-contain select-none"
            />
            {overlay ? (
              <div
                className="pointer-events-none absolute border-2 border-primary bg-primary/15"
                style={overlay}
              />
            ) : null}
          </div>
        ) : (
          <label
            htmlFor={inputId}
            className="flex aspect-[4/3] cursor-pointer flex-col items-center justify-center gap-2 px-6 text-center"
          >
            <span className="font-medium text-foreground">Choose a photo</span>
            <span className="max-w-xs text-sm text-muted-foreground">
              Or drop a JPEG, PNG, or WebP here. One lesion, filling the frame, in even light.
            </span>
          </label>
        )}
        <input
          id={inputId}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="sr-only"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void takeFile(file);
            event.target.value = "";
          }}
        />
      </div>
      <div className="flex flex-wrap gap-2">
        <Button
          variant="outline"
          nativeButton={false}
          render={<label htmlFor={inputId} />}
        >
          {url ? "Replace photo" : "Browse"}
        </Button>
        {url ? (
          <Button type="button" variant="ghost" onClick={clear}>
            Remove
          </Button>
        ) : null}
        {crop ? (
          <Button type="button" variant="ghost" onClick={() => setCrop(null)}>
            Use the full frame
          </Button>
        ) : null}
      </div>
      {url ? (
        <p className="text-sm text-muted-foreground">
          {crop
            ? "A crop is set. The model sees that region stretched to a 224 pixel square."
            : "The full frame will be used. Drag on the photo if you want to crop to the lesion first."}
        </p>
      ) : null}
      {error ? (
        <p className="text-sm text-destructive" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("unreadable"));
    image.src = url;
  });
}

function pointToFraction(
  event: PointerEvent<HTMLImageElement>,
  element: HTMLImageElement,
): { x: number; y: number } | null {
  const rect = element.getBoundingClientRect();
  if (!element.naturalWidth || !element.naturalHeight) return null;
  const scale = Math.min(rect.width / element.naturalWidth, rect.height / element.naturalHeight);
  const width = element.naturalWidth * scale;
  const height = element.naturalHeight * scale;
  const left = rect.left + (rect.width - width) / 2;
  const top = rect.top + (rect.height - height) / 2;
  const x = (event.clientX - left) / width;
  const y = (event.clientY - top) / height;
  if (x < -0.02 || y < -0.02 || x > 1.02 || y > 1.02) return null;
  return { x: clamp(x, 0, 1), y: clamp(y, 0, 1) };
}

function boxFromPoints(a: { x: number; y: number }, b: { x: number; y: number }): Crop {
  return {
    x: Math.min(a.x, b.x),
    y: Math.min(a.y, b.y),
    w: Math.abs(a.x - b.x),
    h: Math.abs(a.y - b.y),
  };
}

type ImageLayout = {
  width: number;
  height: number;
  naturalWidth: number;
  naturalHeight: number;
};

function overlayFromLayout(layout: ImageLayout, crop: Crop): CSSProperties {
  if (!layout.naturalWidth || !layout.naturalHeight) return { display: "none" };
  const scale = Math.min(layout.width / layout.naturalWidth, layout.height / layout.naturalHeight);
  const width = layout.naturalWidth * scale;
  const height = layout.naturalHeight * scale;
  const offsetX = (layout.width - width) / 2;
  const offsetY = (layout.height - height) / 2;
  return {
    left: offsetX + crop.x * width,
    top: offsetY + crop.y * height,
    width: Math.max(crop.w * width, 1),
    height: Math.max(crop.h * height, 1),
  };
}

function drawSquare(image: HTMLImageElement | null, crop: Crop | null): Uint8Array | null {
  if (!image) return null;
  const canvas = document.createElement("canvas");
  canvas.width = SIZE;
  canvas.height = SIZE;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return null;
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = "high";
  if (!crop || crop.w < 0.02 || crop.h < 0.02) {
    context.drawImage(image, 0, 0, SIZE, SIZE);
  } else {
    context.drawImage(
      image,
      crop.x * image.naturalWidth,
      crop.y * image.naturalHeight,
      crop.w * image.naturalWidth,
      crop.h * image.naturalHeight,
      0,
      0,
      SIZE,
      SIZE,
    );
  }
  const data = context.getImageData(0, 0, SIZE, SIZE).data;
  const plane = SIZE * SIZE;
  const rgb = new Uint8Array(plane * 3);
  for (let i = 0; i < plane; i += 1) {
    rgb[i] = data[i * 4]!;
    rgb[plane + i] = data[i * 4 + 1]!;
    rgb[plane * 2 + i] = data[i * 4 + 2]!;
  }
  return rgb;
}

function edgeEnergy(rgb: Uint8Array): number {
  const plane = SIZE * SIZE;
  let total = 0;
  let count = 0;
  for (let y = 0; y < SIZE; y += 2) {
    for (let x = 0; x < SIZE - 1; x += 2) {
      const index = plane + y * SIZE + x;
      total += Math.abs(rgb[index]! - rgb[index + 1]!);
      count += 1;
    }
  }
  return total / Math.max(count, 1);
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
