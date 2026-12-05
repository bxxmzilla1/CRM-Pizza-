/** Public base URL of the app, used to build short links sent by SMS. */
export function appBaseUrl() {
  const base =
    process.env.PUBLIC_APP_URL ||
    (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "") ||
    "http://localhost:3000";
  return base.replace(/\/+$/, "");
}

export function couponLink(code: string) {
  return `${appBaseUrl()}/c/${code}`;
}
