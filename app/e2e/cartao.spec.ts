import { expect, test } from '@playwright/test';
import { digitar, preencherDinheiro, primeiroUsoRapido } from './ajuda';

test('compra no crédito: marca depois do registro e soma na fatura', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-07T10:00:00-03:00'));
  await primeiroUsoRapido(page);

  await test.step('parcela do plano (está no cartão)', async () => {
    await page.getByRole('button', { name: 'Plano' }).click();
    await page.getByRole('button', { name: '+ adicionar parcela' }).click();
    await page.getByLabel('Nome da parcela').fill('Notebook');
    await preencherDinheiro(page, 'Valor da parcela', '200');
    await page.getByLabel('Faltam (com esta)').fill('5');
    await page.getByRole('button', { name: 'Adicionar parcela' }).click();
    await page.getByRole('button', { name: 'Início' }).click();
  });

  const podeAntes = await page.getByTestId('pode').innerText();

  await test.step('registra normal e marca crédito na reflexão (1 toque)', async () => {
    await digitar(page, '45');
    await page.getByLabel('Descrição').fill('pizza');
    await page.getByRole('button', { name: /Comer fora/ }).click();
    await expect(page.getByText('Pagou como?')).toBeVisible();
    await page.getByRole('button', { name: '💳 Crédito' }).click();
    await expect(page.getByText(/Diga em Ajustes que dia a fatura fecha/)).toBeVisible();
    await page.keyboard.press('Escape');
    // na semana conta igual débito
    const antes = Number(podeAntes.replace(/\D/g, ''));
    await expect(page.getByTestId('pode')).toHaveText(`R$ ${antes - 45}`);
  });

  await test.step('sem o dia do fechamento, Gastos pede pra informar', async () => {
    await page.getByRole('button', { name: 'Gastos' }).click();
    await page.getByRole('button', { name: /Tem compra no crédito/ }).click();
    const campo = page.locator('#aj-fechamento');
    await campo.fill('29');
    await campo.blur();
    await page.getByRole('button', { name: '‹ Voltar' }).click();
  });

  const cartao = page.getByTestId('cartao');
  await test.step('fatura que fecha 29/12: compra + parcela de janeiro', async () => {
    await expect(cartao).toContainText('fecha 29/12');
    await expect(cartao).toContainText('≈ R$ 245');
    await cartao.getByText(/Ver o que está nela/).click();
    await expect(cartao).toContainText('pizza');
    await expect(cartao).toContainText('Notebook (2/5)');
    await expect(page.locator('.item', { hasText: 'pizza' })).toContainText('💳');
  });

  await test.step('débito não entra; trocar depois pela edição entra', async () => {
    await page.getByRole('button', { name: 'Início' }).click();
    await digitar(page, '30');
    await page.getByLabel('Descrição').fill('uber');
    await page.getByRole('button', { name: /Transporte/ }).click();
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Gastos' }).click();
    await expect(cartao).toContainText('≈ R$ 245');
    await page.locator('.item', { hasText: 'uber' }).click();
    await page.getByRole('button', { name: '💳 Crédito' }).click();
    await page.getByRole('button', { name: 'Salvar' }).click();
    await expect(cartao).toContainText('≈ R$ 275');
  });

  await test.step('extrato: pagamento da fatura não aparece como "faltou registrar"', async () => {
    await page.getByRole('button', { name: /Conferir com o extrato do banco/ }).click();
    const csv = ['Data;Descrição;Valor', '07/12/2026;PAGTO FATURA CARTAO;-520,00', '07/12/2026;Pix enviado - Padaria;-14,00'].join('\n');
    await page.locator('input[type=file]').setInputFiles({ name: 'extrato.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });
    await expect(page.getByText(/Pagamento do cartão: R\$ 520/)).toBeVisible();
    await expect(page.locator('.falta')).toHaveCount(1);
    await expect(page.locator('.falta')).toContainText('Padaria');
  });
});
