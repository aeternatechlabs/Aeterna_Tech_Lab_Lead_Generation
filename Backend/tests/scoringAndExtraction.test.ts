import { describe, expect, it } from "vitest";
import {
  isAggregatorHost,
  pickOfficialWebsiteFromSearchResults,
  pickOfficialWebsiteWithConfidence,
} from "../src/integrations/tavily.client";
import {
  extractPublicContactsFromHtml,
  validateExtractedEmail,
} from "../src/services/enrichment.service";
import {
  computeDigitalOpportunityScore,
  computeLeadScore,
} from "../src/services/scoring.service";

describe("website discovery, contact extraction & explainable scoring", () => {
  it("skips directory aggregators including tracxn and indiafilings when picking official website", () => {
    expect(isAggregatorHost("tracxn.com")).toBe(true);
    expect(isAggregatorHost("www.zaubacorp.com")).toBe(true);
    expect(isAggregatorHost("sparkenhydraulics.com")).toBe(false);

    const picked = pickOfficialWebsiteFromSearchResults(
      [
        {
          title: "Tracxn Sparken Hydraulics Profile",
          url: "https://tracxn.com/d/legal-entities/india/sparken",
          content: "Directory page",
        },
        {
          title: "Sparken Hydraulics Private Limited",
          url: "https://www.sparkenhydraulics.com/about",
          content: "Official hydraulic systems manufacturer",
        },
      ],
      "Sparken Hydraulics Private Limited",
    );

    expect(picked?.url).toBe("https://www.sparkenhydraulics.com/about");

    const scored = pickOfficialWebsiteWithConfidence(
      [
        {
          title: "Sparken Hydraulics Official",
          url: "https://www.sparkenhydraulics.com/",
          content: "Manufacturer",
        },
      ],
      "Sparken Hydraulics Private Limited",
    );
    expect(scored?.confidence).toBeGreaterThanOrEqual(0.8);
    expect(scored?.verified).toBe(true);
    expect(scored?.evidence).toContain("sparken");
  });

  it("extracts public mobile, landline, and business emails while ignoring CIN/GSTIN digits", () => {
    const html = `
      <footer>
        <p>CIN: U72900KA2023PTC112041 · GSTIN: 27AAPFU0939F1ZV · PIN: 400001</p>
        <a href="mailto:noreply@aeterna.in">No Reply</a>
        <a href="mailto:info@yourdomain.com">Template</a>
        <a href="mailto:admin@example.com">Example</a>
        <a href="mailto:jessica@admin.com">Jessica Template</a>
        <a href="mailto:hello@aeterna.in">hello@aeterna.in</a>
        <p>Fake: +91 99999 99999, 1234567890 | Mobile: +91 98765 43210 | Office: 022-26543210</p>
      </footer>
    `;

    const result = extractPublicContactsFromHtml(html);
    expect(result.emails).toEqual(["hello@aeterna.in"]);
    expect(result.phones).toEqual(["+919876543210"]);
    expect(result.landlines).toEqual(["+912226543210"]);
  });

  it("validates email syntax, placeholder rejection, and domain consistency", () => {
    expect(validateExtractedEmail("sales@chandanbright.in", "chandanbright.in")).toEqual({
      valid: true,
      domainMatches: true,
    });
    expect(validateExtractedEmail("sales@gmail.com", "chandanbright.in")).toEqual({
      valid: true,
      domainMatches: false,
    });
    expect(validateExtractedEmail("jessica@admin.com", "chandanbright.in").valid).toBe(false);
    expect(validateExtractedEmail("info@yourdomain.com", "chandanbright.in").valid).toBe(false);
    expect(validateExtractedEmail("bad..email@example.com").valid).toBe(false);
  });

  it("computes an explainable 0-100 lead score matching the sum of breakdown factors", () => {
    const { leadScore, scoreBreakdown } = computeLeadScore({
      source: "data_gov_mca",
      incorporationDate: new Date(),
      hasAddress: true,
      hasStateAndCity: true,
      hasIdentifier: true,
      hasWebsite: true,
      websiteVerified: true,
      verifiedEmailCount: 1,
      unverifiedEmailCount: 0,
      phoneCount: 1,
      isActiveBusiness: true,
    });

    const sum = scoreBreakdown.reduce((acc, item) => acc + item.points, 0);
    expect(leadScore).toBe(sum);
    expect(leadScore).toBe(100);
    expect(scoreBreakdown).toHaveLength(7);
  });

  it("extracts contacts from JSON-LD structured data, mailto:, and tel: links", () => {
    const html = `
      <script type="application/ld+json">
        {"@type":"Organization","email":"contact@bharatsteel.in","telephone":"+91 98201 12345"}
      </script>
      <a href="tel:022-24567890">Call Office</a>
      <a href="mailto:sales@bharatsteel.in">Email Sales</a>
    `;
    const res = extractPublicContactsFromHtml(html);
    expect(res.emails).toContain("contact@bharatsteel.in");
    expect(res.emails).toContain("sales@bharatsteel.in");
    expect(res.phones).toContain("+919820112345");
    expect(res.landlines).toContain("+912224567890");
  });

  it("computes higher digital opportunity scores for no-website/social-only reachable leads", () => {
    const noWebsiteReachable = computeDigitalOpportunityScore({
      websiteStatus: "no_website_found",
      websiteVerified: false,
      hasEmail: false,
      hasPhone: true,
      isActiveBusiness: true,
    });
    const verifiedSite = computeDigitalOpportunityScore({
      websiteStatus: "website_found",
      websiteVerified: true,
      hasEmail: true,
      hasPhone: true,
      isActiveBusiness: true,
    });
    expect(noWebsiteReachable.score).toBeGreaterThan(verifiedSite.score);
    expect(noWebsiteReachable.score).toBeGreaterThanOrEqual(80);
  });
});
