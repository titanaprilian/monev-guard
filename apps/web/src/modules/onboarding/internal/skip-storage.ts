export const ONBOARDING_SKIP_KEY = 'monevguard:onboarding-skipped';

export function hasSkippedOnboarding(): boolean {
  try {
    return sessionStorage.getItem(ONBOARDING_SKIP_KEY) === 'true';
  } catch {
    return false;
  }
}

export function markOnboardingSkipped(): void {
  try {
    sessionStorage.setItem(ONBOARDING_SKIP_KEY, 'true');
  } catch {
    return;
  }
}
