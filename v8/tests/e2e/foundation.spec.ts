import { expect, test } from '@playwright/test';

test('shows the temporary foundation status page', async ({ page }) => {
  await page.goto('/');

  await expect(
    page.getByRole('heading', {
      level: 1,
      name: 'HEVAE V8 — fondation technique',
    }),
  ).toBeVisible();
  await expect(
    page.getByText('Phase 1A : socle applicatif en cours de préparation.'),
  ).toBeVisible();
});
