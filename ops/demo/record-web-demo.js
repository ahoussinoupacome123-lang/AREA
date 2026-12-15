// Drives the REAL web client and records it. Every screen is the app the web
// container serves, talking to the server on 8080. Signed in as a neutral
// demo account so no personal address appears in a committed video.
const { chromium } = require('playwright');
const path = require('node:path');

const WEB = process.env.WEB_URL || 'http://localhost:8081';
const OUT = path.join(__dirname, process.env.TAKE || 'video');
const beat = (p, ms = 1400) => p.waitForTimeout(ms);
const done = [];

async function step(page, name, fn) {
  try { await fn(); done.push(`ok   ${name}`); }
  catch (e) { done.push(`SKIP ${name} - ${e.message.split('\n')[0].slice(0, 100)}`); }
}

/** Fills every empty text box in the inspector, so params are not left blank. */
async function fillInspector(page, values) {
  const boxes = page.locator('.inspector-body input[type=text], .inspector-body input:not([type])');
  const n = await boxes.count();
  for (let i = 0; i < n && i < values.length; i++) {
    await boxes.nth(i).fill(values[i]);
    await beat(page, 650);
  }
}

(async () => {
  const browser = await chromium.launch();
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    recordVideo: { dir: OUT, size: { width: 1280, height: 800 } },
  });
  const page = await context.newPage();

  await step(page, 'the public page', async () => {
    await page.goto(`${WEB}/`, { waitUntil: 'networkidle' });
    await beat(page, 2200);
    for (const y of [700, 1500, 2300, 3100]) {
      await page.evaluate((to) => window.scrollTo({ top: to, behavior: 'smooth' }), y);
      await beat(page, 1200);
    }
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'smooth' }));
    await beat(page, 1000);
  });

  await step(page, 'sign in', async () => {
    await page.goto(`${WEB}/login`, { waitUntil: 'networkidle' });
    await beat(page, 1400);
    await page.fill('#email', 'demo@area.local');
    await beat(page, 600);
    await page.fill('#password', 'demo password 12345');
    await beat(page, 800);
    await page.click('button[type=submit]');
    await page.waitForURL(/\/app/, { timeout: 15000 });
    await beat(page, 2000);
  });

  await step(page, 'build a workflow', async () => {
    await page.goto(`${WEB}/app/workflows/new`, { waitUntil: 'networkidle' });
    await beat(page, 1600);
    await page.fill('#wf-name', 'Urgent mail triage');
    await beat(page, 1200);

    // The trigger comes from the catalogue the SERVER published.
    await page.locator('select#trigger-component').selectOption('gmail.new_mail');
    await beat(page, 1800);
    await fillInspector(page, ['', 'invoice']);

    await page.getByRole('button', { name: /add a condition/i }).first().click();
    await beat(page, 1200);
    // Adding a step does not select it: the person clicks the card, so does this.
    await page.locator('.step[data-kind="condition"] .step-card').first().click();
    await beat(page, 1200);
    await page.locator('.inspector-body select').first().selectOption('text.contains');
    await beat(page, 1800);
    await fillInspector(page, ['{{ trigger.subject }}', 'urgent']);

    await page.getByRole('button', { name: /add an action/i }).first().click();
    await beat(page, 1200);
    await page.locator('.step[data-kind="action"] .step-card').last().click();
    await beat(page, 1200);
    await page.locator('.inspector-body select').first().selectOption('gmail.send_mail');
    await beat(page, 1800);
    await fillInspector(page, ['team@example.com', 'Urgent: {{ trigger.subject }}', 'From {{ trigger.from }}']);
    await beat(page, 1400);
  });

  await step(page, 'the server checks the shape', async () => {
    await page.getByRole('button', { name: /check the workflow/i }).click();
    await beat(page, 2600);
  });

  await step(page, 'save it', async () => {
    await page.getByRole('button', { name: /save the workflow/i }).click();
    await beat(page, 2600);
    await page.goto(`${WEB}/app/workflows`, { waitUntil: 'networkidle' });
    await beat(page, 2400);
  });

  await step(page, 'the services, built from about.json', async () => {
    await page.goto(`${WEB}/app/services`, { waitUntil: 'networkidle' });
    await beat(page, 1500);
    await page.evaluate(() => window.scrollTo({ top: 500, behavior: 'smooth' }));
    await beat(page, 1800);
  });

  await step(page, 'the same application in French', async () => {
    await page.goto(`${WEB}/app/settings`, { waitUntil: 'networkidle' });
    await beat(page, 1300);
    await page.locator('select').first().selectOption('fr');
    await beat(page, 1700);
    await page.goto(`${WEB}/app/workflows`, { waitUntil: 'networkidle' });
    await beat(page, 2600);
  });

  await context.close();
  await browser.close();
  console.log(done.join('\n'));
})().catch((e) => { console.error('FAILED:', e.message); process.exit(1); });
