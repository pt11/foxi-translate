import type { Tone } from "./tone";

/**
 * What kind of group this is, set with /type. It picks a sensible tone and tells
 * the translator what the chat is about, so the right words and register come out.
 */
export type GroupType =
  | "hotel" | "restaurant" | "realestate" | "factory" | "construction"
  | "business" | "recruitment" | "logistics" | "tour" | "family" | "friends";

export interface GroupTypeInfo {
  /** Short English label for Foxi's replies. */
  label: string;
  labelTh: string;
  tone: Tone;
  /** Added to each translation request. */
  context: string;
}

export const GROUP_TYPES: Record<GroupType, GroupTypeInfo> = {
  hotel: {
    label: "hotel", labelTh: "โรงแรม", tone: "formal",
    context: "Context: a hotel team and its guests. Use warm, courteous guest-service language. Room numbers, dates, times and prices stay exact.",
  },
  restaurant: {
    label: "restaurant", labelTh: "ร้านอาหาร", tone: "formal",
    context: "Context: a restaurant team, its suppliers or guests. Translate dishes, ingredients, quantities and allergy information carefully and exactly. An allergy (Thai แพ้, Chinese 过敏) is a medical danger: always translate it as an allergy, never as a dislike. If a dish name has no real translation, keep its original name.",
  },
  realestate: {
    label: "real estate", labelTh: "อสังหาริมทรัพย์", tone: "formal",
    context: "Context: a real-estate agent with buyers, tenants or owners. Use the correct property terms (booking fee, deposit, contract, transfer of ownership, common fee, sq.m.). Prices, sizes, floors, unit numbers and dates stay exact.",
  },
  factory: {
    label: "factory", labelTh: "โรงงาน", tone: "clear",
    context: "Context: a factory with managers and workers. Instructions must be easy for workers to follow: shifts, times, quantities, product and machine names, and safety warnings stay exact and clear.",
  },
  construction: {
    label: "construction", labelTh: "ก่อสร้าง", tone: "clear",
    context: "Context: a construction site with managers, foremen and workers. Instructions must be easy to follow: tasks, locations, times, measurements, materials and safety warnings stay exact and clear.",
  },
  business: {
    label: "business", labelTh: "ธุรกิจ", tone: "formal",
    context: "Context: a company team, its clients or business partners. Prices, dates, quantities, order and invoice numbers stay exact.",
  },
  recruitment: {
    label: "recruitment agency", labelTh: "จัดหางาน", tone: "clear",
    context: "Context: a recruitment agency with employers and foreign workers. Job details, wages, working hours, documents (passport, visa, work permit) and dates stay exact. Write so workers understand clearly; never make a job sound better or worse than the original says.",
  },
  logistics: {
    label: "logistics", labelTh: "ขนส่ง", tone: "clear",
    context: "Context: a logistics, delivery or warehouse team with dispatchers, drivers and loaders. Keep messages short and practical. Truck and route numbers, addresses, places, times, quantities, order and tracking numbers stay exact.",
  },
  tour: {
    label: "tour", labelTh: "ทัวร์", tone: "auto",
    context: "Context: a tour guide and travelers. Be friendly and polite. Meeting times, places and prices stay exact.",
  },
  family: {
    label: "family", labelTh: "ครอบครัว", tone: "casual",
    context: "Context: a family chat. Use the natural family words of each language (grandma, auntie, son and so on).",
  },
  friends: {
    label: "friends", labelTh: "เพื่อน", tone: "casual",
    context: "Context: friends chatting.",
  },
};

const ALIASES: Record<string, GroupType | "none"> = {
  hotel: "hotel", resort: "hotel", hostel: "hotel", โรงแรม: "hotel", รีสอร์ท: "hotel",
  restaurant: "restaurant", cafe: "restaurant", food: "restaurant", ร้านอาหาร: "restaurant", ร้าน: "restaurant",
  realestate: "realestate", property: "realestate", condo: "realestate", agent: "realestate",
  อสังหา: "realestate", อสังหาริมทรัพย์: "realestate",
  factory: "factory", workers: "factory", โรงงาน: "factory",
  construction: "construction", site: "construction", ก่อสร้าง: "construction", ไซต์งาน: "construction",
  business: "business", office: "business", company: "business", partner: "business", partners: "business", work: "business",
  ธุรกิจ: "business", บริษัท: "business", ออฟฟิศ: "business",
  recruitment: "recruitment", recruiting: "recruitment", agency: "recruitment", hr: "recruitment", จัดหางาน: "recruitment", นายหน้า: "recruitment",
  logistics: "logistics", delivery: "logistics", transport: "logistics", warehouse: "logistics", shipping: "logistics", drivers: "logistics",
  ขนส่ง: "logistics", โลจิสติกส์: "logistics", คลังสินค้า: "logistics", โกดัง: "logistics",
  tour: "tour", travel: "tour", guide: "tour", ทัวร์: "tour",
  family: "family", ครอบครัว: "family",
  friends: "friends", friend: "friends", เพื่อน: "friends",
  none: "none", clear: "none", other: "none", ไม่มี: "none",
};

/** "real estate", "Real-Estate" and "realestate" all work. */
export function normalizeGroupType(words: string[]): GroupType | "none" | null {
  const joined = words.join("").toLowerCase().replace(/[-_]/g, "");
  return ALIASES[joined] ?? ALIASES[(words[0] ?? "").toLowerCase()] ?? null;
}

export function isGroupType(value: unknown): value is GroupType {
  return typeof value === "string" && value in GROUP_TYPES;
}

export const GROUP_TYPE_LIST = "hotel, restaurant, realestate, factory, construction, business, recruitment, logistics, tour, family, friends";
