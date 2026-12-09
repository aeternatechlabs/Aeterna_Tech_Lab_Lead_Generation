import { describe, expect, it } from "vitest";
import {
  DATA_GOV_MCA_RESOURCE_ID,
  mapDataGovRecordToCompanyInput,
  parseDataGovSourceMetadata,
  parseIndianRegistrationDate,
} from "../src/integrations/dataGovMca.client";
import { computePayloadHash } from "../src/services/normalization.service";

describe("data.gov.in MCA mapper", () => {
  it("parses Indian DD-MM-YYYY and ISO dates safely", () => {
    const d1 = parseIndianRegistrationDate("15-08-2023");
    expect(d1?.toISOString().slice(0, 10)).toBe("2023-08-15");

    const d2 = parseIndianRegistrationDate("2024-01-10");
    expect(d2?.toISOString().slice(0, 10)).toBe("2024-01-10");

    expect(parseIndianRegistrationDate("NA")).toBeUndefined();
  });

  it("maps valid data.gov.in MCA rows into CompanyIngestionInput", () => {
    const mapped = mapDataGovRecordToCompanyInput({
      CIN: "u72900ka2023ptc112041",
      CompanyName: "Aravalli MedTech Innovations Private Limited",
      CompanyROCcode: "RoC-Bangalore",
      CompanyCategory: "Company limited by Shares",
      CompanySubCategory: "Non-govt company",
      CompanyClass: "Private",
      AuthorizedCapital: "1,000,000",
      PaidupCapital: 500000,
      CompanyRegistrationdate_date: "12-03-2023",
      Registered_Office_Address: "Indiranagar, Bengaluru",
      Listingstatus: "Unlisted",
      CompanyStatus: "Active",
      CompanyStateCode: "Karnataka",
      nic_code: "72900",
      CompanyIndustrialClassification: "Business Services",
    });

    expect(mapped).not.toBeNull();
    expect(mapped?.source).toBe("data_gov_mca");
    expect(mapped?.cin).toBe("U72900KA2023PTC112041");
    expect(mapped?.authorizedCapital).toBe(1000000);
    expect(mapped?.paidUpCapital).toBe(500000);
    expect(mapped?.state).toBe("Karnataka");
  });

  it("rejects rows missing CIN or CompanyName", () => {
    expect(mapDataGovRecordToCompanyInput({ CompanyName: "No CIN Ltd" })).toBeNull();
    expect(mapDataGovRecordToCompanyInput({ CIN: "U72900KA2023PTC112041" })).toBeNull();
  });

  it("parses data.gov.in resource metadata and preserves undefined when updated_date is missing", () => {
    const full = parseDataGovSourceMetadata({
      title: "Registrars of Companies (RoC)-wise Company Master Data",
      org: ["Ministry of Corporate Affairs"],
      created_date: "2017-05-25T16:25:16Z",
      updated_date: "2026-10-13T09:47:32Z",
      frequency: "Monthly",
      total: 2500000,
    });

    expect(full.resourceId).toBe(DATA_GOV_MCA_RESOURCE_ID);
    expect(full.resourceTitle).toBe(
      "Registrars of Companies (RoC)-wise Company Master Data",
    );
    expect(full.publishingOrg).toBe("Ministry of Corporate Affairs");
    expect(full.sourcePublishedAt?.toISOString()).toBe("2017-05-25T16:25:16.000Z");
    expect(full.sourceUpdatedAt?.toISOString()).toBe("2026-10-13T09:47:32.000Z");
    expect(full.sourceFrequency).toBe("Monthly");

    const minimal = parseDataGovSourceMetadata({ total: 100 });
    expect(minimal.sourceUpdatedAt).toBeUndefined();
    expect(minimal.sourcePublishedAt).toBeUndefined();
    expect(minimal.resourceId).toBe(DATA_GOV_MCA_RESOURCE_ID);
  });

  it("computes deterministic payload hashes regardless of key order", () => {
    const h1 = computePayloadHash({ CIN: "U123", CompanyName: "Test Ltd" });
    const h2 = computePayloadHash({ CompanyName: "Test Ltd", CIN: "U123" });
    const h3 = computePayloadHash({ CompanyName: "Test Changed Ltd", CIN: "U123" });
    expect(h1).toBe(h2);
    expect(h1).not.toBe(h3);
  });
});
