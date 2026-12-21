import api from "@/config/axios";
import type { OnboardingPayload, OnboardingReward } from "@/types/api";

export const onboardingService = {
  status: async (): Promise<OnboardingPayload> => {
    const response = await api.get<OnboardingPayload>("/onboarding/");
    return response.data;
  },

  claim: async (): Promise<OnboardingReward & { reason?: string }> => {
    const response = await api.post<OnboardingReward & { reason?: string }>(
      "/onboarding/reward/",
      {},
    );
    return response.data;
  },

  visit: async (task: string): Promise<{ done?: boolean }> => {
    const response = await api.post<{ done?: boolean }>("/onboarding/visit/", {
      task,
    });
    return response.data;
  },
};

export default onboardingService;