export interface PhoneCodeOption {
  code: string; // e.g. "+225"
  countryCode: string; // ISO-2 e.g. "CI"
  label: string; // e.g. "Côte d'Ivoire (+225)"
}

export const PHONE_CODES: readonly PhoneCodeOption[] = [
  { code: "+213", countryCode: "DZ", label: "Algeria (+213)" },
  { code: "+244", countryCode: "AO", label: "Angola (+244)" },
  { code: "+32", countryCode: "BE", label: "Belgium (+32)" },
  { code: "+229", countryCode: "BJ", label: "Benin (+229)" },
  { code: "+267", countryCode: "BW", label: "Botswana (+267)" },
  { code: "+55", countryCode: "BR", label: "Brazil (+55)" },
  { code: "+226", countryCode: "BF", label: "Burkina Faso (+226)" },
  { code: "+257", countryCode: "BI", label: "Burundi (+257)" },
  { code: "+238", countryCode: "CV", label: "Cabo Verde (+238)" },
  { code: "+237", countryCode: "CM", label: "Cameroon (+237)" },
  { code: "+1", countryCode: "CA", label: "Canada (+1)" },
  { code: "+236", countryCode: "CF", label: "Central African Republic (+236)" },
  { code: "+235", countryCode: "TD", label: "Chad (+235)" },
  { code: "+269", countryCode: "KM", label: "Comoros (+269)" },
  { code: "+242", countryCode: "CG", label: "Congo (+242)" },
  { code: "+243", countryCode: "CD", label: "Congo DRC (+243)" },
  { code: "+225", countryCode: "CI", label: "Côte d'Ivoire (+225)" },
  { code: "+253", countryCode: "DJ", label: "Djibouti (+253)" },
  { code: "+20", countryCode: "EG", label: "Egypt (+20)" },
  { code: "+240", countryCode: "GQ", label: "Equatorial Guinea (+240)" },
  { code: "+251", countryCode: "ET", label: "Ethiopia (+251)" },
  { code: "+33", countryCode: "FR", label: "France (+33)" },
  { code: "+241", countryCode: "GA", label: "Gabon (+241)" },
  { code: "+220", countryCode: "GM", label: "Gambia (+220)" },
  { code: "+49", countryCode: "DE", label: "Germany (+49)" },
  { code: "+233", countryCode: "GH", label: "Ghana (+233)" },
  { code: "+224", countryCode: "GN", label: "Guinea (+224)" },
  { code: "+245", countryCode: "GW", label: "Guinea-Bissau (+245)" },
  { code: "+91", countryCode: "IN", label: "India (+91)" },
  { code: "+353", countryCode: "IE", label: "Ireland (+353)" },
  { code: "+39", countryCode: "IT", label: "Italy (+39)" },
  { code: "+81", countryCode: "JP", label: "Japan (+81)" },
  { code: "+254", countryCode: "KE", label: "Kenya (+254)" },
  { code: "+231", countryCode: "LR", label: "Liberia (+231)" },
  { code: "+218", countryCode: "LY", label: "Libya (+218)" },
  { code: "+352", countryCode: "LU", label: "Luxembourg (+352)" },
  { code: "+261", countryCode: "MG", label: "Madagascar (+261)" },
  { code: "+265", countryCode: "MW", label: "Malawi (+265)" },
  { code: "+223", countryCode: "ML", label: "Mali (+223)" },
  { code: "+222", countryCode: "MR", label: "Mauritania (+222)" },
  { code: "+230", countryCode: "MU", label: "Mauritius (+230)" },
  { code: "+52", countryCode: "MX", label: "Mexico (+52)" },
  { code: "+212", countryCode: "MA", label: "Morocco (+212)" },
  { code: "+258", countryCode: "MZ", label: "Mozambique (+258)" },
  { code: "+264", countryCode: "NA", label: "Namibia (+264)" },
  { code: "+31", countryCode: "NL", label: "Netherlands (+31)" },
  { code: "+227", countryCode: "NE", label: "Niger (+227)" },
  { code: "+234", countryCode: "NG", label: "Nigeria (+234)" },
  { code: "+48", countryCode: "PL", label: "Poland (+48)" },
  { code: "+351", countryCode: "PT", label: "Portugal (+351)" },
  { code: "+250", countryCode: "RW", label: "Rwanda (+250)" },
  { code: "+221", countryCode: "SN", label: "Senegal (+221)" },
  { code: "+232", countryCode: "SL", label: "Sierra Leone (+232)" },
  { code: "+27", countryCode: "ZA", label: "South Africa (+27)" },
  { code: "+82", countryCode: "KR", label: "South Korea (+82)" },
  { code: "+34", countryCode: "ES", label: "Spain (+34)" },
  { code: "+249", countryCode: "SD", label: "Sudan (+249)" },
  { code: "+46", countryCode: "SE", label: "Sweden (+46)" },
  { code: "+41", countryCode: "CH", label: "Switzerland (+41)" },
  { code: "+255", countryCode: "TZ", label: "Tanzania (+255)" },
  { code: "+228", countryCode: "TG", label: "Togo (+228)" },
  { code: "+216", countryCode: "TN", label: "Tunisia (+216)" },
  { code: "+256", countryCode: "UG", label: "Uganda (+256)" },
  { code: "+971", countryCode: "AE", label: "United Arab Emirates (+971)" },
  { code: "+44", countryCode: "GB", label: "United Kingdom (+44)" },
  { code: "+1", countryCode: "US", label: "United States (+1)" },
  { code: "+260", countryCode: "ZM", label: "Zambia (+260)" },
  { code: "+263", countryCode: "ZW", label: "Zimbabwe (+263)" },
] as const;

export function formatPhoneNumber(
  phoneCountryCode?: string | null,
  phoneNumber?: string | null
): string {
  const code = (phoneCountryCode ?? "").trim();
  const num = (phoneNumber ?? "").trim();
  if (!num) return "";
  return code ? `${code} ${num}` : num;
}

export function formatTeacherPhone(
  phoneCountryCode: string,
  phoneNumber: string
): string {
  return formatPhoneNumber(phoneCountryCode, phoneNumber);
}

export function getDefaultDialCodeForCountry(countryCode: string): string {
  const normalized = countryCode.trim().toUpperCase();
  const matched = PHONE_CODES.find((item) => item.countryCode === normalized);
  return matched?.code ?? "+225";
}
