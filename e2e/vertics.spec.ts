import { test, expect, type Page } from '@playwright/test'

const SHOTS = process.env.SHOTS_DIR
const shot = async (page: Page, name: string) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: false }) }
test.beforeEach(async ({ page }) => { await page.addInitScript(() => { try { sessionStorage.setItem('qanat.auth', 'u1') } catch { /* ignore */ } }) })

test('Sales Reports: pick a report, Summary and Detailed, filter, export to Excel', async ({ page }, info) => {
  await page.goto('/#/reports/sales-reports')
  await expect(page.getByRole('heading', { name: 'Sales Reports', level: 1 })).toBeVisible()
  await page.getByTestId('sr-from').fill('')
  await page.getByTestId('sr-salesman-item').check()
  const table = page.getByTestId('sr-table')
  await expect(table.locator('tbody tr.row-hl').first()).toContainText('total')
  await shot(page, `190-sales-reports-summary-${info.project.name}`)
  await page.getByTestId('sr-detailed').check()
  await expect(table.locator('tbody tr').first()).toContainText('Salesman:')
  await page.getByTestId('sr-code').selectOption('POS')
  await expect(page.getByTestId('sr-count')).toContainText('line')
  await shot(page, `191-sales-reports-detailed-${info.project.name}`)
  const dl = page.waitForEvent('download')
  await page.getByTestId('sr-xlsx').click()
  expect((await dl).suggestedFilename()).toMatch(/^Salesman-Item-Wise-.*\.xlsx$/)
  // month wise with trend
  await page.getByTestId('sr-trend').check()
  await expect(table.locator('thead')).toContainText('Change on last month')
  await page.getByTestId('sr-month-1').uncheck()
  await shot(page, `192-customer-sales-trend-${info.project.name}`)
})

test('Report builder: two group levels, footer sums and month-wise pivot', async ({ page }) => {
  await page.goto('/#/reports/library')
  await page.getByTestId('lib-search').fill('Customer + Item')
  await page.getByTestId('lib-Customer + Item Wise').click()
  await expect(page.getByTestId('rb-levels')).toBeVisible()
  await expect(page.getByTestId('rb-table').locator('thead')).toContainText('Item')
  await page.getByTestId('rb-sum-qty').uncheck()
  await expect(page.getByTestId('rb-table').locator('thead')).not.toContainText('Qty')
  await page.getByTestId('rb-pivot').check()
  await page.getByTestId('rb-pivot-by').selectOption('brand')
  await page.getByTestId('rb-trend').check()
  await expect(page.getByTestId('rb-table').locator('thead')).toContainText('Monthly average')
})
