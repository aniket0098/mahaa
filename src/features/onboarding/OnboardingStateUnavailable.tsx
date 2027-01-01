/**
 * A protected route whose onboarding status could not be checked yet.
 *
 * This is deliberately a retry surface instead of a redirect: a network or
 * service error cannot be used as evidence that a returning user needs the
 * Basic profile step.
 */

import { Screen } from '@/components/ui/Screen';
import { StatusBanner } from '@/components/ui/StatusBanner';

export function OnboardingStateUnavailable({ onRetry }: { onRetry: () => void }) {
  return (
    <Screen testID="onboarding-state-unavailable">
      <StatusBanner
        title="We couldn't check your onboarding progress"
        description="Your session is still active. Check your connection and try again."
        onRetry={onRetry}
      />
    </Screen>
  );
}
