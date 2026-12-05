/** Converts user input into E.164 (e.g. +17805551234), or null if it isn't a valid number. */
export function normalizePhone(input: string, defaultCountryCode = "1"): string | null {
  const trimmed = input.trim();
  const digits = trimmed.replace(/\D/g, "");

  if (trimmed.startsWith("+")) {
    if (digits.startsWith("1")) return isValidNanp(digits.slice(1)) ? `+${digits}` : null;
    return digits.length >= 8 && digits.length <= 15 ? `+${digits}` : null;
  }

  if (defaultCountryCode === "1") {
    if (digits.length === 10 && isValidNanp(digits)) return `+1${digits}`;
    if (digits.length === 11 && digits.startsWith("1") && isValidNanp(digits.slice(1))) return `+${digits}`;
    return null;
  }

  const national = digits.replace(/^0+/, "");
  const full = `${defaultCountryCode}${national}`;
  return full.length >= 8 && full.length <= 15 ? `+${full}` : null;
}

function isValidNanp(tenDigits: string) {
  return /^[2-9]\d{2}[2-9]\d{6}$/.test(tenDigits);
}

/** Pretty-prints a stored E.164 number, e.g. +17805551234 -> (780) 555-1234. */
export function formatPhone(e164: string) {
  const match = /^\+1(\d{3})(\d{3})(\d{4})$/.exec(e164);
  return match ? `(${match[1]}) ${match[2]}-${match[3]}` : e164;
}

/** Formats as the user types, for North American numbers. */
export function formatPhoneInput(value: string) {
  if (value.trim().startsWith("+")) return value;
  const digits = value.replace(/\D/g, "").replace(/^1(?=\d{10})/, "").slice(0, 10);
  if (digits.length < 4) return digits;
  if (digits.length < 7) return `(${digits.slice(0, 3)}) ${digits.slice(3)}`;
  return `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`;
}
