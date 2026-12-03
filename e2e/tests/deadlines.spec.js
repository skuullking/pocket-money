import { API_URL } from '../support/env.js';
import { apiPost, expect, loginAsChild, loginAsParent, test, toast, visibleButton } from '../support/fixtures.js';

const ALICE = 'user-alice';

// Le jour local du navigateur, décalé, au format attendu par l'API.
const dayFromToday = days => {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
};

const choreLink = (page, title) => page.getByRole('link').filter({ hasText: title }).locator('visible=true');

test.describe('échéances des corvées', () => {
  test('un parent choisit un jour précis, enregistré comme une vraie date', async ({ page }) => {
    await loginAsParent(page);
    await page.goto('/parent/chores/new');
    await page.getByLabel('Quoi faire ?').fill('Ranger le garage');
    await page.getByLabel('Autre montant en euros').fill('4');
    await page.getByLabel('Ou choisir un jour').fill('2030-06-15');
    await expect(page.getByText('15 juin 2030')).toBeVisible();
    await visibleButton(page, 'Envoyer à').click();
    await expect(page).toHaveURL(/\/parent\/chores$/);

    const row = choreLink(page, 'Ranger le garage');
    await expect(row).toContainText('15 juin 2030');
    await expect(row).not.toContainText('En retard');

    const response = await page.request.get(`${API_URL}/chores`);
    const { chores } = await response.json();
    expect(chores.find(c => c.title === 'Ranger le garage').deadline).toBe('2030-06-15T00:00:00.000Z');
  });

  test("aujourd'hui par défaut, et le raccourci « Demain » change le jour", async ({ page }) => {
    await loginAsParent(page);
    await page.goto('/parent/chores/new');
    const day = page.getByLabel('Ou choisir un jour');
    await expect(day).toHaveValue(dayFromToday(0));
    await page.getByRole('button', { name: 'Demain', exact: true }).click();
    await expect(day).toHaveValue(dayFromToday(1));
  });

  test("une corvée dépassée s'affiche en retard chez le parent et chez l'enfant", async ({ page }) => {
    await loginAsParent(page);
    const { chore } = await apiPost(page, '/chores', {
      title: 'Ranger la chambre',
      reward: 2,
      assigneeId: ALICE,
      deadline: dayFromToday(-2),
    });

    // Parent : la liste « En cours », la plus en retard en tête, puis le détail.
    await page.goto('/parent/chores');
    await expect(choreLink(page, 'Ranger la chambre')).toContainText('En retard');
    await expect(choreLink(page, 'Faire la vaisselle')).not.toContainText('En retard');
    await page.goto(`/parent/chores/${chore.id}`);
    await expect(page.getByText('En retard')).toBeVisible();

    // Enfant : la quête en retard passe en premier sur l'accueil, et est marquée dans la liste.
    await page.context().clearCookies();
    await loginAsChild(page, 'Alice');
    await expect(page.getByRole('heading', { name: 'Ranger la chambre' })).toBeVisible();
    await expect(page.getByText('En retard')).toBeVisible();
    await page.goto('/child/available-chores');
    await expect(choreLink(page, 'Ranger la chambre')).toContainText('En retard');
    await expect(choreLink(page, 'Faire la vaisselle')).not.toContainText('En retard');
  });

  test("repousser l'échéance retire le retard", async ({ page }) => {
    await loginAsParent(page);
    const { chore } = await apiPost(page, '/chores', {
      title: 'Laver le vélo',
      reward: 3,
      assigneeId: ALICE,
      deadline: dayFromToday(-1),
    });
    await page.goto(`/parent/chores/${chore.id}`);
    await expect(page.getByText('En retard')).toBeVisible();
    await expect(page.getByText('Hier')).toBeVisible();

    await visibleButton(page, 'Modifier la tâche').click();
    await expect(page.getByLabel('Ou choisir un jour')).toHaveValue(dayFromToday(-1));
    await page.getByRole('button', { name: 'Demain', exact: true }).click();
    await visibleButton(page, 'Enregistrer').click();
    await expect(toast(page, 'Corvée mise à jour')).toBeVisible();

    await page.goto(`/parent/chores/${chore.id}`);
    await expect(page.getByText('Demain')).toBeVisible();
    await expect(page.getByText('En retard')).toHaveCount(0);
  });
});
