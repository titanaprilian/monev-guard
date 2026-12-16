export const SETUP_READINESS_DISMISSED_KEY =
  'monevguard:setup-readiness-dismissed';

export function hasDismissedSetupReadiness(): boolean {
  try {
    return localStorage.getItem(SETUP_READINESS_DISMISSED_KEY) === 'true';
  } catch {
    return false;
  }
}

export function markSetupReadinessDismissed(): void {
  try {
    localStorage.setItem(SETUP_READINESS_DISMISSED_KEY, 'true');
  } catch {
    return;
  }
}
