import { test, expect } from '@playwright/test';

test('crea un personaje, conserva sus cambios al recargar y descarta un borrador', async ({ page }) => {
  await page.goto('/?renderer=webgl2&map=corporate-floor-practice');
  const open = page.getByRole('button', { name: /Crea tu personaje|Editar mi personaje/ });
  const editor = page.getByRole('dialog', { name: 'Crear personaje' });
  await open.click();
  await expect(editor.getByRole('button', { name: 'Acercar' })).toBeEnabled();
  const thumbnails = editor.locator('.character-pieces img');
  await expect(thumbnails).toHaveCount(19);
  await expect.poll(() => thumbnails.evaluateAll((images) =>
    new Set(images.map((image) => (image as HTMLImageElement).src)).size)).toBe(19);
  const clown = editor.getByRole('button', { name: 'El Payaso', exact: true });
  await clown.click();
  await expect(clown).toHaveAttribute('aria-pressed', 'true');
  await editor.getByRole('button', { name: 'Girar a la derecha' }).click();
  await editor.getByRole('button', { name: 'Torso', exact: true }).click();
  const red = editor.getByRole('button', { name: 'Color #c62828', exact: true });
  await red.click();
  await expect(red).toHaveAttribute('aria-pressed', 'true');
  await editor.getByRole('button', { name: 'Guardar personaje' }).click();
  await expect(editor).toBeHidden();

  await page.reload();
  await open.click();
  await expect(clown).toHaveAttribute('aria-pressed', 'true');
  await editor.getByRole('button', { name: 'Torso', exact: true }).click();
  await expect(red).toHaveAttribute('aria-pressed', 'true');
  await editor.getByRole('button', { name: 'Color #1b7fd1', exact: true }).click();
  await page.keyboard.press('Escape');
  await expect(editor).toBeHidden();
  await open.click();
  await editor.getByRole('button', { name: 'Torso', exact: true }).click();
  await expect(red).toHaveAttribute('aria-pressed', 'true');
});

test('carga el aspecto copiado de la demo y rechaza piezas desconocidas', async ({ page }) => {
  await page.goto('/?renderer=webgl2&map=corporate-floor-practice');
  await page.getByRole('button', { name: /Crea tu personaje|Editar mi personaje/ }).click();
  const editor = page.getByRole('dialog', { name: 'Crear personaje' });
  await editor.getByText('Importar desde la demo', { exact: true }).click();
  const recipe = editor.getByRole('textbox', { name: 'Receta copiada' });
  const load = editor.getByRole('button', { name: 'Cargar receta' });
  const look = { nombre: 'Demo', cabeza: 'queso', torso: 'polo', piernas: 'mezclilla', zapatos: 'tenis',
    accesorio: 'mochila', colores: { piel: '#d99f7c', torso: '#c62828' } };
  await recipe.fill(JSON.stringify({ ...look, cabeza: 'desconocida' }));
  await load.click();
  await expect(editor.getByText('La receta tiene piezas o colores que el juego no reconoce.')).toBeVisible();
  await recipe.fill(JSON.stringify(look));
  await load.click();
  await expect(editor.getByText('Aspecto cargado. Pulsa Guardar personaje para conservarlo.')).toBeVisible();
  await editor.getByRole('button', { name: 'Accesorios', exact: true }).click();
  await expect(editor.getByRole('button', { name: 'Mochila', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await editor.getByRole('button', { name: 'Guardar personaje' }).click();
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('ow.character-look.v1') ?? 'null'));
  const { nombre: _name, ...appearance } = look;
  expect(stored).toEqual(appearance);
});

test.describe('sin personaje guardado', () => {
  test.use({ storageState: { cookies: [], origins: [] } });
  test('no deja entrar ni guardar sin nombre', async ({ page }) => {
    await page.goto('/?renderer=webgl2&map=corporate-floor-practice');
    await expect(page.getByRole('button', { name: 'Entrar a la oficina' })).toHaveCount(0);
    await page.getByRole('button', { name: /Crea tu personaje para entrar/ }).click();
    const editor = page.getByRole('dialog', { name: 'Crear personaje' });
    const save = editor.getByRole('button', { name: 'Guardar personaje' });
    await expect(save).toBeDisabled();
    await editor.getByLabel('Tu nombre').fill('Ana');
    await expect(save).toBeEnabled();
    await save.click();
    await expect(page.getByRole('button', { name: 'Entrar a la oficina' })).toBeVisible();
  });
});

