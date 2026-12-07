"use client";

import { parsePdfLines } from "./parsers";
import type { NormalizedTransaction } from "./types";

/**
 * Extracts text lines from a digital bank statement PDF locally in the browser
 * using PDF.js—zero file bytes leave the client unless the caller submits
 * parsed transactions to /api/v1/score.
 */
export async function extractTransactionsFromPdf(
  file: File
): Promise<NormalizedTransaction[]> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL(
    "pdfjs-dist/build/pdf.worker.min.mjs",
    import.meta.url
  ).toString();

  const arrayBuffer = await file.arrayBuffer();

  let doc;
  try {
    doc = await pdfjs.getDocument({ data: arrayBuffer }).promise;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (/password/i.test(msg)) {
      throw new Error(
        "This PDF is password-protected. Please unlock it first or upload CSV / Account Aggregator JSON."
      );
    }
    throw new Error(`Could not open PDF (${msg}). Try CSV or AA JSON.`);
  }

  const allLines: string[] = [];

  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const content = await page.getTextContent();
    const rows = new Map<number, { x: number; text: string }[]>();

    for (const item of content.items) {
      if (!("str" in item) || !item.str.trim()) continue;
      const y = Math.round(item.transform[5] / 4) * 4;
      const x = item.transform[4];
      const bucket = rows.get(y) || [];
      bucket.push({ x, text: item.str });
      rows.set(y, bucket);
    }

    const sortedY = Array.from(rows.keys()).sort((a, b) => b - a);
    for (const y of sortedY) {
      const lineItems = rows.get(y)!.sort((a, b) => a.x - b.x);
      allLines.push(lineItems.map((i) => i.text).join(" "));
    }
  }

  return parsePdfLines(allLines);
}
