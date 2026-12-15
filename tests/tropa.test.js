import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { after, before, test } from 'node:test';
import { chromium } from 'playwright-core';

const publicUrl = process.env.SMOKE_URL;
const expectedRelease = process.env.EXPECTED_RELEASE;
const localUrl = 'http://127.0.0.1:4173/';
let browser;
let server;
let url = publicUrl;

before(async () => {
  if (!publicUrl) {
    const { preview } = await import('vite');
    server = await preview({
      preview: { host: '127.0.0.1', port: 4173, strictPort: true },
    });
    url = localUrl;
  } else {
    assert.equal(new URL(publicUrl).protocol, 'https:');
  }

  if (expectedRelease) {
    const deadline = Date.now() + 120_000;
    for (;;) {
      const response = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(10_000) })
        .catch(() => null);
      if (response?.ok && (await response.text()).includes(`name="tropa-release" content="${expectedRelease}"`)) break;
      assert.ok(Date.now() < deadline, `GitHub Pages не отдал сборку ${expectedRelease}`);
      await delay(5000);
    }
  }

  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH,
  });
});

after(async () => {
  await browser?.close();
  await server?.close();
});

async function openPage(t, options) {
  const context = await browser.newContext(options);
  t.after(() => context.close());
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('requestfailed', (request) => errors.push(`${request.url()} ${request.failure().errorText}`));
  t.after(() => {
    if (errors.length) t.diagnostic(errors.join('\n'));
    assert.deepEqual(errors, [], 'Ошибки загрузки и выполнения приложения');
  });
  return page;
}

async function selectProfile(page, name, createTrip = false) {
  const button = createTrip
    ? page.getByRole('button', { name: 'Собрать первый поход' })
    : page.getByRole('banner').getByRole('button', { name: 'Войти', exact: true });
  await button.click();
  await page.getByRole('textbox', { name: 'Имя профиля' }).fill(name);
  await page.getByRole('button', { name: 'Открыть профиль' }).click();
}

test('smoke: сборка открывается, поход сохраняется, второй профиль видит свои данные', async (t) => {
  const page = await openPage(t);
  const response = await page.goto(url);
  assert.ok(response?.ok(), `HTTP ${response?.status()}`);
  assert.equal(await page.title(), 'Тропа — собери вещи в поход');
  await selectProfile(page, 'Демо А', true);
  const tripForm = page.getByRole('dialog');
  await tripForm.getByRole('textbox', { name: 'Название похода' }).fill('Озёрная тропа');
  await tripForm.getByRole('button', { name: 'Создать поход' }).click();

  const heading = page.getByRole('heading', { name: 'Озёрная тропа' });
  await heading.waitFor();
  assert.equal(await page.getByRole('checkbox').count(), 10);
  await page.getByRole('checkbox', { name: 'Аптечка' }).check();
  await page.getByText('1 из 10', { exact: true }).waitFor();

  const customItem = '<b>Термос</b>';
  await page.getByRole('textbox', { name: 'Название своей вещи' }).fill(customItem);
  await page.getByRole('button', { name: 'Добавить', exact: true }).click();
  await page.getByText(customItem, { exact: true }).waitFor();
  assert.equal(await page.locator('.item-row b').count(), 0, 'Разметка в названии должна отображаться текстом');
  await page.getByRole('button', { name: 'Отметить всё' }).click();
  const done = page.getByRole('alert').filter({ hasText: 'Всё собрано!' });
  await done.waitFor();
  assert.equal(await page.getByRole('progressbar').getAttribute('aria-valuenow'), '100');

  await page.reload();
  await done.waitFor();
  assert.ok(await page.getByRole('checkbox', { name: customItem }).isChecked());
  await page.getByRole('button', { name: 'Выйти' }).click();
  await selectProfile(page, 'Демо Б');
  await page.getByRole('heading', { name: 'Первый маршрут начинается с рюкзака' }).waitFor();
  assert.equal(await heading.count(), 0);

  await page.getByRole('button', { name: 'Выйти' }).click();
  await selectProfile(page, '  демо а  ');
  await heading.waitFor();
  await done.waitFor();
});

test('многодневный поход: пустое имя, границы длительности и шаблон', { skip: !!publicUrl }, async (t) => {
  const page = await openPage(t, { viewport: { width: 390, height: 844 } });
  await page.goto(url);
  await selectProfile(page, 'Демо В', true);

  const dialog = page.getByRole('dialog');
  const submit = dialog.getByRole('button', { name: 'Создать поход' });
  await dialog.getByRole('textbox', { name: 'Название похода' }).fill('   ');
  assert.equal(await submit.isEnabled(), false);
  await dialog.getByRole('textbox', { name: 'Название похода' }).fill('Лесной маршрут');
  await dialog.getByRole('combobox', { name: 'Тип похода' }).click();
  await page.getByRole('option', { name: 'Многодневный' }).click();

  const days = dialog.getByRole('spinbutton', { name: 'Количество дней' });
  for (const invalid of ['1', '31', '2.5', '']) {
    await days.fill(invalid);
    assert.equal(await submit.isEnabled(), false, `Недопустимая длительность: "${invalid}"`);
  }
  await days.fill('2');
  assert.ok(await submit.isEnabled());
  await days.fill('30');
  await submit.click();

  await page.getByRole('heading', { name: 'Лесной маршрут' }).waitFor();
  await page.getByRole('checkbox', { name: 'Еда на 30 дней' }).waitFor();
  assert.equal(await page.getByRole('checkbox').count(), 16);
  const itemName = page.getByRole('textbox', { name: 'Название своей вещи' });
  await itemName.fill('   ');
  assert.equal(await page.getByRole('button', { name: 'Добавить', exact: true }).isEnabled(), false);
  await page.getByRole('button', { name: 'Отметить всё' }).click();
  await page.getByRole('button', { name: 'Сбросить отметки' }).click();
  await page.getByText('0 из 16', { exact: true }).waitFor();
});

test('список ИДЗ1 переносится один раз и сохраняет отметки', { skip: !!publicUrl }, async (t) => {
  const page = await openPage(t);
  await page.addInitScript(() => {
    if (localStorage.getItem('tropa-trips-v1') !== null) return;
    const trip = {
      id: 'legacy', name: 'Старый маршрут', kind: 'overnight',
      items: [{ id: 'first-aid', label: 'Аптечка', category: 'Безопасность', packed: true }],
    };
    localStorage.setItem('tropa-trips-v1', JSON.stringify([trip]));
    localStorage.setItem('tropa-active-trip-v1', trip.id);
  });
  await page.goto(url);
  await selectProfile(page, 'Демо А');
  await page.getByText('На 2 дня', { exact: true }).waitFor();
  assert.ok(await page.getByRole('checkbox', { name: 'Аптечка' }).isChecked());

  await page.getByRole('button', { name: 'Выйти' }).click();
  await selectProfile(page, 'Демо Б');
  await page.getByRole('heading', { name: 'Первый маршрут начинается с рюкзака' }).waitFor();
  assert.equal(await page.getByText('Старый маршрут', { exact: true }).count(), 0);
  assert.equal(await page.getByRole('button', { name: 'Импортировать прежние походы' }).count(), 0);
});
