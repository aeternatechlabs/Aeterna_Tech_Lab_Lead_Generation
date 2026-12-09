export const QUEUE_NAMES = {
  COMPANY_SYNC: "company-sync",
  GST_BUSINESS_SYNC: "gst-business-sync",
  LOCAL_BUSINESS_DISCOVERY: "local-business-discovery",
  COLLEGE_SYNC: "college-sync",
  KPPP_SYNC: "kppp-sync",
  WEBSITE_DISCOVERY: "website-discovery",
  CONTACT_ENRICHMENT: "contact-enrichment",
  CONTACT_VERIFICATION: "contact-verification",
  DEDUPLICATION_ANALYTICS: "deduplication-analytics",
} as const;

export type QueueName = (typeof QUEUE_NAMES)[keyof typeof QUEUE_NAMES];
