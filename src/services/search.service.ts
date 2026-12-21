import api from "@/config/axios";
import type { Drop, UserCard } from "@/types/api";

export interface EverythingAnswer {
  query: string;
  people: UserCard[];
  results: Drop[];
  words: { text?: string; key?: string; count?: number }[];
  places: { place?: string; count?: number }[];
}

export interface PlacesAnswer {
  query: string;
  places: { place?: string; count?: number }[];
}

export interface TagSuggestion {
  text: string;
  count: number;
}

export interface TrendRow {
  rank?: number;
  kind?: string;
  text?: string;
  display?: string;
  posts?: number;
  total_posts?: number;
  authors?: number;
  lift?: number | null;
  is_new?: boolean;
}

export interface TrendsAnswer {
  country?: string;
  window?: string;
  kind?: string;
  fallback?: boolean;
  words_pending?: boolean;
  min_posts?: number;
  min_authors?: number;
  enough?: boolean;
  trends?: TrendRow[];
}

export interface MediaSearchAnswer {
  query: string;
  words: string[];
  videos: Drop[];
  vibes: Drop[];
}

function placeName(row: unknown): string {
  if (typeof row === "string") return row.trim();
  if (row && typeof row === "object") {
    const one = row as Record<string, unknown>;
    for (const key of ["name", "title", "label", "place", "display_name"]) {
      const value = one[key];
      if (typeof value === "string" && value.trim()) return value.trim();
    }
  }
  return "";
}

export const searchService = {
  media: async (q: string): Promise<MediaSearchAnswer> => {
    const response = await api.get<MediaSearchAnswer>("/search/media/", {
      params: { q },
    });
    return response.data;
  },

  everything: async (q: string): Promise<EverythingAnswer> => {
    const response = await api.get<EverythingAnswer>("/search/", {
      params: { q },
    });
    return response.data;
  },

  drops: async (q: string): Promise<Drop[]> => {
    const response = await api.get<{ results: Drop[] }>("/search/drops/", {
      params: { q },
    });
    return response.data.results ?? [];
  },

  popular: async (): Promise<Drop[]> => {
    const response = await api.get<{ results: Drop[] }>("/search/popular/");
    return response.data.results ?? [];
  },

  suggestedPeople: async (): Promise<UserCard[]> => {
    const response = await api.get<{ results: UserCard[] }>("/search/people/");
    return response.data.results ?? [];
  },

  trends: async (params: { window?: "24h" | "7d" } = {}): Promise<TrendsAnswer> => {
    const response = await api.get<TrendsAnswer>("/tags/trends/", { params });
    return response.data;
  },

  trendingTags: async (): Promise<TagSuggestion[]> => {
    const response = await api.get<{
      trends?: { text?: string; count?: number }[];
    }>("/tags/trending/");
    return (response.data.trends ?? [])
      .map((one) => ({
        text: String(one?.text ?? "").trim(),
        count: Number(one?.count ?? 0),
      }))
      .filter((one) => one.text);
  },

  tags: async (q: string): Promise<TagSuggestion[]> => {
    const response = await api.get<{
      suggestions?: { text?: string; count?: number }[];
    }>("/tags/suggest/", { params: { q } });
    return (response.data.suggestions ?? [])
      .map((one) => ({
        text: String(one?.text ?? "").trim(),
        count: Number(one?.count ?? 0),
      }))
      .filter((one) => one.text);
  },

  placeRows: async (q: string): Promise<PlacesAnswer> => {
    const response = await api.get<PlacesAnswer>("/search/places/", {
      params: { q },
    });
    return response.data;
  },

  placeDrops: async (
    place: string,
    cursor?: string | null,
  ): Promise<{ results: Drop[]; next: string | null }> => {
    const response = await api.get<{ results?: Drop[]; next?: string | null }>(
      `/search/places/${encodeURIComponent(place)}/`,
      cursor ? { params: { cursor } } : undefined,
    );
    return {
      results: response.data.results ?? [],
      next: response.data.next ?? null,
    };
  },

  places: async (q: string): Promise<string[]> => {
    const response = await api.get<Record<string, unknown>>("/search/places/", {
      params: { q },
    });
    const rows = Array.isArray(response.data?.places)
      ? (response.data.places as unknown[])
      : [];
    const names: string[] = [];
    for (const row of rows) {
      const name = placeName(row);
      if (name && !names.includes(name)) names.push(name);
    }
    return names;
  },
};

export default searchService;