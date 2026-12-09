const RESEND_API_URL = "https://api.resend.com/emails";

export interface SendEmailInput {
  to: string;
  subject: string;
  text: string;
  html?: string;
  from?: string;
  replyTo?: string;
}

export interface SendEmailResult {
  success: boolean;
  id?: string;
  error?: string;
}

export function getResendApiKey(): string {
  return String(process.env.RESEND_API_KEY || "").trim();
}

export function isResendConfigured(): boolean {
  return Boolean(getResendApiKey());
}

export function getResendFromAddress(fallback?: string): string {
  const configured = String(process.env.RESEND_FROM_EMAIL || "").trim();
  if (configured) return configured;
  if (fallback && fallback.includes("@") && !fallback.endsWith("@aeterna.tech")) {
    return fallback;
  }
  return "Aeterna Tech Labs <onboarding@resend.dev>";
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatBodyParagraphsHtml(text: string): string {
  const blocks = text
    .trim()
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean);

  if (blocks.length === 0) return "";

  return blocks
    .map((block) => {
      const safe = escapeHtml(block).replace(/\n/g, "<br />");
      return `<p style="margin:0 0 14px 0;font-size:15px;line-height:1.65;color:#272B24;">${safe}</p>`;
    })
    .join("\n");
}

export function buildProfessionalEmailHtml(params: {
  subject: string;
  body: string;
  contactName?: string;
  organisationName?: string;
  senderEmail?: string;
  followUpDate?: string;
}): string {
  const safeSubject = escapeHtml(params.subject);
  const safeOrg = params.organisationName
    ? escapeHtml(params.organisationName)
    : "";
  const safeSender = escapeHtml(params.senderEmail || "contact@aeterna.tech");
  const bodyHtml = formatBodyParagraphsHtml(params.body);
  const followUpHtml = params.followUpDate
    ? `<div style="margin:18px 0 0 0;padding:12px 14px;background-color:#F7F5EF;border-left:3px solid #E8412C;border-radius:6px;font-size:13px;color:#52584D;">
        <strong style="color:#181A17;">Follow-up scheduled:</strong> ${escapeHtml(params.followUpDate)}
      </div>`
    : "";

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeSubject}</title>
</head>
<body style="margin:0;padding:0;background-color:#F2EFE6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#181A17;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#F2EFE6;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background-color:#FCFBF8;border:1px solid #D8D2C2;border-radius:16px;overflow:hidden;">
          <!-- Header -->
          <tr>
            <td style="background-color:#181A17;padding:24px 28px;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                <tr>
                  <td>
                    <span style="display:inline-block;width:8px;height:8px;border-radius:50%;background-color:#E8412C;margin-right:8px;vertical-align:middle;"></span>
                    <span style="font-size:12px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:#9CAF88;vertical-align:middle;">Aeterna Tech Labs</span>
                  </td>
                  ${safeOrg ? `<td align="right" style="font-size:12px;color:#D8D2C2;">${safeOrg}</td>` : ""}
                </tr>
              </table>
              <h1 style="margin:12px 0 0 0;font-size:20px;line-height:1.35;font-weight:700;color:#F7F5EF;">${safeSubject}</h1>
            </td>
          </tr>

          <!-- Body -->
          <tr>
            <td style="padding:28px;">
              ${bodyHtml}
              ${followUpHtml}
            </td>
          </tr>

          <!-- Signature -->
          <tr>
            <td style="padding:0 28px 24px 28px;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-top:1px solid #EBE6D8;padding-top:18px;">
                <tr>
                  <td>
                    <p style="margin:0;font-size:14px;font-weight:700;color:#181A17;">Aeterna Tech Labs</p>
                    <p style="margin:3px 0 0 0;font-size:12px;color:#52584D;">Engineering, Web Platforms &amp; Digital Growth</p>
                    <p style="margin:4px 0 0 0;font-size:12px;color:#52584D;">Reply to: <a href="mailto:${safeSender}" style="color:#E8412C;text-decoration:none;">${safeSender}</a></p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="background-color:#F7F5EF;padding:14px 28px;border-top:1px solid #EBE6D8;font-size:11px;color:#6E7468;text-align:center;">
              Sent by Aeterna Tech Labs CRM &middot; Please reply directly to this email if you have any questions.
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export async function sendEmailWithResend(
  input: SendEmailInput,
): Promise<SendEmailResult> {
  const apiKey = getResendApiKey();
  if (!apiKey) {
    return {
      success: false,
      error: "RESEND_API_KEY is not configured in Backend/.env.",
    };
  }

  try {
    const res = await fetch(RESEND_API_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: getResendFromAddress(input.from),
        to: [input.to],
        subject: input.subject,
        text: input.text,
        ...(input.html ? { html: input.html } : {}),
        ...(input.replyTo ? { reply_to: input.replyTo } : {}),
      }),
      signal: AbortSignal.timeout(15_000),
    });

    const body = (await res.json().catch(() => ({}))) as {
      id?: string;
      message?: string;
      error?: { message?: string };
    };

    if (!res.ok) {
      return {
        success: false,
        error:
          body.message ||
          body.error?.message ||
          `Resend API returned HTTP ${res.status}`,
      };
    }

    return {
      success: true,
      id: body.id ? String(body.id) : undefined,
    };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}
