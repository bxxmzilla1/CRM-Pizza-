import "server-only";
import { db } from "./db";

export type Settings = {
  businessName: string;
  logoUrl: string;
  reviewUrl: string;
  headline: string;
  subheadline: string;
  buttonText: string;
  autoSmsEnabled: boolean;
  autoSmsTemplate: string;
};

const KEYS: Record<keyof Settings, string> = {
  businessName: "business_name",
  logoUrl: "logo_url",
  reviewUrl: "review_url",
  headline: "headline",
  subheadline: "subheadline",
  buttonText: "button_text",
  autoSmsEnabled: "auto_sms_enabled",
  autoSmsTemplate: "auto_sms_template",
};

export function defaultSettings(): Settings {
  return {
    businessName: process.env.BUSINESS_NAME || "Buster's Pizza & Donair",
    logoUrl: "",
    reviewUrl: process.env.GOOGLE_REVIEW_URL || "",
    headline: "Loved your pizza?",
    subheadline:
      "Tell us who you are, then share your experience on Google. It takes less than a minute and helps our local shop a ton!",
    buttonText: "Leave a Google Review",
    autoSmsEnabled: true,
    autoSmsTemplate:
      "Hi {first_name}, thanks for choosing {business_name}! If you haven't yet, we'd love your review: {review_link} Reply STOP to opt out.",
  };
}

export async function getSettings(): Promise<Settings> {
  const sql = await db();
  const rows = await sql<{ key: string; value: string }[]>`select key, value from settings`;
  const stored = new Map(rows.map((r) => [r.key, r.value]));
  const settings = defaultSettings();

  for (const [field, key] of Object.entries(KEYS) as [keyof Settings, string][]) {
    const value = stored.get(key);
    if (value === undefined) continue;
    if (field === "autoSmsEnabled") settings.autoSmsEnabled = value === "true";
    else settings[field] = value;
  }
  return settings;
}

export async function saveSettings(settings: Settings) {
  const sql = await db();
  const rows = (Object.entries(KEYS) as [keyof Settings, string][]).map(([field, key]) => ({
    key,
    value: String(settings[field]),
  }));
  await sql`
    insert into settings ${sql(rows, "key", "value")}
    on conflict (key) do update set value = excluded.value
  `;
}
