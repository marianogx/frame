import { test, expect } from '@playwright/test';

test('English, Spanish, and Portuguese pages are translated and crawlable', async ({ page }) => {
  const pages = [
    { path: '/', language: 'en', title: 'Free AVI to MP4 Converter Online — Private & Local | Frame', heading: 'Your videos.' },
    { path: '/es/', language: 'es', title: 'Convertir AVI a MP4 gratis y en privado | Frame', heading: 'Tus videos.' },
    { path: '/pt/', language: 'pt', title: 'Converter AVI para MP4 grátis e com privacidade | Frame', heading: 'Seus vídeos.' },
  ];

  for (const localizedPage of pages) {
    await page.goto(localizedPage.path);
    await expect(page.locator('html')).toHaveAttribute('lang', localizedPage.language);
    await expect(page).toHaveTitle(localizedPage.title);
    await expect(page.locator('h1')).toContainText(localizedPage.heading);
    await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', /.+/);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', new RegExp(`/${localizedPage.language === 'en' ? '$' : `${localizedPage.language}/$`}`));
    await expect(page.locator('link[rel="alternate"][hreflang]')).toHaveCount(4);
    const structuredData = await page.locator('script[type="application/ld+json"]').textContent();
    expect(JSON.parse(structuredData).inLanguage).toBe(localizedPage.language);
    await expect(page.locator('.language-switch a[aria-current="page"]')).toHaveAttribute('lang', localizedPage.language);
  }

  await page.getByRole('link', { name: 'ES' }).click();
  await expect(page).toHaveURL(/\/es\/$/);
  await expect(page.getByRole('button', { name: 'Elegir una carpeta' })).toBeVisible();
  await page.getByRole('link', { name: 'PT' }).click();
  await expect(page).toHaveURL(/\/pt\/$/);
  await expect(page.getByRole('button', { name: 'Escolher uma pasta' })).toBeVisible();
});
