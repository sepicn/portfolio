"use client";

import type { ImageLoaderProps } from "next/image";

// The Pages build creates the variants named by the rendered srcsets.
export default function pagesImage({ src, width }: ImageLoaderProps) {
  if (!src.startsWith("/images/") || !src.endsWith(".webp")) return src;
  return `/sizes/${width}${src}`;
}
