import type {
  BusinessIngestionInput,
  CollegeIngestionInput,
} from "../services/deduplication.service";

export function isMockConnectorsEnabled(): boolean {
  return process.env.USE_MOCK_CONNECTORS === "true";
}

export function getMockAisheColleges(): CollegeIngestionInput[] {
  return [
    {
      source: "aishe",
      sourceRecordId: "C-10001-DEV",
      rawPayload: {
        aisheCode: "C-10001",
        institutionName: "Deccan Institute of Engineering & Management",
        state: "Maharashtra",
        district: "Pune",
        mockFixture: true,
      },
      institutionName: "Deccan Institute of Engineering & Management",
      institutionType: "Engineering",
      aisheCode: "C-10001",
      ugcRecognized: true,
      affiliatedUniversity: "Savitribai Phule Pune University",
      managementType: "Private Unaided",
      district: "Pune",
      state: "Maharashtra",
      pincode: "411004",
    },
  ];
}

export function getMockGstBusinesses(): BusinessIngestionInput[] {
  return [
    {
      source: "gst_sp",
      sourceRecordId: "27AAPFU0939F1ZV",
      rawPayload: {
        gstin: "27AAPFU0939F1ZV",
        businessName: "Sahyadri Precision Components",
        state: "Maharashtra",
        city: "Pune",
        mockFixture: true,
      },
      businessName: "Sahyadri Precision Components",
      category: "manufacturer",
      gstin: "27AAPFU0939F1ZV",
      udyamNumber: "UDYAM-MH-26-0014209",
      msmeCategory: "Small",
      city: "Pune",
      district: "Pune",
      state: "Maharashtra",
      pincode: "411019",
    },
  ];
}
