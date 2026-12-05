export const TEMPLATE_VARIABLES = ["first_name", "name", "business_name", "review_link", "coupon"] as const;

export type TemplateVars = Record<(typeof TEMPLATE_VARIABLES)[number], string>;

export function templateUsesCoupon(template: string) {
  return /\{coupon\}/i.test(template);
}

export function templateVars(
  lead: { name: string },
  settings: { businessName: string; reviewUrl: string },
  couponLink = "",
): TemplateVars {
  return {
    first_name: lead.name.trim().split(/\s+/)[0] ?? "",
    name: lead.name.trim(),
    business_name: settings.businessName,
    review_link: settings.reviewUrl,
    coupon: couponLink,
  };
}

/** Replaces {variables} (case-insensitive, so {Coupon} works too). Unknown ones are left as-is. */
export function renderTemplate(template: string, vars: TemplateVars) {
  return template.replace(/\{(\w+)\}/g, (match, key: string) => {
    const name = key.toLowerCase();
    return name in vars ? vars[name as keyof TemplateVars] : match;
  });
}

const GSM_7 =
  /^[@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !"#¤%&'()*+,\-./0-9:;<=>?¡A-ZÄÖÑÜ§¿a-zäöñüà^{}\\[~\]|€]*$/;

/** Estimates how many SMS segments Twilio will bill for a message. */
export function smsSegments(text: string) {
  if (!text) return { segments: 0, unicode: false };
  const unicode = !GSM_7.test(text);
  const length = unicode ? [...text].length : text.length + (text.match(/[\^{}\\[~\]|€]/g)?.length ?? 0);
  const single = unicode ? 70 : 160;
  const multi = unicode ? 67 : 153;
  return { segments: length <= single ? 1 : Math.ceil(length / multi), unicode };
}
