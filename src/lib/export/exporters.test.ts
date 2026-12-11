import { describe, expect, it } from "vitest";
import { documentsToCsv, documentsToJson } from "@/lib/export/exporters";
import { createSeedWorkspaceDocuments } from "@/lib/samples/seed-data";

describe("exporters", () => {
  it("exports documents to RFC-4180 CSV with escaped vendor commas", () => {
    const docs = createSeedWorkspaceDocuments();
    const csv = documentsToCsv(docs);
    const lines = csv.split("\r\n");

    expect(lines.length).toBe(docs.length + 1);
    expect(lines[0]).toContain("Vendor Name,Invoice Number,Issue Date");
    // Vendors with commas like "Amazon Web Services, Inc." must be quoted
    expect(csv).toContain('"Amazon Web Services, Inc."');
  });

  it("exports valid JSON summary array", () => {
    const docs = createSeedWorkspaceDocuments();
    const json = documentsToJson(docs);
    const parsed = JSON.parse(json) as Array<{ id: string; invoice: { vendorName: string } }>;

    expect(parsed).toHaveLength(6);
    expect(parsed[0]?.invoice.vendorName).toBeTruthy();
  });
});
