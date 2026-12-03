import { BOB_START, expect, loginAsChild, myBalance, test, toast } from '../support/fixtures.js';

const dreamCard = (page, title) => page.locator('article').filter({ has: page.getByRole('heading', { name: title }) });

const createDream = async (page, { title, target, icon, shared = false }) => {
  await page.getByRole('button', { name: 'Nouveau rêve' }).click();
  const sheet = page.getByRole('dialog', { name: 'Quel est ton rêve ?' });
  await sheet.getByLabel('Mon rêve').fill(title);
  await sheet.getByLabel('Il coûte (€)').fill(target);
  if (icon) await sheet.getByRole('button', { name: `Icône ${icon}` }).click();
  if (shared) await sheet.getByRole('switch', { name: 'Rêve partagé' }).click();
  await sheet.getByRole('button', { name: 'Créer mon rêve' }).click();
  await expect(toast(page, 'Nouveau rêve ajouté')).toBeVisible();
};

test.describe('rêves : créer puis acheter', () => {
  test('parcours complet : créer, remplir, puis marquer comme acheté', async ({ page }) => {
    await loginAsChild(page, 'Bob');
    await page.goto('/child/goals');

    await createDream(page, { title: 'Skateboard', target: '5', icon: '🎁' });
    const card = dreamCard(page, 'Skateboard');
    await expect(card).toBeVisible();
    await expect(card.getByText('Rêve perso')).toBeVisible();
    await expect(card.getByText('Encore 5,00')).toBeVisible();
    await expect(card.getByRole('button', { name: "Je l'ai acheté !" })).toHaveCount(0);

    await card.getByRole('button', { name: 'Ajouter des pièces' }).click();
    await page.getByLabel('Autre montant (€)').fill('5');
    await page.getByRole('button', { name: /^Mettre de côté/ }).click();
    await expect(toast(page, 'Argent ajouté')).toBeVisible();
    await expect(card.getByText('Rêve atteint, bravo !')).toBeVisible();

    await card.getByRole('button', { name: "Je l'ai acheté !" }).click();
    await page
      .getByRole('dialog', { name: "Tu l'as acheté ?" })
      .getByRole('button', { name: "Oui, je l'ai !" })
      .click();
    await expect(toast(page, 'Rêve acheté')).toBeVisible();

    await expect(card.getByText('Rêve acheté !')).toBeVisible();
    await expect(card.getByRole('button', { name: 'Ajouter des pièces' })).toBeDisabled();
    await expect(card.getByRole('button', { name: 'Retirer' })).toBeDisabled();
    // Les pièces restent dans le rêve : le solde ne bouge pas à l'achat.
    expect(await myBalance(page)).toBe(BOB_START - 5);
  });

  test('un rêve créé reste après rechargement, avec son icône', async ({ page }) => {
    await loginAsChild(page, 'Bob');
    await page.goto('/child/goals');
    await createDream(page, { title: 'Casque audio', target: '40', icon: '🎧', shared: true });

    await page.reload();
    const card = dreamCard(page, 'Casque audio');
    await expect(card.getByText('🎧')).toBeVisible();
    await expect(card.getByText('Rêve partagé')).toBeVisible();
  });

  test("annuler la confirmation n'achète pas le rêve", async ({ page }) => {
    await loginAsChild(page, 'Bob');
    await page.goto('/child/goals');
    await createDream(page, { title: 'Ballon', target: '2' });
    const card = dreamCard(page, 'Ballon');
    await card.getByRole('button', { name: 'Ajouter des pièces' }).click();
    await page.getByLabel('Autre montant (€)').fill('2');
    await page.getByRole('button', { name: /^Mettre de côté/ }).click();
    await expect(toast(page, 'Argent ajouté')).toBeVisible();

    await card.getByRole('button', { name: "Je l'ai acheté !" }).click();
    await page.getByRole('button', { name: 'Pas encore' }).click();
    await expect(card.getByRole('button', { name: "Je l'ai acheté !" })).toBeVisible();
    await expect(card.getByRole('button', { name: 'Retirer' })).toBeEnabled();
  });

  test("le bouton de création reste inactif tant qu'il manque le titre ou le prix", async ({ page }) => {
    await loginAsChild(page, 'Bob');
    await page.goto('/child/goals');
    await page.getByRole('button', { name: 'Nouveau rêve' }).click();
    const sheet = page.getByRole('dialog', { name: 'Quel est ton rêve ?' });
    const submit = sheet.getByRole('button', { name: 'Créer mon rêve' });
    await expect(submit).toBeDisabled();
    await sheet.getByLabel('Mon rêve').fill('Trottinette');
    await expect(submit).toBeDisabled();
    await sheet.getByLabel('Il coûte (€)').fill('0');
    await expect(submit).toBeDisabled();
    await sheet.getByLabel('Il coûte (€)').fill('60');
    await expect(submit).toBeEnabled();
  });
});
