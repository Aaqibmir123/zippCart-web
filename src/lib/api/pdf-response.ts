import { createApiError } from "./api-error";

export async function readPdf(response: Response): Promise<Blob> {
  const invalid = () =>
    createApiError("The official courier PDF is unavailable.", {
      kind: "invalid_response",
    });
  const limit = 5 * 1024 * 1024;
  if (
    response.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !==
    "application/pdf"
  )
    throw invalid();
  const reader = response.body?.getReader();
  if (!reader) throw invalid();
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  let size = 0,
    complete = false;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) {
        complete = true;
        break;
      }
      size += value.byteLength;
      if (size > limit) throw invalid();
      chunks.push(new Uint8Array(value));
    }
    const pdf = new Blob(chunks, { type: "application/pdf" });
    if ((await pdf.slice(0, 5).text()) !== "%PDF-") throw invalid();
    return pdf;
  } finally {
    if (!complete) void reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
}
