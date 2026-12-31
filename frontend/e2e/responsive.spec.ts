import { test, expect } from '@playwright/test';

const VIEWPORTS = [
  { name: 'mobile-360', width: 360, height: 740 },
  { name: 'mobile-390', width: 390, height: 844 },
  { name: 'mobile-430', width: 430, height: 932 },
  { name: 'tablet-768', width: 768, height: 1024 },
  { name: 'desktop-1024', width: 1024, height: 768 },
  { name: 'desktop-1440', width: 1440, height: 900 },
];

for (const vp of VIEWPORTS) {
  test.describe(`Responsive layout @ ${vp.name}`, () => {
    test.use({ viewport: { width: vp.width, height: vp.height } });

    test('landing page has no horizontal overflow and shows core CTAs', async ({
      page,
    }) => {
      await page.goto('/');
      await expect(
        page.getByRole('heading', { name: /Meet Someone New/i }),
      ).toBeVisible();
      await expect(page.getByText('Random Text Chat')).toBeVisible();
      await expect(page.getByText('Random Video Chat')).toBeVisible();

      const hasOverflow = await page.evaluate(
        () =>
          document.documentElement.scrollWidth >
          document.documentElement.clientWidth,
      );
      expect(hasOverflow).toBe(false);
    });

    test('text chat workspace fits viewport without horizontal overflow', async ({
      page,
    }) => {
      await page.goto('/chat/text');
      await expect(page.getByText('Text Chat')).toBeVisible();

      const hasOverflow = await page.evaluate(
        () =>
          document.documentElement.scrollWidth >
          document.documentElement.clientWidth,
      );
      expect(hasOverflow).toBe(false);
    });

    test('video chat workspace fits viewport without horizontal overflow', async ({
      page,
    }) => {
      await page.goto('/chat/video');
      await expect(page.getByText('Video Chat')).toBeVisible();

      const hasOverflow = await page.evaluate(
        () =>
          document.documentElement.scrollWidth >
          document.documentElement.clientWidth,
      );
      expect(hasOverflow).toBe(false);
    });
  });
}
