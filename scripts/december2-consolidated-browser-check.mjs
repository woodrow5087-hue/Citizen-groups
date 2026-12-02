// Cross-branch regression: approved onboarding and appearance share one profile menu.
import assert from 'node:assert/strict';
import {chromium, webkit} from 'playwright';
import AxeBuilder from '@axe-core/playwright';
import {mkdir, writeFile} from 'node:fs/promises';

const base = process.argv[2];
assert.ok(base, 'Pass the combined static preview origin');
const engine = process.env.CONVERGENCE_BROWSER === 'webkit' ? webkit : chromium;
const out = 'test-results/december2-consolidated/' + engine.name();
await mkdir(out, {recursive: true});
const browser = await engine.launch(), results = [];
try {
  for (const mode of ['legacy', 'light', 'dark', 'system']) {
    const context = await browser.newContext({
      viewport: {width: 390, height: 844}, isMobile: true, hasTouch: true,
      timezoneId: 'America/Denver', colorScheme: 'dark', reducedMotion: 'reduce'
    });
    const page = await context.newPage(), errors = [], external = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin === new URL(base).origin || ['data:', 'blob:'].includes(url.protocol)) return route.continue();
      external.push(url.origin);
      return route.abort();
    });
    await page.clock.setFixedTime(new Date('2026-12-02T17:00:00Z'));
    if (mode !== 'legacy') {
      await page.goto(new URL('/foundation2/', base).href);
      await page.locator('#preview-tools>summary').click();
      await page.locator('[name=appearance][value=' + mode + ']').check();
    }
    await page.goto(new URL('/foundation2/?welcome=1', base).href);
    assert.equal(await page.locator('html').getAttribute('data-rally-appearance'), mode === 'legacy' ? null : mode === 'system' ? 'dark' : mode);
    const dialog = page.locator('#foundation-welcome');
    const audit = async stage => {
      await page.evaluate(async () => {
        await document.fonts.ready;
        await Promise.all([...document.images].map(image => image.decode().catch(() => {})));
      });
      assert.ok(await dialog.evaluate(el => !el.open || el.scrollWidth <= el.clientWidth + 1), 'No horizontal modal overflow: ' + stage);
      const axe = await new AxeBuilder({page}).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
      results.push({mode, stage, violations: axe.violations.map(v => ({id: v.id, nodes: v.nodes.map(n => ({target: n.target, summary: n.failureSummary}))}))});
      await page.screenshot({path: out + '/' + mode + '-' + stage + '.png', fullPage: true, animations: 'disabled'});
    };
    await dialog.getByRole('button', {name: 'Create a demo profile', exact: true}).waitFor();
    await audit('welcome');
    await dialog.getByRole('button', {name: 'Create a demo profile', exact: true}).click();
    assert.equal(await dialog.locator('.rp-campus-card img').count(), 4);
    await audit('campus');
    await dialog.getByRole('button', {name: 'North Campus'}).click();
    await dialog.getByRole('button', {name: 'Continue', exact: true}).click();
    await dialog.getByRole('button', {name: /Group or Team Leader/}).click();
    await audit('role');
    await dialog.getByRole('button', {name: 'Continue', exact: true}).click();
    await dialog.getByText('Leadership needs verification', {exact: true}).waitFor();
    await dialog.getByRole('button', {name: /Serving team/}).click();
    await dialog.getByRole('textbox', {name: 'What should we call you?'}).fill('Taylor');
    if (mode === 'system') {
      await page.emulateMedia({colorScheme: 'light'});
      await page.waitForFunction(() => document.documentElement.dataset.rallyAppearance === 'light');
    }
    await audit('involvement');
    await dialog.getByRole('button', {name: 'Open Today', exact: true}).click();
    assert.equal(await dialog.isVisible(), false);
    assert.equal(await page.locator('#scenario').inputValue(), 'connected', 'Requested leader role never grants leadership');
    assert.match(await page.locator('#today h1').innerText(), /Taylor/);
    assert.match(await page.locator('.member-context').innerText(), /North campus/);
    assert.equal(await page.locator('.header-spotify').isVisible(), true);
    await audit('today');
    await page.locator('#preview-tools>summary').click();
    assert.equal(await page.locator('[name=appearance]:checked').count(), mode === 'legacy' ? 0 : 1);
    if (mode !== 'legacy') assert.equal(await page.locator('[name=appearance]:checked').inputValue(), mode);
    await audit('profile');
    await page.getByRole('button', {name: 'Replay opening', exact: true}).click();
    await dialog.getByRole('button', {name: 'Sign in', exact: true}).click();
    assert.equal(await dialog.locator('#foundation-login-title').locator('..').locator('..').locator('input').count(), 0, 'Visible demo sign-in never collects credentials');
    assert.equal(await dialog.locator('input[type=password]').count(), 0);
    await dialog.getByRole('button', {name: 'Continue to demo'}).click();
    await page.reload();
    assert.equal(await dialog.isVisible(), false);
    assert.match(await page.locator('#today h1').innerText(), /Taylor/);
    assert.equal(await page.evaluate(() => localStorage.getItem('rally-one:appearance:v1')), mode === 'legacy' ? null : mode);
    const returning = await context.newPage();
    await returning.goto(new URL('/foundation2/', base).href);
    assert.equal(await returning.locator('#scenario').inputValue(), 'connected');
    assert.match(await returning.locator('#today h1').innerText(), /Taylor/);
    assert.equal(await returning.locator('html').getAttribute('data-rally-appearance'), mode === 'legacy' ? null : mode === 'system' ? 'dark' : mode);
    assert.deepEqual(errors, []);
    assert.deepEqual(external, []);
    await context.close();
  }
} finally {
  await browser.close();
  await writeFile(out + '/results.json', JSON.stringify(results, null, 2));
}
assert.ok(results.every(result => result.violations.length === 0), 'Combined appearance/onboarding findings: see results.json');
console.log('December 2 combined onboarding/appearance passed ' + engine.name() + ': ' + results.length + ' accessibility states');
