import api from "@/config/axios";
import type { Drop } from "@/types/api";

export interface MediaSearchAnswer {
  query: string;
  words: string[];
  videos: Drop[];
  vibes: Drop[];
}

export const searchService = {
  media: async (q: string): Promise<MediaSearchAnswer> => {
    const response = await api.get<MediaSearchAnswer>("/search/media/", {
      params: { q },
    });
    return response.data;
  },
};

export default searchService;