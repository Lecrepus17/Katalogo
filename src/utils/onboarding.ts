import AsyncStorage from '@react-native-async-storage/async-storage';

export const ONBOARDING_STORAGE_KEY = '@katalogo:onboarding_completed_v1';

export interface OnboardingStateRecord {
  completed: boolean;
  skipped: boolean;
  completedAt: string;
}

export async function hasCompletedOnboarding(): Promise<boolean> {
  try {
    const raw = await AsyncStorage.getItem(ONBOARDING_STORAGE_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as Partial<OnboardingStateRecord>;
    return Boolean(parsed?.completed);
  } catch {
    return false;
  }
}

export async function markOnboardingCompleted(skipped = false): Promise<void> {
  const payload: OnboardingStateRecord = {
    completed: true,
    skipped: Boolean(skipped),
    completedAt: new Date().toISOString(),
  };
  await AsyncStorage.setItem(ONBOARDING_STORAGE_KEY, JSON.stringify(payload));
}

export async function resetOnboardingStatus(): Promise<void> {
  await AsyncStorage.removeItem(ONBOARDING_STORAGE_KEY);
}

/**
 * Evita exibir o tour inicial sobre rotas legais ou de callback OAuth.
 */
export function shouldAutoShowOnboarding(
  pathname: string | null | undefined,
  completed: boolean
): boolean {
  if (completed) return false;
  const clean = (pathname || '').toLowerCase();
  if (
    clean.includes('/privacy') ||
    clean.includes('/terms') ||
    clean.includes('/oauthredirect')
  ) {
    return false;
  }
  return true;
}
