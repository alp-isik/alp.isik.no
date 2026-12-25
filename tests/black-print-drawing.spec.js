// Where the open drawing of a project stands on its paper.
import { expect, test } from '@playwright/test';

for (const viewport of [
  { width: 1440, height: 900 },
  { width: 1366, height: 657 },
]) {
  test(`each open stack has the same room left and right at ${viewport.width} x ${viewport.height}`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await page.goto('/');
    for (const id of ['postcard-earth', 'chorelog', 'pull-the-lever']) {
      const drawing = page.locator(`#project-${id} .drawing`);
      await drawing.evaluate((one) => one.scrollIntoView({ block: 'center' }));
      await expect(drawing.getByRole('slider')).toHaveValue('1');
      await expect(drawing).not.toHaveAttribute('data-moving');
      const { left, right } = await drawing.evaluate((one) => {
        const paper = one.querySelector('.lines').getBoundingClientRect();
        const corners = [...one.querySelectorAll('.corner')].map((corner) => corner.getBoundingClientRect().left);
        return { left: Math.min(...corners) - paper.left, right: paper.right - Math.max(...corners) };
      });
      expect(left, id).toBeGreaterThan(0);
      expect(Math.abs(left - right), `${id}: ${left} left, ${right} right`).toBeLessThan(1);
    }
  });
}
