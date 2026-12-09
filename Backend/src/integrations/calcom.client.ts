const CALCOM_BASE_URL = "https://api.cal.com/v2";
const CALCOM_API_VERSION = "2024-08-13";

export interface CalcomEventType {
  id: number;
  slug: string;
  title: string;
  lengthInMinutes: number;
}

export interface CalcomStatusSummary {
  configured: boolean;
  connected: boolean;
  username?: string;
  timeZone?: string;
  defaultEventTypeId?: number;
  eventTypes: CalcomEventType[];
  error?: string;
}

export interface CalcomBookingSummary {
  id?: number;
  uid: string;
  title?: string;
  status?: string;
  start?: string;
  end?: string;
  meetingUrl?: string;
  eventTypeId?: number;
  attendeeName?: string;
  attendeeEmail?: string;
}

export interface CalcomBookingResult {
  success: boolean;
  booking?: CalcomBookingSummary;
  error?: string;
}

export function getCalcomApiKey(): string {
  return String(
    process.env["CAL.COM_API_KEY"] ||
      process.env.CAL_COM_API_KEY ||
      process.env.CALCOM_API_KEY ||
      "",
  ).trim();
}

export function isCalcomConfigured(): boolean {
  return Boolean(getCalcomApiKey());
}

/**
 * Converts a local date ("YYYY-MM-DD") and time ("11:00 AM", "02:30 PM", or "14:30")
 * into a UTC ISO-8601 string using the supplied offset (defaults to IST +05:30).
 */
export function toUtcIsoFromDateAndTime(
  dateStr: string,
  timeStr: string,
  offset = "+05:30",
): string | null {
  const cleanDate = dateStr.trim();
  const cleanTime = timeStr.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanDate)) return null;

  let hours = 0;
  let minutes = 0;

  const amPmMatch = cleanTime.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (amPmMatch) {
    hours = Number(amPmMatch[1]);
    minutes = Number(amPmMatch[2]);
    const meridiem = amPmMatch[3].toUpperCase();
    if (hours < 1 || hours > 12 || minutes > 59) return null;
    if (meridiem === "AM" && hours === 12) hours = 0;
    if (meridiem === "PM" && hours !== 12) hours += 12;
  } else {
    const h24Match = cleanTime.match(/^(\d{1,2}):(\d{2})$/);
    if (!h24Match) return null;
    hours = Number(h24Match[1]);
    minutes = Number(h24Match[2]);
    if (hours > 23 || minutes > 59) return null;
  }

  const hh = String(hours).padStart(2, "0");
  const mm = String(minutes).padStart(2, "0");
  const parsed = new Date(`${cleanDate}T${hh}:${mm}:00${offset}`);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString();
}

function buildHeaders(includeApiVersion = false): Record<string, string> {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${getCalcomApiKey()}`,
    Accept: "application/json",
    "Content-Type": "application/json",
  };
  if (includeApiVersion) {
    headers["cal-api-version"] = CALCOM_API_VERSION;
  }
  return headers;
}

function extractEventTypes(payload: unknown): CalcomEventType[] {
  const body = (payload || {}) as {
    data?:
      | Array<Record<string, unknown>>
      | { eventTypeGroups?: Array<{ eventTypes?: Array<Record<string, unknown>> }> };
  };
  const rawList: Array<Record<string, unknown>> = Array.isArray(body.data)
    ? body.data
    : Array.isArray(body.data?.eventTypeGroups)
      ? body.data.eventTypeGroups.flatMap((g) => g.eventTypes || [])
      : [];

  return rawList
    .map((item) => ({
      id: Number(item.id),
      slug: String(item.slug || ""),
      title: String(item.title || item.slug || "Meeting"),
      lengthInMinutes: Number(item.lengthInMinutes || item.length || 30),
    }))
    .filter((et) => Number.isFinite(et.id) && et.id > 0);
}

export async function getCalcomStatus(): Promise<CalcomStatusSummary> {
  if (!isCalcomConfigured()) {
    return {
      configured: false,
      connected: false,
      eventTypes: [],
      error: "CAL.COM_API_KEY is not configured.",
    };
  }

  try {
    const [meRes, etRes] = await Promise.all([
      fetch(`${CALCOM_BASE_URL}/me`, {
        headers: buildHeaders(false),
        signal: AbortSignal.timeout(12_000),
      }),
      fetch(`${CALCOM_BASE_URL}/event-types`, {
        headers: buildHeaders(false),
        signal: AbortSignal.timeout(12_000),
      }),
    ]);

    if (!meRes.ok) {
      return {
        configured: true,
        connected: false,
        eventTypes: [],
        error: `Cal.com /me returned HTTP ${meRes.status}`,
      };
    }

    const meBody = (await meRes.json()) as {
      data?: { username?: string; timeZone?: string };
    };
    const etBody = etRes.ok ? await etRes.json() : {};
    const eventTypes = extractEventTypes(etBody);
    const configuredId = Number(process.env.CALCOM_EVENT_TYPE_ID || 0);
    const defaultEventType =
      (configuredId && eventTypes.find((e) => e.id === configuredId)) ||
      eventTypes.find((e) => e.slug !== "secret") ||
      eventTypes[0];

    return {
      configured: true,
      connected: true,
      username: meBody.data?.username,
      timeZone: meBody.data?.timeZone || "Asia/Kolkata",
      defaultEventTypeId: defaultEventType?.id,
      eventTypes,
    };
  } catch (err) {
    return {
      configured: true,
      connected: false,
      eventTypes: [],
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export async function listCalcomBookings(options?: {
  status?: string;
  take?: number;
}): Promise<{ success: boolean; bookings: CalcomBookingSummary[]; error?: string }> {
  if (!isCalcomConfigured()) {
    return {
      success: false,
      bookings: [],
      error: "CAL.COM_API_KEY is not configured.",
    };
  }

  try {
    const params = new URLSearchParams();
    params.set("take", String(options?.take ?? 50));
    if (options?.status) params.set("status", options.status);

    const res = await fetch(`${CALCOM_BASE_URL}/bookings?${params.toString()}`, {
      headers: buildHeaders(true),
      signal: AbortSignal.timeout(15_000),
    });

    if (!res.ok) {
      return {
        success: false,
        bookings: [],
        error: `Cal.com /bookings returned HTTP ${res.status}`,
      };
    }

    const body = (await res.json()) as { data?: Array<Record<string, unknown>> };
    const rows = Array.isArray(body.data) ? body.data : [];

    const bookings: CalcomBookingSummary[] = rows
      .map((row) => {
        const attendees = Array.isArray(row.attendees)
          ? (row.attendees as Array<Record<string, unknown>>)
          : [];
        const firstAttendee = attendees[0] || {};
        const uid = String(row.uid || row.id || "");
        const metadata = (row.metadata || {}) as Record<string, unknown>;
        const rawLoc =
          row.meetingUrl ||
          metadata.videoCallUrl ||
          (typeof row.location === "string" && row.location.startsWith("http")
            ? row.location
            : undefined);
        return {
          id: typeof row.id === "number" ? row.id : undefined,
          uid,
          title: row.title ? String(row.title) : undefined,
          status: row.status ? String(row.status) : undefined,
          start: row.start ? String(row.start) : undefined,
          end: row.end ? String(row.end) : undefined,
          meetingUrl: rawLoc
            ? String(rawLoc)
            : uid
              ? `https://app.cal.com/booking/${uid}`
              : undefined,
          eventTypeId:
            typeof row.eventTypeId === "number" ? row.eventTypeId : undefined,
          attendeeName: firstAttendee.name
            ? String(firstAttendee.name)
            : undefined,
          attendeeEmail: firstAttendee.email
            ? String(firstAttendee.email).toLowerCase()
            : undefined,
        };
      })
      .filter((b) => Boolean(b.uid));

    return { success: true, bookings };
  } catch (err) {
    return {
      success: false,
      bookings: [],
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export async function getCalcomAvailableSlots(
  date: string,
  eventTypeId?: number,
): Promise<{ success: boolean; slots: string[]; eventTypeId?: number; error?: string }> {
  if (!isCalcomConfigured()) {
    return {
      success: false,
      slots: [],
      error: "CAL.COM_API_KEY is not configured.",
    };
  }

  try {
    let resolvedEventTypeId = eventTypeId;
    if (!resolvedEventTypeId) {
      const status = await getCalcomStatus();
      resolvedEventTypeId = status.defaultEventTypeId;
    }
    if (!resolvedEventTypeId) {
      return {
        success: false,
        slots: [],
        error: "No Cal.com event type found on account.",
      };
    }

    const start = `${date}T00:00:00+05:30`;
    const end = `${date}T23:59:59+05:30`;
    const params = new URLSearchParams({
      eventTypeId: String(resolvedEventTypeId),
      start,
      end,
      timeZone: "Asia/Kolkata",
    });

    const res = await fetch(`${CALCOM_BASE_URL}/slots?${params.toString()}`, {
      headers: {
        ...buildHeaders(false),
        "cal-api-version": "2024-09-04",
      },
      signal: AbortSignal.timeout(12_000),
    });

    if (!res.ok) {
      return {
        success: false,
        slots: [],
        eventTypeId: resolvedEventTypeId,
        error: `Cal.com /slots returned HTTP ${res.status}`,
      };
    }

    const body = (await res.json()) as {
      data?: Record<string, Array<{ start?: string } | string>>;
    };
    const dateSlots = body.data?.[date] || Object.values(body.data || {})[0] || [];
    const slots = Array.isArray(dateSlots)
      ? dateSlots
          .map((item) => (typeof item === "string" ? item : item?.start || ""))
          .filter(Boolean)
      : [];

    return { success: true, slots, eventTypeId: resolvedEventTypeId };
  } catch (err) {
    return {
      success: false,
      slots: [],
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export async function createCalcomBooking(input: {
  date: string;
  time: string;
  attendeeName: string;
  attendeeEmail: string;
  attendeePhone?: string;
  timeZone?: string;
  durationMinutes?: number;
  notes?: string;
  eventTypeId?: number;
}): Promise<CalcomBookingResult> {
  if (!isCalcomConfigured()) {
    return {
      success: false,
      error: "CAL.COM_API_KEY is not configured.",
    };
  }

  const startIso = toUtcIsoFromDateAndTime(input.date, input.time);
  if (!startIso) {
    return {
      success: false,
      error: `Invalid date/time format for Cal.com booking (${input.date} ${input.time}).`,
    };
  }

  try {
    let eventTypeId = input.eventTypeId;
    if (!eventTypeId) {
      const status = await getCalcomStatus();
      if (!status.connected) {
        return {
          success: false,
          error: status.error || "Cal.com account check failed.",
        };
      }
      const durationMatch = input.durationMinutes
        ? status.eventTypes.find(
            (e) =>
              e.lengthInMinutes === input.durationMinutes && e.slug !== "secret",
          )
        : undefined;
      eventTypeId = durationMatch?.id || status.defaultEventTypeId;
    }

    if (!eventTypeId) {
      return {
        success: false,
        error: "No Cal.com event type available to create booking.",
      };
    }

    const attendeeTimeZone =
      input.timeZone && !input.timeZone.includes("(")
        ? input.timeZone
        : "Asia/Kolkata";

    const payload: Record<string, unknown> = {
      start: startIso,
      eventTypeId,
      attendee: {
        name: input.attendeeName,
        email: input.attendeeEmail,
        timeZone: attendeeTimeZone,
        ...(input.attendeePhone ? { phoneNumber: input.attendeePhone } : {}),
        language: "en",
      },
      ...(input.notes ? { bookingFieldsResponses: { notes: input.notes } } : {}),
    };

    const res = await fetch(`${CALCOM_BASE_URL}/bookings`, {
      method: "POST",
      headers: buildHeaders(true),
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(15_000),
    });

    const body = (await res.json().catch(() => ({}))) as {
      data?: Record<string, unknown>;
      error?: { message?: string };
      message?: string;
    };

    if (!res.ok) {
      return {
        success: false,
        error:
          body.error?.message ||
          body.message ||
          `Cal.com booking creation returned HTTP ${res.status}`,
      };
    }

    const data = body.data || {};
    const uid = String(data.uid || data.id || "");
    const metadata = (data.metadata || {}) as Record<string, unknown>;
    const rawLoc =
      data.meetingUrl ||
      metadata.videoCallUrl ||
      (typeof data.location === "string" && data.location.startsWith("http")
        ? data.location
        : undefined);
    return {
      success: true,
      booking: {
        id: typeof data.id === "number" ? data.id : undefined,
        uid,
        title: data.title ? String(data.title) : undefined,
        status: data.status ? String(data.status) : "accepted",
        start: data.start ? String(data.start) : startIso,
        end: data.end ? String(data.end) : undefined,
        meetingUrl: rawLoc
          ? String(rawLoc)
          : uid
            ? `https://app.cal.com/booking/${uid}`
            : undefined,
        eventTypeId,
      },
    };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export async function cancelCalcomBooking(
  bookingUid: string,
  cancellationReason = "Cancelled from Aeterna CRM",
): Promise<{ success: boolean; error?: string }> {
  if (!isCalcomConfigured() || !bookingUid.trim()) {
    return { success: false, error: "Missing Cal.com key or booking UID." };
  }

  try {
    const res = await fetch(
      `${CALCOM_BASE_URL}/bookings/${encodeURIComponent(bookingUid.trim())}/cancel`,
      {
        method: "POST",
        headers: buildHeaders(true),
        body: JSON.stringify({ cancellationReason }),
        signal: AbortSignal.timeout(15_000),
      },
    );
    if (!res.ok) {
      return {
        success: false,
        error: `Cal.com cancel returned HTTP ${res.status}`,
      };
    }
    return { success: true };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}
