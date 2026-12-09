import { describe, expect, it } from "vitest";
import http from "node:http";
import express from "express";
import {
  isPositionPubliclyOpen,
  sanitizePublicPosition,
  validateApplicationPayload,
  validateJobPositionPayload,
  validateJobStatus,
} from "../src/validators/career.validator";
import careerAdminRoutes from "../src/routes/career.admin.routes";

describe("Career validators and public filtering", () => {
  it("validates and normalizes a complete job position payload", () => {
    const validated = validateJobPositionPayload({
      title: "  Full-Stack Engineer ",
      department: "Engineering",
      employmentType: "Full-time",
      location: "Pune",
      workMode: "Hybrid",
      vacancies: 2,
      experience: "2-4 years",
      salaryRange: "₹8L - ₹14L",
      shortDescription: "Build scalable web apps.",
      description: "Full description here.",
      responsibilities: "Write clean TypeScript\nReview PRs",
      requirements: ["React", "Node.js", ""],
      applicationInstructions: "Include GitHub link",
      applicationUrl: "https://aeternatechlabs.com/apply",
      applicationDeadline: "2030-01-15",
      status: "Published",
    });

    expect(validated.title).toBe("Full-Stack Engineer");
    expect(validated.vacancies).toBe(2);
    expect(validated.responsibilities).toEqual([
      "Write clean TypeScript",
      "Review PRs",
    ]);
    expect(validated.requirements).toEqual(["React", "Node.js"]);
    expect(validated.applicationDeadline?.toISOString()).toBe(
      "2030-01-15T23:59:59.999Z",
    );
    expect(validated.status).toBe("Published");
  });

  it("rejects invalid job position fields", () => {
    expect(() =>
      validateJobPositionPayload({
        title: "",
        department: "Engineering",
        location: "Pune",
        shortDescription: "Summary",
      }),
    ).toThrow(/title/i);

    expect(() =>
      validateJobPositionPayload({
        title: "Role",
        department: "Engineering",
        location: "Pune",
        shortDescription: "Summary",
        vacancies: 0,
      }),
    ).toThrow(/vacancies/i);

    expect(() =>
      validateJobPositionPayload({
        title: "Role",
        department: "Engineering",
        location: "Pune",
        shortDescription: "Summary",
        applicationUrl: "ftp://invalid.example.com",
      }),
    ).toThrow(/http/i);
  });

  it("checks public visibility for Draft, Closed, Published, and expired deadlines", () => {
    const now = new Date("2026-12-07T12:00:00.000Z");

    expect(isPositionPubliclyOpen({ status: "Draft" }, now)).toBe(false);
    expect(isPositionPubliclyOpen({ status: "Closed" }, now)).toBe(false);
    expect(
      isPositionPubliclyOpen({ status: "Published", applicationDeadline: null }, now),
    ).toBe(true);
    expect(
      isPositionPubliclyOpen(
        { status: "Published", applicationDeadline: "2026-12-10T23:59:59.999Z" },
        now,
      ),
    ).toBe(true);
    expect(
      isPositionPubliclyOpen(
        { status: "Published", applicationDeadline: "2026-12-01T23:59:59.999Z" },
        now,
      ),
    ).toBe(false);
  });

  it("strips internal admin metadata from sanitized public positions", () => {
    const sanitized = sanitizePublicPosition({
      _id: "6b1500746ed3566d3af919fe",
      title: "Backend Developer",
      department: "Engineering",
      employmentType: "Full-time",
      location: "Remote",
      workMode: "Remote",
      vacancies: 1,
      shortDescription: "Build APIs",
      status: "Published",
      createdBy: "admin-123",
      updatedBy: "admin-456",
    } as never);

    expect(sanitized.id).toBe("6b1500746ed3566d3af919fe");
    expect("createdBy" in sanitized).toBe(false);
    expect("updatedBy" in sanitized).toBe(false);
  });

  it("validates status updates and application payloads", () => {
    expect(validateJobStatus("Published")).toBe("Published");
    expect(() => validateJobStatus("Archived")).toThrow(/Draft, Published, or Closed/i);

    const app = validateApplicationPayload({
      name: "Asha",
      email: "Asha@Example.com",
      phone: "+91 98000 00000",
      resumeFileName: "resume.pdf",
      resumeFileSizeKb: 120,
      storageReference: "s3://aeterna-resumes/resume.pdf",
      coverNote: "Hello",
    });
    expect(app.email).toBe("asha@example.com");

    expect(() =>
      validateApplicationPayload({
        name: "Asha",
        email: "not-an-email",
        phone: "123",
        resumeFileName: "r.pdf",
        storageReference: "s3://x",
      }),
    ).toThrow(/valid email/i);
  });

  it("blocks unauthenticated access to /api/admin/careers", async () => {
    const app = express();
    app.use(express.json());
    app.use("/api/admin/careers", careerAdminRoutes);
    app.use(
      (
        err: { statusCode?: number; message?: string },
        _req: express.Request,
        res: express.Response,
        _next: express.NextFunction,
      ) => {
        res.status(err.statusCode || 500).json({ success: false, message: err.message });
      },
    );

    const server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    try {
      const addr = server.address() as { port: number };
      const base = `http://127.0.0.1:${addr.port}`;

      const resList = await fetch(`${base}/api/admin/careers`);
      expect(resList.status).toBe(401);

      const resCreate = await fetch(`${base}/api/admin/careers`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "Unauthorized" }),
      });
      expect(resCreate.status).toBe(401);
    } finally {
      await new Promise<void>((resolve, reject) =>
        server.close((err) => (err ? reject(err) : resolve())),
      );
    }
  });
});
