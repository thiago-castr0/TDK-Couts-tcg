import fs from 'node:fs';
import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';

async function loginAs(page: Page, userId: string, password = 'admin123') {
  await page.goto('/');
  await page.getByTestId(`login-user-${userId}`).click();
  await page.getByTestId('login-password-input').fill(password);
  await page.getByTestId('login-submit-btn').click();
  await expect(page.getByTestId('active-user-badge')).toBeVisible();
}

test.describe('TDK & COUTS TCG - Suíte E2E & Harness QA', () => {
  test('0. Tela de Login exige senha admin123 para Thiago, Gabrielle e Andressa', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByTestId('login-user-usr-thiago-admin')).toContainText('Thiago');
    await expect(page.getByTestId('login-user-usr-gabriele-partner')).toContainText('Gabrielle');
    await expect(page.getByTestId('login-user-usr-andressa-treasurer')).toContainText('Andressa');

    await page.getByTestId('login-user-usr-gabriele-partner').click();
    await page.getByTestId('login-password-input').fill('senha-errada');
    await page.getByTestId('login-submit-btn').click();
    await expect(page.getByTestId('login-error')).toContainText('incorretos');

    await page.getByTestId('login-password-input').fill('admin123');
    await page.getByTestId('login-submit-btn').click();
    await expect(page.getByTestId('active-user-badge')).toContainText('Gabrielle');

    await page.reload();
    await expect(page.getByTestId('active-user-badge')).toContainText('Gabrielle');

    await page.getByTestId('logout-button').click();
    await expect(page.getByTestId('login-submit-btn')).toBeVisible();

    await page.getByTestId('login-user-usr-andressa-treasurer').click();
    await page.getByTestId('login-password-input').fill('admin123');
    await page.getByTestId('login-submit-btn').click();
    await expect(page.getByTestId('active-user-badge')).toContainText('Andressa');
  });

  test('1. Estado limpo: Minhas Compras R$ 4.123,76 e demais menus zerados', async ({ page }) => {
    await loginAs(page, 'usr-thiago-admin');
    await expect(page.getByTestId('kpi-total-investido')).toContainText('R$ 4.123,76');
    await expect(page.getByTestId('kpi-total-arrematado')).toContainText('R$ 0,00');
    await expect(page.getByTestId('kpi-lucro-realizado')).toContainText('R$ 0,00');
    await expect(page.getByTestId('kpi-pendentes-pix')).toContainText('R$ 0,00');

    await page.getByTestId('nav-tab-compras').click();
    await expect(page.getByTestId('purchases-grand-total')).toContainText('R$ 4.123,76');
    await expect(page.getByText('Ampharos PT AR NM - 090/086')).toBeVisible();
  });

  test('2. Filtros em Minhas Compras e cadastro manual com PikachuIcon em BRL (30,50)', async ({ page }) => {
    await loginAs(page, 'usr-thiago-admin');
    await page.getByTestId('nav-tab-compras').click();

    await page.getByTestId('search-purchases-input').fill('Pikachu');
    await expect(page.getByTestId('purchases-filtered-total')).not.toContainText('R$ 4.123,76');
    await page.getByTestId('search-purchases-input').fill('');

    await page.getByTestId('filter-vendedor-select').selectOption('Smarthie TCG');
    await expect(page.getByText('Genesect ex (067/086) PT RR NM - 067/086')).toBeVisible();
    await page.getByTestId('filter-vendedor-select').selectOption('ALL');

    await page.getByTestId('open-create-purchase').click();
    await page.getByTestId('input-purchase-vendedor').fill('Loja QA Poké');
    await page.getByTestId('input-purchase-descricao').fill('Pikachu Promo QA (001/030)');
    await page.getByTestId('input-purchase-valor').fill('30,50');
    await page.getByTestId('submit-new-purchase').click();

    await expect(page.getByText('Pikachu Promo QA (001/030)')).toBeVisible();
    await expect(page.getByText('R$ 30,50').first()).toBeVisible();

    await page.locator('[data-testid^="edit-purchase-"]').first().click();
    await page.getByTestId('input-purchase-valor').fill('35,00');
    await page.getByTestId('submit-new-purchase').click();
    await expect(page.getByText('R$ 35,00').first()).toBeVisible();

    await page.locator('[data-testid^="delete-purchase-"]').first().click();
    await page.locator('[data-testid^="confirm-delete-purchase-"]').first().click();
    await expect(page.locator('tbody').getByText('Pikachu Promo QA (001/030)')).not.toBeVisible();
  });

  test('3. Upload resiliente de planilha: linha 3 inválida reportada sem perder linhas válidas', async ({ page }) => {
    const tmpCsv = path.join(process.cwd(), 'data', 'qa-test-upload.csv');
    fs.writeFileSync(
      tmpCsv,
      [
        'Local de Compra,Descrição da Carta,Valor de Compra,Status de Pagamento',
        'Fornecedor Teste,Charizard QA (004/102),"42,50",Pago',
        'Fornecedor Teste,Carta Corrompida QA,"VALOR_INVALIDO",Pago',
        'Fornecedor Teste,Blastoise QA (009/102),"18,00",Pendente',
      ].join('\n'),
      'utf8'
    );

    await loginAs(page, 'usr-thiago-admin');
    await page.getByTestId('nav-tab-compras').click();
    await page.getByTestId('open-upload-purchases').click();

    await page.getByTestId('spreadsheet-file-input').setInputFiles(tmpCsv);
    await expect(page.getByTestId('spreadsheet-error-report')).toContainText('Linha 3');
    await expect(page.getByText('Válidas: 2')).toBeVisible();
    await expect(page.getByText('Com Erro: 1')).toBeVisible();

    await page.getByTestId('confirm-bulk-insert').click();
    await expect(page.getByText('Charizard QA (004/102)')).toBeVisible();
    await expect(page.getByText('Blastoise QA (009/102)')).toBeVisible();

    fs.unlinkSync(tmpCsv);
  });

  test('4. CRUD completo em Arremates, Contabilidade, Clientes e Tesouraria', async ({ page }) => {
    await loginAs(page, 'usr-thiago-admin');
    await page.getByTestId('nav-tab-vendas').click();
    await expect(page.getByText('Nenhum arremate cadastrado ainda')).toBeVisible();

    await page.getByTestId('open-create-sale').click();
    await page.getByTestId('input-sale-comprador').fill('Cliente QA');
    await page.getByTestId('input-sale-telefone').fill('11999990000');
    await page.getByTestId('input-sale-leilao').fill('Leilão #01 QA');
    await page.getByTestId('input-sale-descricao').fill('Ampharos PT AR NM - 090/086');
    await page.getByTestId('input-sale-valor').fill('40,00');
    await page.getByTestId('submit-new-sale').click();
    await expect(page.getByText('R$ 40,00').first()).toBeVisible();

    await page.locator('[data-testid^="edit-sale-"]').first().click();
    await page.getByTestId('input-sale-valor').fill('45,00');
    await page.getByTestId('submit-new-sale').click();
    await expect(page.getByText('R$ 45,00').first()).toBeVisible();

    await page.getByTestId('nav-tab-contabilidade').click();
    await page.getByTestId('capture-match-0').click();
    await expect(page.getByTestId('accounting-total-profit')).toContainText('R$ 23,00');

    await page.locator('[data-testid^="edit-reconciliation-"]').first().click();
    await page.getByTestId('input-edit-reconciliation-cost').fill('20,00');
    await page.getByTestId('submit-edit-reconciliation').click();
    await expect(page.getByTestId('accounting-total-profit')).toContainText('R$ 25,00');

    await page.locator('[data-testid^="delete-reconciliation-"]').first().click();
    await page.locator('[data-testid^="confirm-delete-reconciliation-"]').first().click();
    await expect(page.getByTestId('accounting-total-profit')).toContainText('R$ 0,00');

    await page.getByTestId('nav-tab-clientes').click();
    await page.locator('[data-testid^="whatsapp-summary-"]').first().click();
    await expect(page.getByTestId('whatsapp-summary-text')).toContainText('Total do pedido:');
    await expect(page.getByTestId('whatsapp-summary-text')).toContainText('Chave PIX:');
    await page.getByRole('button', { name: 'Fechar' }).click();

    await page.locator('[data-testid^="edit-customer-"]').first().click();
    await page.getByTestId('input-customer-nome').fill('Cliente QA Editado');
    await page.getByTestId('submit-customer-form').click();
    await expect(page.getByText('Cliente QA Editado')).toBeVisible();

    await page.getByTestId('toggle-labels-sheet').click();
    await expect(page.getByTestId('labels-a4-sheet')).toBeVisible();
    await expect(page.getByTestId('label-slot-0')).toContainText('TDK & COUTS TCG');
    await expect(page.getByTestId('label-slot-9')).toBeVisible();

    await page.locator('[data-testid^="delete-customer-"]').first().click();
    await page.locator('[data-testid^="confirm-delete-customer-"]').first().click();
    await expect(page.getByText('Nenhum cliente cadastrado ainda')).toBeVisible();

    await page.getByTestId('nav-tab-vendas').click();
    await page.locator('[data-testid^="delete-sale-"]').first().click();
    await page.locator('[data-testid^="confirm-delete-sale-"]').first().click();
    await expect(page.getByText('Nenhum arremate cadastrado ainda')).toBeVisible();

    await page.getByTestId('nav-tab-tesouraria').click();
    await page.getByTestId('open-create-auction').click();
    await page.getByTestId('input-auction-nome').fill('Leilão Tesouraria QA');
    await page.getByTestId('input-auction-esperado').fill('300,00');
    await page.getByTestId('submit-auction-form').click();
    await expect(page.getByText('Leilão Tesouraria QA')).toBeVisible();

    await page.locator('[data-testid^="edit-auction-"]').first().click();
    await page.getByTestId('input-auction-nome').fill('Leilão Tesouraria Editado');
    await page.getByTestId('submit-auction-form').click();
    await expect(page.getByText('Leilão Tesouraria Editado')).toBeVisible();

    await page.locator('[data-testid^="delete-auction-"]').first().click();
    await page.locator('[data-testid^="confirm-delete-auction-"]').first().click();
    await expect(page.getByText('Nenhum leilão cadastrado ainda')).toBeVisible();
  });

  test('5. Segurança RBAC: 401 sem autenticação e 403 para Andressa (Tesouraria) alterando ou excluindo', async ({ request }) => {
    const unauthRes = await request.get('/api/purchases');
    expect(unauthRes.status()).toBe(401);

    const treasurerPatch = await request.patch('/api/purchases', {
      headers: {
        'x-tcg-user-id': 'usr-andressa-treasurer',
        'x-tcg-role': 'TREASURER',
      },
      data: {
        id: 'pur-0001',
        descricao: 'Tentativa Invasiva de Alteração',
      },
    });
    expect(treasurerPatch.status()).toBe(403);

    const treasurerDeleteSale = await request.delete('/api/sales?id=sal-inexistente', {
      headers: {
        'x-tcg-user-id': 'usr-andressa-treasurer',
        'x-tcg-role': 'TREASURER',
      },
    });
    expect(treasurerDeleteSale.status()).toBe(403);
  });
});
