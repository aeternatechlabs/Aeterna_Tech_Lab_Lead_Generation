import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createCalcomBooking,
  isCalcomConfigured,
  listCalcomBookings,
  toUtcIsoFromDateAndTime,
} from "../src/integrations/calcom.client";

describe("Cal.com Integration Client", () => {
  const originalKey = process.env["CAL.COM_API_KEY"];
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    if (originalKey === undefined) {
      delete process.env["CAL.COM_API_KEY"];
    } else {
      process.env["CAL.COM_API_KEY"] = originalKey;
    }
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it("detects CAL.COM_API_KEY presence", () => {
    delete process.env["CAL.COM_API_KEY"];
    expect(isCalcomConfigured()).toBe(false);

    process.env["CAL.COM_API_KEY"] = "cal_live_test_key";
    expect(isCalcomConfigured()).toBe(true);
  });

  it("converts IST date and 12h/24h time strings to UTC ISO", () => {
    expect(toUtcIsoFromDateAndTime("2026-12-10", "11:00 AM")).toBe(
      "2026-12-10T05:30:00.000Z",
    );
    expect(toUtcIsoFromDateAndTime("2026-12-10", "02:30 PM")).toBe(
      "2026-12-10T09:00:00.000Z",
    );
    expect(toUtcIsoFromDateAndTime("2026-12-10", "16:15")).toBe(
      "2026-12-10T10:45:00.000Z",
    );
    expect(toUtcIsoFromDateAndTime("invalid-date", "11:00 AM")).toBeNull();
  });

  it("creates a Cal.com v2 booking and normalizes bookings list", async () => {
    process.env["CAL.COM_API_KEY"] = "cal_live_test_key";

    const fetchMock = vi.fn(async (url: string | URL, init?: RequestInit) => {
      const target = String(url);
      if (target.endsWith("/bookings") && init?.method === "POST") {
        return new Response(
          JSON.stringify({
            status: "success",
            data: {
              id: 901,
              uid: "uid_abc_123",
              title: "Website Discovery",
              status: "accepted",
              start: "2026-12-10T05:30:00.000Z",
              meetingUrl: "https://cal.com/video/uid_abc_123",
            },
          }),
          { status: 201 },
        );
      }
      if (target.includes("/bookings?")) {
        return new Response(
          JSON.stringify({
            status: "success",
            data: [
              {
                id: 901,
                uid: "uid_abc_123",
                title: "Website Discovery",
                status: "accepted",
                start: "2026-12-10T05:30:00.000Z",
                attendees: [
                  { name: "Aarav Mehta", email: "aarav@example.com" },
                ],
              },
            ],
          }),
          { status: 200 },
        );
      }
      return new Response(JSON.stringify({ status: "error" }), { status: 404 });
    });

    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const created = await createCalcomBooking({
      date: "2026-12-10",
      time: "11:00 AM",
      attendeeName: "Aarav Mehta",
      attendeeEmail: "aarav@example.com",
      eventTypeId: 8171578,
    });

    expect(created.success).toBe(true);
    expect(created.booking?.uid).toBe("uid_abc_123");
    expect(created.booking?.meetingUrl).toBe(
      "https://cal.com/video/uid_abc_123",
    );

    const listed = await listCalcomBookings({ take: 10 });
    expect(listed.success).toBe(true);
    expect(listed.bookings).toHaveLength(1);
    expect(listed.bookings[0].attendeeEmail).toBe("aarav@example.com");
  });
});
