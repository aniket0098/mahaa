/**
 * The wizard's screens, per role — pure data, no React.
 *
 * The split between `required` and optional is the approved field list made
 * explicit. Only a `required: true` step can keep somebody in the flow, so this
 * table is the single place that decides what gates completion; the server's
 * `GET /onboarding/state` is what decides whether each of them is *done*.
 *
 * Candidate profile setup is optional. New and returning candidates go straight
 * to Home; these screens remain available to people who choose to add details.
 *
 *  - **basics** — headline, location, and bio. Optional and editable from Profile.
 *  - **about** — education and skills, editable from `/profile/education` and
 *    `/profile/skills`.
 *  - **photo** — optional, and always was.
 *  - **review** — the finish screen.
 *
 * **What was removed and where it went.** `experience`, `preferences` and `links`
 * are gone *from onboarding only*. Nothing was deleted from the product: work
 * history and projects live at `/profile/experience` and `/profile/projects`,
 * preferences at `/profile/preferences`, and the Profile screen's section list is
 * unchanged. They remain optional because a profile gate stops a new user seeing
 * anything at all, not because the details are unimportant.
 *
 * **`links` was also the emptiest of them** — its screen was a notice card with
 * no endpoint behind it, so it asked the user to pass through a step that could
 * not save anything.
 */

export interface StepMeta {
  key: string;
  label: string;
  description: string;
  /** Whether this step blocks entry to the role's home. */
  required: boolean;
}

/**
 * The starting index of a wizard.
 *
 * Always 0: a flow opens at its first screen. It exists as a named function so
 * callers do not each hardcode `0`, which is how a future role with a different
 * starting step (an employer whose first question is the company, say) would end
 * up with the number baked into five call sites.
 */
export function firstStepIndex(_steps: readonly StepMeta[]): number {
  return 0;
}

export const CANDIDATE_STEPS: readonly StepMeta[] = [
  {
    key: 'basics',
    label: 'Basic profile',
    description: 'Add the headline, location, and bio employers see first. Optional.',
    required: false,
  },
  {
    // The merged education + skills screen. Both are optional profile details.
    key: 'about',
    label: 'About You',
    description: 'Add your education and the skills you want to be known for. Optional.',
    required: false,
  },
  {
    key: 'photo',
    label: 'Profile photo',
    description: 'Add a photo from your camera or gallery. Optional.',
    required: false,
  },
  {
    key: 'review',
    label: 'Review and finish',
    description: 'Check everything, then finish and open your dashboard.',
    // The review screen is how the wizard ends, so it must always be present. It
    // is not itself a gate — the server decides completion from the real data —
    // but without this entry the last screen is an optional step whose Continue
    // has nowhere to go, and the account can never leave the wizard.
    required: false,
  },
];

export const EMPLOYER_STEPS: readonly StepMeta[] = [
  {
    key: 'profile',
    label: 'Your profile',
    description: 'Add a photo, your designation, and a phone number. Optional.',
    required: false,
  },
  {
    key: 'company',
    label: 'Company',
    description: 'Create the company you hire through. This one is required.',
    required: true,
  },
  {
    key: 'verification',
    label: 'Verification',
    description: 'See where your company stands. Optional to act on now.',
    required: false,
  },
  {
    key: 'review',
    label: 'Review and finish',
    description: 'Check your recruiter and company details, then finish.',
    required: false,
  },
];

export const COLLEGE_STEPS: readonly StepMeta[] = [
  {
    key: 'profile',
    label: 'Your contact profile',
    description: 'Add a photo and your designation as the contact person. Optional.',
    required: false,
  },
  {
    key: 'institution',
    label: 'Institution',
    description: "Add your institution's name and details.",
    required: true,
  },
  {
    key: 'programs',
    label: 'Programs',
    description: 'Add at least one course or program you offer.',
    required: true,
  },
  {
    key: 'verification',
    label: 'Verification',
    description: 'See where your institution stands. Optional to act on now.',
    required: false,
  },
  {
    key: 'review',
    label: 'Review and finish',
    description: 'Check your institution and programs, then finish.',
    required: false,
  },
];

/**
 * The step every role's wizard ends on.
 *
 * Exported as a constant rather than repeated per role so `OnboardingStepView` can
 * route on the key without each list drifting into its own spelling.
 */
export const REVIEW_STEP_KEY = 'review';

/** The screens for a role, in the order they are presented. */
export function stepsForRole(role: string | undefined): readonly StepMeta[] {
  if (role === 'employer') return EMPLOYER_STEPS;
  if (role === 'college') return COLLEGE_STEPS;
  return CANDIDATE_STEPS;
}

/** The required keys for a role — the gate, and nothing else. */
export function requiredKeys(role: string | undefined): readonly string[] {
  return stepsForRole(role)
    .filter((step) => step.required)
    .map((step) => step.key);
}
