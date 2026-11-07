// Keep the two original database values and UI identifiers backward compatible.
export const categories = [
  {
    value: "volunteering",
    type: "volunteer",
    label: "Volunteering",
    icon: "leaf",
    tone: "green",
    marker: "♧",
    color: "#059669",
    shortLabel: "Volunteering",
  },
  {
    value: "community_event",
    type: "event",
    label: "Community Events",
    icon: "calendar",
    tone: "purple",
    marker: "◈",
    color: "#7C3AED",
    shortLabel: "Community Events",
  },
  {
    value: "networking",
    type: "networking",
    label: "Networking & Professional Development",
    icon: "network",
    tone: "blue",
    marker: "↗",
    color: "#2563EB",
    shortLabel: "Networking",
  },
  {
    value: "education",
    type: "education",
    label: "Education & Workshops",
    icon: "book",
    tone: "blue",
    marker: "▤",
    color: "#D97706",
    shortLabel: "Education",
  },
  {
    value: "sports",
    type: "sports",
    label: "Sports & Recreation",
    icon: "ball",
    tone: "blue",
    marker: "●",
    color: "#DC2626",
    shortLabel: "Sports",
  },
  {
    value: "arts",
    type: "arts",
    label: "Arts & Culture",
    icon: "palette",
    tone: "blue",
    marker: "✧",
    color: "#DB2777",
    shortLabel: "Arts & Culture",
  },
  {
    value: "wellness",
    type: "wellness",
    label: "Health & Wellness",
    icon: "heart",
    tone: "blue",
    marker: "♡",
    color: "#0891B2",
    shortLabel: "Wellness",
  },
] as const;
export type CategoryId = (typeof categories)[number]["value"];
export type EventType = (typeof categories)[number]["type"];
export function categoryForType(type: string) {
  return categories.find((c) => c.type === type) ?? categories[1];
}
export function categoryForValue(value: string) {
  return categories.find((c) => c.value === value) ?? categories[1];
}

export const categoryTextColor = "#334155";

// Shared CSS variables keep category presentation independent of filtering identifiers.
export function categoryStyle(category: (typeof categories)[number]) {
  return { "--category-text": categoryTextColor, "--category-color": category.color, "--category-background": `${category.color}12` } as import("react").CSSProperties;
}
