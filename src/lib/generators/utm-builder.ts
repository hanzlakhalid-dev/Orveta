import { toWebUrl } from "./web-address";

export interface UtmInput {
  url: string;
  source: string;
  medium: string;
  campaign: string;
  term: string;
  content: string;
}

export const defaultUtmInput: UtmInput = {
  url: "",
  source: "",
  medium: "",
  campaign: "",
  term: "",
  content: "",
};

export interface UtmPreset {
  label: string;
  source: string;
  medium: string;
}

export const utmPresets: UtmPreset[] = [
  { label: "Google / CPC", source: "google", medium: "cpc" },
  { label: "Facebook / CPC", source: "facebook", medium: "cpc" },
  { label: "Instagram / Social", source: "instagram", medium: "social" },
  { label: "LinkedIn / Social", source: "linkedin", medium: "social" },
  { label: "Newsletter / Email", source: "newsletter", medium: "email" },
];


/** Builds a full UTM-tagged URL, or null if the base URL isn't valid. */
export function buildUtmUrl(input: UtmInput): string | null {
  const parsed = toWebUrl(input.url);
  if (!parsed) return null;

  const params: [string, string][] = [
    ["utm_source", input.source.trim()],
    ["utm_medium", input.medium.trim()],
    ["utm_campaign", input.campaign.trim()],
    ["utm_term", input.term.trim()],
    ["utm_content", input.content.trim()],
  ];

  for (const [key, value] of params) {
    if (value) parsed.searchParams.set(key, value);
  }

  return parsed.toString();
}

export interface SavedCampaign {
  id: string;
  label: string;
  url: string;
  createdAt: number;
}

export const UTM_STORAGE_KEY = "orveta:utm-campaigns";
