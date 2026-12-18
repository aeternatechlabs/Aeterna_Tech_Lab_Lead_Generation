import type { Request, Response } from "express";
import { PublicEnquiry } from "../models/PublicEnquiry";
import { MeetingRequest } from "../models/MeetingRequest";
import { Meeting } from "../models/Meeting";
import { CallLog } from "../models/CallLog";
import { EmailMessage } from "../models/EmailMessage";
import { WorkspaceSettings } from "../models/WorkspaceSettings";
import { Admin } from "../models/Admin";
import { AdminInvitation } from "../models/AdminInvitation";
import { AuditLog } from "../models/AuditLog";
import { ProjectOpportunity } from "../models/ProjectOpportunity";
import { ApiError } from "../utils/ApiError";
import {
  cancelCalcomBooking,
  createCalcomBooking,
  getCalcomAvailableSlots,
  getCalcomStatus,
  isCalcomConfigured,
  listCalcomBookings,
} from "../integrations/calcom.client";
import {
  buildProfessionalEmailHtml,
  detectEmailBannerRegion,
  isResendConfigured,
  loadEmailBannerAttachment,
  sendEmailWithResend,
} from "../integrations/resend.client";

async function ensureWorkspaceSettings() {
  const existing = await WorkspaceSettings.findOne({ key: "default" });
  if (existing) return existing;
  return WorkspaceSettings.create({
    key: "default",
    integrationSettings: {
      googleCalendarConnected: isCalcomConfigured(),
      microsoftCalendarConnected: false,
      emailConnected: isResendConfigured(),
      emailProviderName: isResendConfigured() ? "Resend API" : "Not Connected",
      whatsappConnected: false,
      phoneProviderConnected: false,
      phoneProviderName: "Not Configured",
    },
    teamCalendars: [],
  });
}

export const createPublicEnquiry = async (req: Request, res: Response) => {
  const { name, email, phone, serviceInterestedIn, budget, message } =
    (req.body || {}) as Record<string, string | undefined>;

  if (!name?.trim() || !email?.trim() || !phone?.trim() || !message?.trim()) {
    throw new ApiError(
      400,
      "Name, email, phone, and project message are required.",
      "INVALID_ENQUIRY",
    );
  }

  const enquiry = await PublicEnquiry.create({
    name: name.trim(),
    email: email.trim().toLowerCase(),
    phone: phone.trim(),
    serviceInterestedIn: serviceInterestedIn?.trim() || "General Consultation",
    budget: budget?.trim(),
    message: message.trim(),
    status: "New",
  });

  // Also log the public website mail/enquiry in Admin Panel > Emails > Inbox
  const nowStr = new Date().toISOString().slice(0, 16).replace("T", " ");
  await EmailMessage.create({
    folder: "inbox",
    from: email.trim().toLowerCase(),
    to: process.env.RESEND_FROM_EMAIL?.trim() || "contact@aeterna.tech",
    contactName: name.trim(),
    organisationName: serviceInterestedIn?.trim() || "Website Enquiry",
    subject: `Website Enquiry: ${serviceInterestedIn?.trim() || "General Consultation"}`,
    body: `Name: ${name.trim()}\nEmail: ${email.trim().toLowerCase()}\nPhone: ${phone.trim()}\nBudget: ${budget?.trim() || "Not specified"}\n\n${message.trim()}`,
    dateTime: nowStr,
    deliveryStatus: "Received",
    source: "public_enquiry",
  });

  res.status(201).json({ success: true, data: { enquiry } });
};

export const createPublicMeetingRequest = async (
  req: Request,
  res: Response,
) => {
  const body = (req.body || {}) as Record<string, unknown>;
  const visitorName = String(body.visitorName || "").trim();
  const visitorEmail = String(body.visitorEmail || "").trim().toLowerCase();
  const visitorPhone = String(body.visitorPhone || "").trim();
  const purpose = String(body.purpose || "").trim();
  const preferredDate = String(body.preferredDate || "").trim();
  const preferredTime = String(body.preferredTime || "").trim();
  const assignedSpecialist = String(body.assignedSpecialist || "").trim();

  if (
    !visitorName ||
    !visitorEmail ||
    !visitorPhone ||
    !purpose ||
    !preferredDate ||
    !preferredTime ||
    !assignedSpecialist
  ) {
    throw new ApiError(
      400,
      "Missing required meeting request fields.",
      "INVALID_MEETING_REQUEST",
    );
  }

  const count = await MeetingRequest.countDocuments();
  const requestCode = `MTG-${String(count + 1).padStart(4, "0")}`;
  const companyName = String(body.companyName || "").trim();
  const durationMinutes = Number(body.durationMinutes || 45);
  const timezone = String(body.timezone || "Asia/Kolkata (IST)");
  const notes = String(body.notes || "").trim();

  let calcomBookingUid: string | undefined;
  let calcomBookingId: number | undefined;
  let calcomEventTypeId: number | undefined;
  let calcomMeetingUrl: string | undefined;
  let calcomSyncError: string | undefined;

  if (isCalcomConfigured()) {
    const calResult = await createCalcomBooking({
      date: preferredDate,
      time: preferredTime,
      attendeeName: visitorName,
      attendeeEmail: visitorEmail,
      attendeePhone: visitorPhone,
      timeZone: timezone,
      durationMinutes,
      notes: notes || purpose,
    });
    if (calResult.success && calResult.booking) {
      calcomBookingUid = calResult.booking.uid;
      calcomBookingId = calResult.booking.id;
      calcomEventTypeId = calResult.booking.eventTypeId;
      calcomMeetingUrl = calResult.booking.meetingUrl;
    } else {
      calcomSyncError = calResult.error;
    }
  }

  const meetingRequest = await MeetingRequest.create({
    requestCode,
    visitorName,
    visitorEmail,
    visitorPhone,
    companyName,
    purpose,
    preferredDate,
    preferredTime,
    durationMinutes,
    timezone,
    assignedSpecialist,
    notes,
    status: "Pending",
    calcomBookingUid,
    calcomBookingId,
    calcomEventTypeId,
    calcomMeetingUrl,
    calcomSyncError,
  });

  // Also capture the public visitor as a CRM lead in PublicEnquiry
  await PublicEnquiry.create({
    name: visitorName,
    email: visitorEmail,
    phone: visitorPhone,
    serviceInterestedIn: purpose,
    budget: companyName ? `Company: ${companyName}` : "Consultation Request",
    message: `Meeting request ${requestCode} for ${preferredDate} at ${preferredTime}.${notes ? ` Notes: ${notes}` : ""}`,
    status: "New",
  });

  res.status(201).json({
    success: true,
    data: { meetingRequest, requestCode },
  });
};

export const getCrmSnapshot = async (_req: Request, res: Response) => {
  const now = new Date();
  const sixMonthsStart = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5, 1, 0, 0, 0, 0),
  );

  const [
    enquiries,
    meetingRequests,
    meetings,
    calls,
    emails,
    workspaceSettings,
    admins,
    invitations,
    enquiryBuckets,
    opportunityBuckets,
  ] = await Promise.all([
    PublicEnquiry.find().sort({ createdAt: -1 }).limit(100).lean(),
    MeetingRequest.find().sort({ createdAt: -1 }).limit(100).lean(),
    Meeting.find().sort({ date: -1, time: -1, createdAt: -1 }).limit(100).lean(),
    CallLog.find().sort({ createdAt: -1 }).limit(100).lean(),
    EmailMessage.find().sort({ createdAt: -1 }).limit(100).lean(),
    ensureWorkspaceSettings(),
    Admin.find().select("-passwordHash").sort({ createdAt: 1 }).lean(),
    AdminInvitation.find().sort({ createdAt: -1 }).limit(50).lean(),
    PublicEnquiry.aggregate<{ _id: string; count: number }>([
      { $match: { createdAt: { $gte: sixMonthsStart } } },
      {
        $group: {
          _id: { $dateToString: { format: "%Y-%m", date: "$createdAt" } },
          count: { $sum: 1 },
        },
      },
    ]),
    ProjectOpportunity.aggregate<{ _id: string; count: number }>([
      {
        $match: {
          isTestData: { $ne: true },
          createdAt: { $gte: sixMonthsStart },
        },
      },
      {
        $group: {
          _id: { $dateToString: { format: "%Y-%m", date: "$createdAt" } },
          count: { $sum: 1 },
        },
      },
    ]),
  ]);

  const enquiryMap = new Map(enquiryBuckets.map((b) => [b._id, b.count]));
  const oppMap = new Map(opportunityBuckets.map((b) => [b._id, b.count]));
  const monthNames = [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "May",
    "Jun",
    "Jul",
    "Aug",
    "Sep",
    "Oct",
    "Nov",
    "Dec",
  ];
  const monthlyPipelineChart: Array<{
    month: string;
    enquiries: number;
    opportunities: number;
  }> = [];

  for (let offset = 5; offset >= 0; offset -= 1) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - offset, 1));
    const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
    monthlyPipelineChart.push({
      month: monthNames[d.getUTCMonth()],
      enquiries: enquiryMap.get(key) || 0,
      opportunities: oppMap.get(key) || 0,
    });
  }

  // Auto-seed teamCalendars from active admins if empty so Team Calendars is never blank
  if (
    Array.isArray(workspaceSettings.teamCalendars) &&
    workspaceSettings.teamCalendars.length === 0 &&
    admins.length > 0
  ) {
    const seeded = admins
      .filter((a) => a.isActive !== false)
      .map((a) => ({
        id: String(a._id),
        name: a.name,
        email: a.email,
        connected: isCalcomConfigured(),
      }));
    if (seeded.length > 0) {
      workspaceSettings.set("teamCalendars", seeded);
      await workspaceSettings.save();
    }
  }

  res.status(200).json({
    success: true,
    data: {
      enquiries,
      meetingRequests,
      meetings,
      calls,
      emails,
      workspaceSettings,
      admins,
      invitations,
      monthlyPipelineChart,
      calcomConnected: isCalcomConfigured(),
      resendConnected: isResendConfigured(),
    },
  });
};

export const updatePublicEnquiryStatus = async (
  req: Request,
  res: Response,
) => {
  const id = String(req.params.id || "").trim();
  const { status } = (req.body || {}) as { status?: string };
  if (!status || !["New", "In Review", "Contacted"].includes(status)) {
    throw new ApiError(400, "Invalid enquiry status.", "INVALID_STATUS");
  }

  const enquiry = await PublicEnquiry.findByIdAndUpdate(
    id,
    { $set: { status } },
    { new: true },
  );
  if (!enquiry) {
    throw new ApiError(404, "Enquiry not found.", "NOT_FOUND");
  }

  res.status(200).json({ success: true, data: { enquiry } });
};

export const reviewMeetingRequest = async (req: Request, res: Response) => {
  const id = String(req.params.id || "").trim();
  const {
    action,
    confirmedDate,
    confirmedTime,
    reason,
    suggestedDate,
    suggestedTime,
    message,
  } = (req.body || {}) as {
    action?: "approve" | "reject" | "suggest" | "complete";
    confirmedDate?: string;
    confirmedTime?: string;
    reason?: string;
    suggestedDate?: string;
    suggestedTime?: string;
    message?: string;
  };

  const doc = await MeetingRequest.findOne({
    $or: [
      ...( /^[0-9a-fA-F]{24}$/.test(id) ? [{ _id: id }] : [] ),
      { requestCode: id },
    ],
  });
  if (!doc) {
    throw new ApiError(404, "Meeting request not found.", "NOT_FOUND");
  }

  if (action === "approve") {
    doc.status = "Approved";
    doc.confirmedDate = confirmedDate || doc.confirmedDate || doc.preferredDate;
    doc.confirmedTime = confirmedTime || doc.confirmedTime || doc.preferredTime;
  } else if (action === "reject") {
    doc.status = "Rejected";
    doc.rejectionReason = reason || "Declined by administrator";
    if (doc.calcomBookingUid) {
      await cancelCalcomBooking(doc.calcomBookingUid, doc.rejectionReason);
    }
  } else if (action === "suggest") {
    doc.status = "Reschedule Suggested";
    doc.suggestedDate = suggestedDate;
    doc.suggestedTime = suggestedTime;
    doc.suggestedMessage = message;
  } else if (action === "complete") {
    doc.status = "Completed";
  } else {
    throw new ApiError(400, "Invalid review action.", "INVALID_ACTION");
  }

  let calendarSyncStatus: "Synced" | "Pending Sync" | "Not Connected" | "Sync Failed" =
    isCalcomConfigured() ? "Pending Sync" : "Not Connected";

  if (action === "approve" && isCalcomConfigured() && !doc.calcomBookingUid) {
    const calResult = await createCalcomBooking({
      date: doc.confirmedDate || doc.preferredDate,
      time: doc.confirmedTime || doc.preferredTime,
      attendeeName: doc.visitorName,
      attendeeEmail: doc.visitorEmail,
      attendeePhone: doc.visitorPhone,
      timeZone: doc.timezone,
      durationMinutes: doc.durationMinutes,
      notes: doc.notes || doc.purpose,
    });

    if (calResult.success && calResult.booking) {
      calendarSyncStatus = "Synced";
      doc.calcomBookingUid = calResult.booking.uid;
      doc.calcomBookingId = calResult.booking.id;
      doc.calcomEventTypeId = calResult.booking.eventTypeId;
      doc.calcomMeetingUrl = calResult.booking.meetingUrl;
      doc.calcomSyncError = undefined;
    } else {
      calendarSyncStatus = "Sync Failed";
      doc.calcomSyncError = calResult.error || "Cal.com sync failed.";
    }
  } else if (action === "approve" && doc.calcomBookingUid) {
    calendarSyncStatus = "Synced";
  }

  await doc.save();

  if (action === "approve") {
    await Meeting.findOneAndUpdate(
      { linkedRequestCode: doc.requestCode },
      {
        $set: {
          title: `${doc.purpose} — ${doc.companyName || doc.visitorName}`,
          prospectName: doc.visitorName,
          prospectEmail: doc.visitorEmail,
          prospectPhone: doc.visitorPhone,
          organisationName: doc.companyName || "Independent Prospect",
          date: doc.confirmedDate || doc.preferredDate,
          time: doc.confirmedTime || doc.preferredTime,
          durationMinutes: doc.durationMinutes,
          assignedMember: doc.assignedSpecialist,
          status: "Upcoming",
          calendarSyncStatus,
          calcomBookingUid: doc.calcomBookingUid,
          calcomBookingId: doc.calcomBookingId,
          calcomEventTypeId: doc.calcomEventTypeId,
          calcomMeetingUrl: doc.calcomMeetingUrl,
          calcomSyncError: doc.calcomSyncError,
          notes: doc.notes || "",
          linkedRequestCode: doc.requestCode,
        },
      },
      { upsert: true },
    );
  } else if (action === "complete") {
    await Meeting.updateOne(
      { linkedRequestCode: doc.requestCode },
      { $set: { status: "Completed" } },
    );
  } else if (action === "reject") {
    await Meeting.updateOne(
      { linkedRequestCode: doc.requestCode },
      { $set: { status: "Cancelled" } },
    );
  }

  let emailSent = false;
  let emailError: string | undefined;

  if (
    doc.visitorEmail &&
    (action === "approve" || action === "reject" || action === "suggest")
  ) {
    const ws = await ensureWorkspaceSettings();
    const emailEnabled =
      (ws.integrationSettings as { emailConnected?: boolean } | undefined)
        ?.emailConnected !== false;

    if (!emailEnabled) {
      emailError = "Email delivery is paused in Settings → Integrations.";
    } else if (!isResendConfigured()) {
      emailError = "RESEND_API_KEY is not configured.";
    } else {
      const confirmedDateText = doc.confirmedDate || doc.preferredDate;
      const confirmedTimeText = doc.confirmedTime || doc.preferredTime;
      const specialist = doc.assignedSpecialist || "Aeterna Team";

      let subject = `Meeting Update (${doc.requestCode})`;
      let textBody = "";

      if (action === "approve") {
        subject = `Meeting Confirmed: ${doc.purpose} (${confirmedDateText} at ${confirmedTimeText})`;
        textBody = [
          `Hello ${doc.visitorName},`,
          "",
          `Your meeting request (${doc.requestCode}) with Aeterna Tech Labs has been approved and confirmed.`,
          "",
          `Topic: ${doc.purpose}`,
          `Date: ${confirmedDateText}`,
          `Time: ${confirmedTimeText} (${doc.timezone || "IST"})`,
          `Duration: ${doc.durationMinutes || 30} minutes`,
          `Specialist: ${specialist}`,
          ...(doc.calcomMeetingUrl ? [`Meeting Link: ${doc.calcomMeetingUrl}`] : []),
          "",
          "If you need to reschedule, simply reply to this email.",
        ].join("\n");
      } else if (action === "suggest") {
        subject = `Suggested New Time for Your Meeting (${doc.requestCode})`;
        textBody = [
          `Hello ${doc.visitorName},`,
          "",
          `We reviewed your meeting request (${doc.requestCode}) for "${doc.purpose}" and would like to propose an alternate time:`,
          "",
          `Suggested Date: ${doc.suggestedDate || doc.preferredDate}`,
          `Suggested Time: ${doc.suggestedTime || doc.preferredTime} (${doc.timezone || "IST"})`,
          ...(doc.suggestedMessage ? ["", doc.suggestedMessage] : []),
          "",
          "Please reply to this email to confirm if this new slot works for you.",
        ].join("\n");
      } else {
        subject = `Update on Your Meeting Request (${doc.requestCode})`;
        textBody = [
          `Hello ${doc.visitorName},`,
          "",
          `Thank you for reaching out regarding "${doc.purpose}". Unfortunately, we are unable to confirm this slot at the moment.`,
          ...(doc.rejectionReason ? ["", `Note: ${doc.rejectionReason}`] : []),
          "",
          "Please reply to this email or submit another time on our website and we will be happy to assist.",
        ].join("\n");
      }

      const html = buildProfessionalEmailHtml({
        subject,
        body: textBody,
        contactName: doc.visitorName,
        organisationName: doc.companyName || "Meeting Confirmation",
        includeBanner: false,
      });

      const sendRes = await sendEmailWithResend({
        to: doc.visitorEmail,
        subject,
        text: textBody,
        html,
      });

      emailSent = sendRes.success;
      if (!sendRes.success) {
        emailError = sendRes.error || "Resend delivery failed.";
        console.error("[reviewMeetingRequest] Resend delivery failed:", emailError);
      }

      await EmailMessage.create({
        folder: sendRes.success ? "sent" : "failed",
        from:
          (ws.integrationSettings as { emailSenderAddress?: string } | undefined)
            ?.emailSenderAddress || "contact@notifications.aeternatechlabs.com",
        to: doc.visitorEmail,
        contactName: doc.visitorName,
        organisationName: doc.companyName || "Meeting Request",
        subject,
        body: textBody,
        dateTime: new Date().toISOString().slice(0, 16).replace("T", " "),
        deliveryStatus: sendRes.success ? "Sent" : "Failed",
        providerMessageId: sendRes.id,
        deliveryError: emailError,
        source: "public_meeting",
      }).catch(() => undefined);
    }
  }

  await AuditLog.create({
    actorId: req.admin?.id,
    action: `MEETING_REQUEST_${action.toUpperCase()}`,
    targetType: "meeting_request",
    targetId: doc.requestCode,
    ipAddress: req.ip,
  });

  res.status(200).json({
    success: true,
    data: { meetingRequest: doc, emailSent, emailError },
  });
};

export const createMeeting = async (req: Request, res: Response) => {
  const body = (req.body || {}) as Record<string, unknown>;
  if (!body.title || !body.prospectName || !body.date || !body.time || !body.assignedMember) {
    throw new ApiError(400, "Title, prospectName, date, time, and assignedMember are required.", "INVALID_MEETING");
  }
  const prospectEmail = body.prospectEmail
    ? String(body.prospectEmail).trim().toLowerCase()
    : undefined;
  const prospectPhone = body.prospectPhone ? String(body.prospectPhone).trim() : undefined;
  const date = String(body.date).trim();
  const time = String(body.time).trim();
  const durationMinutes = Number(body.durationMinutes || 45);
  const notes = String(body.notes || "").trim();

  let calendarSyncStatus =
    (body.calendarSyncStatus as string) ||
    (isCalcomConfigured() ? "Pending Sync" : "Not Connected");
  let calcomBookingUid: string | undefined;
  let calcomBookingId: number | undefined;
  let calcomEventTypeId: number | undefined;
  let calcomMeetingUrl: string | undefined;
  let calcomSyncError: string | undefined;

  if (isCalcomConfigured() && prospectEmail) {
    const calResult = await createCalcomBooking({
      date,
      time,
      attendeeName: String(body.prospectName).trim(),
      attendeeEmail: prospectEmail,
      attendeePhone: prospectPhone,
      durationMinutes,
      notes,
    });
    if (calResult.success && calResult.booking) {
      calendarSyncStatus = "Synced";
      calcomBookingUid = calResult.booking.uid;
      calcomBookingId = calResult.booking.id;
      calcomEventTypeId = calResult.booking.eventTypeId;
      calcomMeetingUrl = calResult.booking.meetingUrl;
    } else {
      calendarSyncStatus = "Sync Failed";
      calcomSyncError = calResult.error;
    }
  }

  const meeting = await Meeting.create({
    title: String(body.title).trim(),
    prospectName: String(body.prospectName).trim(),
    prospectEmail,
    prospectPhone,
    organisationName: String(body.organisationName || "Independent Prospect").trim(),
    date,
    time,
    durationMinutes,
    assignedMember: String(body.assignedMember).trim(),
    status: (body.status as string) || "Upcoming",
    calendarSyncStatus,
    calcomBookingUid,
    calcomBookingId,
    calcomEventTypeId,
    calcomMeetingUrl,
    calcomSyncError,
    notes,
  });
  res.status(201).json({ success: true, data: { meeting } });
};

export const updateMeeting = async (req: Request, res: Response) => {
  const id = String(req.params.id || "").trim();
  if (!/^[0-9a-fA-F]{24}$/.test(id)) {
    throw new ApiError(400, "Invalid meeting ID.", "INVALID_ID");
  }
  const patch = (req.body || {}) as Record<string, unknown>;
  const allowed: Record<string, unknown> = {};
  for (const key of [
    "title",
    "date",
    "time",
    "durationMinutes",
    "assignedMember",
    "status",
    "calendarSyncStatus",
    "notes",
  ]) {
    if (patch[key] !== undefined) allowed[key] = patch[key];
  }
  const existing = await Meeting.findById(id);
  if (!existing) {
    throw new ApiError(404, "Meeting not found.", "NOT_FOUND");
  }
  if (allowed.status === "Cancelled" && existing.calcomBookingUid) {
    await cancelCalcomBooking(existing.calcomBookingUid);
  }
  const meeting = await Meeting.findByIdAndUpdate(
    id,
    { $set: allowed },
    { new: true },
  );
  res.status(200).json({ success: true, data: { meeting } });
};

export const createCallLog = async (req: Request, res: Response) => {
  const call = await CallLog.create(req.body || {});
  res.status(201).json({ success: true, data: { call } });
};

export const updateCallLog = async (req: Request, res: Response) => {
  const id = String(req.params.id || "").trim();
  if (!/^[0-9a-fA-F]{24}$/.test(id)) {
    throw new ApiError(400, "Invalid call ID.", "INVALID_ID");
  }
  const { notes, followUpReminder } = (req.body || {}) as {
    notes?: string;
    followUpReminder?: string | null;
  };
  const call = await CallLog.findByIdAndUpdate(
    id,
    {
      $set: {
        ...(notes !== undefined ? { notes } : {}),
        ...(followUpReminder !== undefined ? { followUpReminder } : {}),
      },
    },
    { new: true },
  );
  if (!call) {
    throw new ApiError(404, "Call log not found.", "NOT_FOUND");
  }
  res.status(200).json({ success: true, data: { call } });
};

export const createEmailLog = async (req: Request, res: Response) => {
  const body = (req.body || {}) as Record<string, unknown>;
  const to = String(body.to || "").trim();
  const subject = String(body.subject || "").trim();
  const textBody = String(body.body || "").trim();
  const from = String(body.from || "contact@aeterna.tech").trim();
  const contactName = String(body.contactName || to).trim();
  const organisationName = String(
    body.organisationName || "External Prospect",
  ).trim();
  const followUpDate = body.followUpDate
    ? String(body.followUpDate).trim()
    : undefined;
  const dateTime =
    String(body.dateTime || "").trim() ||
    new Date().toISOString().slice(0, 16).replace("T", " ");

  if (!to || !subject || !textBody) {
    throw new ApiError(
      400,
      "Recipient (to), subject, and body are required.",
      "INVALID_EMAIL",
    );
  }

  let deliveryStatus: "Sent" | "Failed" = "Failed";
  let folder: "sent" | "follow-ups" | "failed" = "failed";
  let providerMessageId: string | undefined;
  let deliveryError: string | undefined;

  const includeBanner = body.includeBanner === true;
  const resolvedBannerRegion = includeBanner
    ? detectEmailBannerRegion({
        to,
        organisationName,
        region: body.bannerRegion ? String(body.bannerRegion) : "auto",
      })
    : undefined;

  const ws = await ensureWorkspaceSettings();
  const emailEnabled =
    (ws.integrationSettings as { emailConnected?: boolean } | undefined)
      ?.emailConnected !== false;

  if (!emailEnabled) {
    deliveryError =
      "Email delivery is paused in Settings → Integrations. Re-enable Email delivery to send.";
  } else if (isResendConfigured()) {
    const bannerAttachment = resolvedBannerRegion
      ? loadEmailBannerAttachment(resolvedBannerRegion)
      : null;
    const html = buildProfessionalEmailHtml({
      subject,
      body: textBody,
      contactName,
      organisationName,
      senderEmail: from,
      followUpDate,
      bannerRegion: bannerAttachment ? resolvedBannerRegion : undefined,
      includeBanner: Boolean(bannerAttachment),
    });
    const sendRes = await sendEmailWithResend({
      to,
      subject,
      text: textBody,
      html,
      from,
      attachments: bannerAttachment ? [bannerAttachment] : undefined,
    });
    if (sendRes.success) {
      deliveryStatus = "Sent";
      folder = followUpDate ? "follow-ups" : "sent";
      providerMessageId = sendRes.id;
    } else {
      deliveryError = sendRes.error || "Resend delivery failed.";
    }
  } else {
    deliveryError = "RESEND_API_KEY is not configured in Backend/.env.";
  }

  const email = await EmailMessage.create({
    folder,
    from,
    to,
    contactName,
    organisationName,
    subject,
    body: textBody,
    dateTime,
    deliveryStatus,
    templateUsed: body.templateUsed ? String(body.templateUsed) : undefined,
    followUpDate,
    bannerRegion: resolvedBannerRegion,
    providerMessageId,
    deliveryError,
    source: "admin_compose",
  });

  res.status(201).json({
    success: true,
    data: {
      email,
      sent: deliveryStatus === "Sent",
      resendConfigured: isResendConfigured(),
      error: deliveryError,
    },
  });
};

export const retryEmailLog = async (req: Request, res: Response) => {
  const id = String(req.params.id || "").trim();
  if (!/^[0-9a-fA-F]{24}$/.test(id)) {
    throw new ApiError(400, "Invalid email ID.", "INVALID_ID");
  }
  const existing = await EmailMessage.findById(id);
  if (!existing) {
    throw new ApiError(404, "Email message not found.", "NOT_FOUND");
  }

  let deliveryStatus: "Sent" | "Failed" = "Failed";
  let folder: "sent" | "follow-ups" | "failed" = "failed";
  let providerMessageId: string | undefined;
  let deliveryError: string | undefined;

  const resolvedBannerRegion =
    existing.bannerRegion === "india" ||
    existing.bannerRegion === "international"
      ? existing.bannerRegion
      : undefined;

  const ws = await ensureWorkspaceSettings();
  const emailEnabled =
    (ws.integrationSettings as { emailConnected?: boolean } | undefined)
      ?.emailConnected !== false;

  if (!emailEnabled) {
    deliveryError =
      "Email delivery is paused in Settings → Integrations. Re-enable Email delivery to send.";
  } else if (isResendConfigured()) {
    const bannerAttachment = resolvedBannerRegion
      ? loadEmailBannerAttachment(resolvedBannerRegion)
      : null;
    const html = buildProfessionalEmailHtml({
      subject: existing.subject,
      body: existing.body,
      contactName: existing.contactName,
      organisationName: existing.organisationName,
      senderEmail: existing.from,
      followUpDate: existing.followUpDate || undefined,
      bannerRegion: bannerAttachment ? resolvedBannerRegion : undefined,
      includeBanner: Boolean(bannerAttachment),
    });
    const sendRes = await sendEmailWithResend({
      to: existing.to,
      subject: existing.subject,
      text: existing.body,
      html,
      from: existing.from,
      attachments: bannerAttachment ? [bannerAttachment] : undefined,
    });
    if (sendRes.success) {
      deliveryStatus = "Sent";
      folder = existing.followUpDate ? "follow-ups" : "sent";
      providerMessageId = sendRes.id;
    } else {
      deliveryError = sendRes.error || "Resend retry failed.";
    }
  } else {
    deliveryError = "RESEND_API_KEY is not configured in Backend/.env.";
  }

  existing.deliveryStatus = deliveryStatus;
  existing.folder = folder;
  existing.providerMessageId = providerMessageId;
  existing.deliveryError = deliveryError;
  await existing.save();

  res.status(200).json({
    success: true,
    data: {
      email: existing,
      sent: deliveryStatus === "Sent",
      error: deliveryError,
    },
  });
};

export const deleteEmailLog = async (req: Request, res: Response) => {
  const id = String(req.params.id || "").trim();
  if (!/^[0-9a-fA-F]{24}$/.test(id)) {
    throw new ApiError(400, "Invalid email ID.", "INVALID_ID");
  }
  const deleted = await EmailMessage.findByIdAndDelete(id);
  if (!deleted) {
    throw new ApiError(404, "Email message not found.", "NOT_FOUND");
  }
  res.status(200).json({ success: true, data: { id } });
};

export const getWorkspaceSettings = async (_req: Request, res: Response) => {
  const [workspaceSettings, admins, invitations] = await Promise.all([
    ensureWorkspaceSettings(),
    Admin.find().select("-passwordHash").sort({ createdAt: 1 }).lean(),
    AdminInvitation.find().sort({ createdAt: -1 }).limit(50).lean(),
  ]);
  res.status(200).json({
    success: true,
    data: {
      workspaceSettings,
      admins,
      invitations,
      calcomConnected: isCalcomConfigured(),
      resendConnected: isResendConfigured(),
    },
  });
};

export const revokeAdminInvitation = async (req: Request, res: Response) => {
  const id = String(req.params.id || "").trim();
  if (!/^[0-9a-fA-F]{24}$/.test(id)) {
    throw new ApiError(400, "Invalid invitation ID.", "INVALID_ID");
  }
  const deleted = await AdminInvitation.findByIdAndDelete(id);
  if (!deleted) {
    throw new ApiError(404, "Invitation not found.", "NOT_FOUND");
  }
  await AuditLog.create({
    actorId: req.admin?.id,
    action: "ADMIN_INVITATION_REVOKED",
    targetType: "invitation",
    targetId: id,
    ipAddress: req.ip,
  });
  res.status(200).json({ success: true, data: { id } });
};

export const updateWorkspaceSettings = async (req: Request, res: Response) => {
  const body = (req.body || {}) as {
    integrationSettings?: Record<string, unknown>;
    teamCalendars?: unknown[];
  };
  const current = await ensureWorkspaceSettings();
  if (body.integrationSettings && typeof body.integrationSettings === "object") {
    current.integrationSettings = {
      ...(current.integrationSettings as Record<string, unknown>),
      ...body.integrationSettings,
    } as typeof current.integrationSettings;
  }
  if (Array.isArray(body.teamCalendars)) {
    current.set("teamCalendars", body.teamCalendars);
  }
  await current.save();

  await AuditLog.create({
    actorId: req.admin?.id,
    action: "WORKSPACE_SETTINGS_UPDATED",
    targetType: "workspace_settings",
    targetId: "default",
    ipAddress: req.ip,
  });

  res.status(200).json({ success: true, data: { workspaceSettings: current } });
};

export const getCalcomIntegrationStatus = async (_req: Request, res: Response) => {
  const status = await getCalcomStatus();
  res.status(200).json({ success: true, data: status });
};

export const getCalcomSlots = async (req: Request, res: Response) => {
  const date = String(req.query.date || "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    throw new ApiError(400, "Query parameter 'date' (YYYY-MM-DD) is required.", "INVALID_DATE");
  }
  const eventTypeId = req.query.eventTypeId
    ? Number(req.query.eventTypeId)
    : undefined;
  const result = await getCalcomAvailableSlots(date, eventTypeId);
  res.status(200).json({ success: true, data: result });
};

export const syncCalcomMeetings = async (req: Request, res: Response) => {
  if (!isCalcomConfigured()) {
    throw new ApiError(400, "CAL.COM_API_KEY is not configured.", "CALCOM_NOT_CONFIGURED");
  }

  const [calList, statusInfo] = await Promise.all([
    listCalcomBookings({ take: 50 }),
    getCalcomStatus(),
  ]);

  let imported = 0;
  let updated = 0;

  if (calList.success) {
    for (const b of calList.bookings) {
      const startDt = b.start ? new Date(b.start) : null;
      const istDate =
        startDt && !Number.isNaN(startDt.getTime())
          ? startDt.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" })
          : new Date().toISOString().slice(0, 10);
      const istTime =
        startDt && !Number.isNaN(startDt.getTime())
          ? startDt.toLocaleTimeString("en-US", {
              timeZone: "Asia/Kolkata",
              hour: "2-digit",
              minute: "2-digit",
              hour12: true,
            })
          : "11:00 AM";

      const mappedStatus =
        b.status === "cancelled" || b.status === "rejected"
          ? "Cancelled"
          : "Upcoming";

      const reqStatus =
        mappedStatus === "Cancelled" ? "Rejected" : "Approved";

      const existingRequest = await MeetingRequest.findOne({
        calcomBookingUid: b.uid,
      });
      if (!existingRequest) {
        const requestCode = `CAL-${b.uid.replace(/[^a-zA-Z0-9]/g, "").slice(0, 8).toUpperCase()}`;
        await MeetingRequest.create({
          requestCode,
          visitorName: b.attendeeName || "Cal.com Visitor",
          visitorEmail: b.attendeeEmail || "visitor@cal.com",
          visitorPhone: "Provided on Cal.com",
          companyName: "Cal.com Booking",
          purpose: b.title || "Cal.com Consultation",
          preferredDate: istDate,
          preferredTime: istTime,
          confirmedDate: istDate,
          confirmedTime: istTime,
          durationMinutes: 30,
          timezone: "Asia/Kolkata (IST)",
          assignedSpecialist: statusInfo.username || "Aeterna Team",
          status: reqStatus,
          calcomBookingUid: b.uid,
          calcomBookingId: b.id,
          calcomEventTypeId: b.eventTypeId,
          calcomMeetingUrl: b.meetingUrl,
        });

        if (b.attendeeEmail) {
          const existingLead = await PublicEnquiry.findOne({
            email: b.attendeeEmail,
          });
          if (!existingLead) {
            await PublicEnquiry.create({
              name: b.attendeeName || "Cal.com Visitor",
              email: b.attendeeEmail,
              phone: "Provided on Cal.com",
              serviceInterestedIn: b.title || "Cal.com Consultation",
              budget: "Cal.com Booking",
              message: `Booked via Cal.com (${requestCode}) for ${istDate} at ${istTime}.`,
              status: "New",
            });
          }
        }
      }

      const existing = await Meeting.findOne({ calcomBookingUid: b.uid });
      if (existing) {
        existing.status = mappedStatus;
        existing.calendarSyncStatus = "Synced";
        if (b.meetingUrl) existing.calcomMeetingUrl = b.meetingUrl;
        await existing.save();
        updated++;
      } else {
        await Meeting.create({
          title: b.title || `Cal.com Booking (${b.attendeeName || b.uid})`,
          prospectName: b.attendeeName || "Cal.com Attendee",
          prospectEmail: b.attendeeEmail,
          organisationName: "Cal.com Booking",
          date: istDate,
          time: istTime,
          durationMinutes: 30,
          assignedMember: statusInfo.username || "Aeterna Team",
          status: mappedStatus,
          calendarSyncStatus: "Synced",
          calcomBookingUid: b.uid,
          calcomBookingId: b.id,
          calcomEventTypeId: b.eventTypeId,
          calcomMeetingUrl: b.meetingUrl,
        });
        imported++;
      }
    }
  }

  // Push any local approved meetings that have not yet synced to Cal.com
  const pendingLocal = await Meeting.find({
    status: "Upcoming",
    calendarSyncStatus: { $in: ["Pending Sync", "Sync Failed"] },
    calcomBookingUid: { $in: [null, undefined, ""] },
    prospectEmail: { $exists: true, $ne: "" },
  }).limit(10);

  let pushed = 0;
  for (const m of pendingLocal) {
    const resPush = await createCalcomBooking({
      date: m.date,
      time: m.time,
      attendeeName: m.prospectName,
      attendeeEmail: m.prospectEmail!,
      attendeePhone: m.prospectPhone || undefined,
      durationMinutes: m.durationMinutes,
      notes: m.notes,
    });
    if (resPush.success && resPush.booking) {
      m.calendarSyncStatus = "Synced";
      m.calcomBookingUid = resPush.booking.uid;
      m.calcomBookingId = resPush.booking.id;
      m.calcomEventTypeId = resPush.booking.eventTypeId;
      m.calcomMeetingUrl = resPush.booking.meetingUrl;
      m.calcomSyncError = undefined;
      pushed++;
    } else {
      m.calendarSyncStatus = "Sync Failed";
      m.calcomSyncError = resPush.error;
    }
    await m.save();
  }

  await AuditLog.create({
    actorId: req.admin?.id,
    action: "CALCOM_MEETINGS_SYNCED",
    targetType: "meeting",
    targetId: "calcom",
    ipAddress: req.ip,
  });

  res.status(200).json({
    success: true,
    data: {
      connected: statusInfo.connected,
      username: statusInfo.username,
      imported,
      updated,
      pushed,
      calcomBookingsCount: calList.bookings.length,
    },
  });
};

export const syncSingleMeetingToCalcom = async (req: Request, res: Response) => {
  if (!isCalcomConfigured()) {
    throw new ApiError(400, "CAL.COM_API_KEY is not configured.", "CALCOM_NOT_CONFIGURED");
  }
  const id = String(req.params.id || "").trim();

  const requestDoc = await MeetingRequest.findOne({
    $or: [
      ...(/^[0-9a-fA-F]{24}$/.test(id) ? [{ _id: id }] : []),
      { requestCode: id },
    ],
  });

  if (requestDoc) {
    if (requestDoc.calcomBookingUid) {
  res.status(200).json({
        success: true,
        data: { alreadySynced: true, meetingRequest: requestDoc },
      });
      return;
    }
    const calResult = await createCalcomBooking({
      date: requestDoc.confirmedDate || requestDoc.preferredDate,
      time: requestDoc.confirmedTime || requestDoc.preferredTime,
      attendeeName: requestDoc.visitorName,
      attendeeEmail: requestDoc.visitorEmail,
      attendeePhone: requestDoc.visitorPhone,
      timeZone: requestDoc.timezone,
      durationMinutes: requestDoc.durationMinutes,
      notes: requestDoc.notes || requestDoc.purpose,
    });
    if (calResult.success && calResult.booking) {
      requestDoc.calcomBookingUid = calResult.booking.uid;
      requestDoc.calcomBookingId = calResult.booking.id;
      requestDoc.calcomEventTypeId = calResult.booking.eventTypeId;
      requestDoc.calcomMeetingUrl = calResult.booking.meetingUrl;
      requestDoc.calcomSyncError = undefined;
      await requestDoc.save();

      await Meeting.updateOne(
        { linkedRequestCode: requestDoc.requestCode },
        {
          $set: {
            calendarSyncStatus: "Synced",
            calcomBookingUid: calResult.booking.uid,
            calcomBookingId: calResult.booking.id,
            calcomEventTypeId: calResult.booking.eventTypeId,
            calcomMeetingUrl: calResult.booking.meetingUrl,
            calcomSyncError: undefined,
          },
        },
      );
    } else {
      requestDoc.calcomSyncError = calResult.error;
      await requestDoc.save();
    }
  res.status(200).json({
      success: calResult.success,
      data: { meetingRequest: requestDoc, booking: calResult.booking, error: calResult.error },
    });
    return;
  }

  throw new ApiError(404, "Meeting request not found.", "NOT_FOUND");
};

export const handleCalcomWebhook = async (req: Request, res: Response) => {
  const body = (req.body || {}) as {
    triggerEvent?: string;
    payload?: {
      uid?: string;
      bookingId?: number;
      title?: string;
      startTime?: string;
      eventTypeId?: number;
      metadata?: { videoCallUrl?: string };
      attendees?: Array<{ name?: string; email?: string; phoneNumber?: string }>;
    };
  };

  const trigger = String(body.triggerEvent || "").toUpperCase();
  const payload = body.payload || {};
  const uid = String(payload.uid || "").trim();

  if (!uid) {
  res.status(200).json({ success: true, ignored: true });
    return;
  }

  if (trigger === "BOOKING_CANCELLED" || trigger === "BOOKING_REJECTED") {
    await Promise.all([
      Meeting.updateOne({ calcomBookingUid: uid }, { $set: { status: "Cancelled" } }),
      MeetingRequest.updateOne(
        { calcomBookingUid: uid },
        { $set: { status: "Rejected", rejectionReason: "Cancelled via Cal.com" } },
      ),
    ]);
  res.status(200).json({ success: true, action: "cancelled", uid });
    return;
  }

  const attendee = payload.attendees?.[0] || {};
  const attendeeName = String(attendee.name || "Cal.com Visitor").trim();
  const attendeeEmail = String(attendee.email || "visitor@cal.com").trim().toLowerCase();
  const attendeePhone = String(attendee.phoneNumber || "Provided on Cal.com").trim();

  const startDt = payload.startTime ? new Date(payload.startTime) : new Date();
  const istDate = !Number.isNaN(startDt.getTime())
    ? startDt.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" })
    : new Date().toISOString().slice(0, 10);
  const istTime = !Number.isNaN(startDt.getTime())
    ? startDt.toLocaleTimeString("en-US", {
        timeZone: "Asia/Kolkata",
        hour: "2-digit",
        minute: "2-digit",
        hour12: true,
      })
    : "11:00 AM";

  const requestCode = `CAL-${uid.replace(/[^a-zA-Z0-9]/g, "").slice(0, 8).toUpperCase()}`;

  await MeetingRequest.findOneAndUpdate(
    { calcomBookingUid: uid },
    {
      $setOnInsert: {
        requestCode,
        visitorName: attendeeName,
        visitorEmail: attendeeEmail,
        visitorPhone: attendeePhone,
        companyName: "Cal.com Booking",
        purpose: payload.title || "Cal.com Consultation",
        durationMinutes: 30,
        timezone: "Asia/Kolkata (IST)",
        assignedSpecialist: "Aeterna Team",
        calcomBookingUid: uid,
      },
      $set: {
        preferredDate: istDate,
        preferredTime: istTime,
        confirmedDate: istDate,
        confirmedTime: istTime,
        status: "Approved",
        calcomBookingId: payload.bookingId,
        calcomEventTypeId: payload.eventTypeId,
        calcomMeetingUrl: payload.metadata?.videoCallUrl,
      },
    },
    { upsert: true },
  );

  await Meeting.findOneAndUpdate(
    { calcomBookingUid: uid },
    {
      $set: {
        title: payload.title || `Cal.com Booking (${attendeeName})`,
        prospectName: attendeeName,
        prospectEmail: attendeeEmail,
        prospectPhone: attendeePhone,
        organisationName: "Cal.com Booking",
        date: istDate,
        time: istTime,
        durationMinutes: 30,
        assignedMember: "Aeterna Team",
        status: "Upcoming",
        calendarSyncStatus: "Synced",
        calcomBookingUid: uid,
        calcomBookingId: payload.bookingId,
        calcomEventTypeId: payload.eventTypeId,
        calcomMeetingUrl: payload.metadata?.videoCallUrl,
        linkedRequestCode: requestCode,
      },
    },
    { upsert: true },
  );

  const existingLead = await PublicEnquiry.findOne({ email: attendeeEmail });
  if (!existingLead && attendeeEmail !== "visitor@cal.com") {
    await PublicEnquiry.create({
      name: attendeeName,
      email: attendeeEmail,
      phone: attendeePhone,
      serviceInterestedIn: payload.title || "Cal.com Consultation",
      budget: "Cal.com Booking",
      message: `Booked via Cal.com (${requestCode}) for ${istDate} at ${istTime}.`,
      status: "New",
    });
  }

  res.status(200).json({ success: true, action: "upserted", uid, requestCode });
};
