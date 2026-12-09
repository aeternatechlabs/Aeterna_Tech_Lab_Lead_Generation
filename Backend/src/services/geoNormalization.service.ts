const STATE_ALIASES: Record<string, string> = {
  "andhra pradesh": "Andhra Pradesh",
  ap: "Andhra Pradesh",
  "arunachal pradesh": "Arunachal Pradesh",
  assam: "Assam",
  bihar: "Bihar",
  chhattisgarh: "Chhattisgarh",
  chattisgarh: "Chhattisgarh",
  goa: "Goa",
  gujarat: "Gujarat",
  haryana: "Haryana",
  "himachal pradesh": "Himachal Pradesh",
  hp: "Himachal Pradesh",
  jharkhand: "Jharkhand",
  karnataka: "Karnataka",
  kerala: "Kerala",
  "madhya pradesh": "Madhya Pradesh",
  mp: "Madhya Pradesh",
  maharashtra: "Maharashtra",
  mh: "Maharashtra",
  manipur: "Manipur",
  meghalaya: "Meghalaya",
  mizoram: "Mizoram",
  nagaland: "Nagaland",
  odisha: "Odisha",
  orissa: "Odisha",
  punjab: "Punjab",
  rajasthan: "Rajasthan",
  sikkim: "Sikkim",
  "tamil nadu": "Tamil Nadu",
  tamilnadu: "Tamil Nadu",
  tn: "Tamil Nadu",
  telangana: "Telangana",
  ts: "Telangana",
  tripura: "Tripura",
  "uttar pradesh": "Uttar Pradesh",
  up: "Uttar Pradesh",
  uttarakhand: "Uttarakhand",
  uttaranchal: "Uttarakhand",
  "west bengal": "West Bengal",
  wb: "West Bengal",
  // Union Territories
  "andaman and nicobar islands": "Andaman and Nicobar Islands",
  "andaman & nicobar islands": "Andaman and Nicobar Islands",
  chandigarh: "Chandigarh",
  "dadra and nagar haveli and daman and diu":
    "Dadra and Nicobar & Daman and Diu".includes("Daman")
      ? "Dadra and Nagar Haveli and Daman and Diu"
      : "Dadra and Nagar Haveli and Daman and Diu",
  "dadra and nagar haveli": "Dadra and Nagar Haveli and Daman and Diu",
  "daman and diu": "Dadra and Nagar Haveli and Daman and Diu",
  delhi: "Delhi",
  "nct of delhi": "Delhi",
  "new delhi": "Delhi",
  "jammu and kashmir": "Jammu and Kashmir",
  "jammu & kashmir": "Jammu and Kashmir",
  jk: "Jammu and Kashmir",
  ladakh: "Ladakh",
  lakshadweep: "Lakshadweep",
  puducherry: "Puducherry",
  pondicherry: "Puducherry",
};

const CITY_ALIASES: Record<string, string> = {
  bangalore: "Bengaluru",
  bombay: "Mumbai",
  calcutta: "Kolkata",
  madras: "Chennai",
  poona: "Pune",
  baroda: "Vadodara",
  trivandrum: "Thiruvananthapuram",
  cochin: "Kochi",
  mysore: "Mysuru",
  mangalore: "Mangaluru",
  benares: "Varanasi",
  gurgaon: "Gurugram",
  allahabad: "Prayagraj",
};

function toTitleCase(input: string): string {
  return input
    .trim()
    .replace(/\s+/g, " ")
    .split(" ")
    .map((word) =>
      word.length > 0 ? word[0].toUpperCase() + word.slice(1).toLowerCase() : "",
    )
    .join(" ");
}

export function normalizeIndianState(rawState?: string): string | undefined {
  if (!rawState) return undefined;
  const cleaned = rawState
    .trim()
    .toLowerCase()
    .replace(/[._]+/g, " ")
    .replace(/\s+/g, " ");
  if (!cleaned) return undefined;
  return STATE_ALIASES[cleaned] || toTitleCase(cleaned);
}

export function normalizeIndianCityOrDistrict(
  rawValue?: string,
): string | undefined {
  if (!rawValue) return undefined;
  const cleaned = rawValue.trim().replace(/\s+/g, " ");
  if (!cleaned) return undefined;
  const lower = cleaned.toLowerCase();
  return CITY_ALIASES[lower] || toTitleCase(cleaned);
}

export function normalizeIndianPincode(rawPin?: string): string | undefined {
  if (!rawPin) return undefined;
  const digits = rawPin.replace(/\D/g, "");
  if (!/^[1-9][0-9]{5}$/.test(digits)) return undefined;
  return digits;
}

export function haversineDistanceMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6_371_000;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}
