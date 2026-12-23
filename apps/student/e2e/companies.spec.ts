import { test, expect } from '@playwright/test';
import { as, open } from './helpers';

test.use(as('sneha'));

test('a company page brings together questions, offers, mocks, contacts, and your own process', async ({ page }) => {
  await open(page, '/companies');
  await page.getByLabel('Search companies').fill('mckinsey');
  await page.getByRole('link', { name: /McKinsey/ }).first().click();
  await page.waitForURL('**/companies/mckinsey');

  const section = (name: string) => page.getByRole('region', { name, exact: true });
  await expect(section('Offers reported').getByText('Associate')).toBeVisible();
  await expect(section('Offers reported').getByText(/An average appears at 5/)).toBeVisible();
  await expect(section('Mock sessions').getByText('Ananya Raghavan')).toBeVisible();
  await expect(section('Your contacts').getByText('Ananya Raghavan')).toBeVisible();
  await expect(section('What they asked here')).toBeVisible();
  await expect(section('Your process')).toBeVisible();

  await page.goto('/companies/bain');
  await expect(section('On campus').getByText('Pre-placement talk')).toBeVisible();
  await expect(section('What they asked here').getByText(/Case interview ·/)).toBeVisible();
});

test('tracking a company from its page fills in the form', async ({ page }) => {
  await open(page, '/companies/goldman');
  await page.getByRole('link', { name: 'Track', exact: true }).click();
  await expect(page.getByRole('dialog').getByLabel('Company')).toHaveValue('Goldman Sachs');
});

test('a company nobody has mentioned says so', async ({ page }) => {
  await open(page, '/companies/nosuchcompany');
  await expect(page.getByText(/Nobody on your campus has added anything/)).toBeVisible();
});
