import { client } from "./client";
import { deliverBlob } from "./files";

/** Opens an evidence file in a new tab (photos and PDFs) or saves it (everything else). */
export async function openEvidence(id: number, filename: string): Promise<void> {
  deliverBlob(await client.evidenceFile(id), filename, { open: true });
}

/** Downloads one of the mentor CSV reports. */
export async function downloadCsv(name: string): Promise<void> {
  deliverBlob(await client.exportCsv(name), `${name}.csv`);
}
