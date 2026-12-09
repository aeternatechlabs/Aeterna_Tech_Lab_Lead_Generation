import { describe, expect, it } from "vitest";
import {
  mapCsvRowToBusinessInput,
  mapCsvRowToCollegeInput,
  mapCsvRowToCompanyInput,
  parseCsvRows,
} from "../src/integrations/csvImport.connector";

describe("CSV bulk import connector", () => {
  it("parses AISHE-style college CSV rows accurately", () => {
    const csv = `AISHE Code,Institution Name,Institution Type,State,District,Affiliated University,Website
C-12345,Narmada Institute of Technology,Engineering,Madhya Pradesh,Indore,RGPV Bhopal,https://nidc.example.edu.in`;

    const rows = parseCsvRows(csv);
    expect(rows).toHaveLength(1);

    const mapped = mapCsvRowToCollegeInput(rows[0], "aishe", 0);
    expect(mapped?.aisheCode).toBe("C-12345");
    expect(mapped?.institutionName).toBe("Narmada Institute of Technology");
    expect(mapped?.state).toBe("Madhya Pradesh");
    expect(mapped?.district).toBe("Indore");
    expect(mapped?.website).toBe("https://nidc.example.edu.in");
  });

  it("parses MSME/Shop business CSV rows with GSTIN & Udyam identifiers", () => {
    const csv = `Business Name,Category,GSTIN,Udyam Number,MSME Category,City,State
Sahyadri Precision Tools,manufacturer,27AAPFU0939F1ZV,UDYAM-MH-26-0014209,Small,Pune,Maharashtra`;

    const rows = parseCsvRows(csv);
    const mapped = mapCsvRowToBusinessInput(rows[0], "csv_import", 0);

    expect(mapped?.businessName).toBe("Sahyadri Precision Tools");
    expect(mapped?.gstin).toBe("27AAPFU0939F1ZV");
    expect(mapped?.udyamNumber).toBe("UDYAM-MH-26-0014209");
    expect(mapped?.msmeCategory).toBe("Small");
  });

  it("parses company CSV rows cleanly", () => {
    const csv = `Company Name,CIN,State,Industry
Aeterna Systems Private Limited,U72900KA2023PTC112041,Karnataka,IT Services`;

    const rows = parseCsvRows(csv);
    const mapped = mapCsvRowToCompanyInput(rows[0], "csv_import", 0);

    expect(mapped?.legalName).toBe("Aeterna Systems Private Limited");
    expect(mapped?.cin).toBe("U72900KA2023PTC112041");
  });
});
