import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

const applicationsApi = readFileSync(
  fileURLToPath(new URL('./applications.ts', import.meta.url).toString()),
  'utf8',
);
const jobScreen = readFileSync(
  fileURLToPath(new URL('../app/(candidate)/jobs/[id].tsx', import.meta.url).toString()),
  'utf8',
);

describe('application submission and withdrawal wiring', () => {
  it('sends the backend opportunity_id field', () => {
    expect(applicationsApi).toContain('opportunity_id: opportunityId');
    expect(applicationsApi).not.toContain('opportunityId: opportunityId');
  });

  it('the Withdraw button uses withdrawal, not apply', () => {
    expect(jobScreen).toContain('import { submitApplication, withdrawApplication }');
    expect(jobScreen).toContain('const withdrawMutation = useMutation');
    expect(jobScreen).toContain('return withdrawApplication(opportunity.my_application_id)');
    expect(jobScreen).not.toMatch(/label="Withdraw"[\s\S]{0,300}applyMutation\.mutate/);
  });
});
