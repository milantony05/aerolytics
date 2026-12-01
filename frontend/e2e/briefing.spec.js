import { test,expect } from '@playwright/test';
for(const viewport of [{width:1440,height:1080},{width:390,height:844}]) {
 test(`demo evidence and responsive layout ${viewport.width}`,async({page})=>{
  await page.setViewportSize(viewport);
  const errors=[];page.on('pageerror',error=>errors.push(error.message));
  await page.goto('/');await page.getByRole('button',{name:'Load demo'}).click();
  await expect(page.getByText('DEMO DATA')).toBeVisible();
  await page.getByRole('button',{name:'METAR KLAX Severe'}).click();
  await expect(page.getByText(/KLAX 301153Z/)).toBeVisible();
  await expect(page.getByRole('button',{name:'Explain this briefing'})).toBeDisabled();
  await page.getByLabel('Paste NOTAM text').fill('RUNWAY 09 CLOSED');
  await page.getByLabel('Search NOTAMs').fill('CLOSED');
  await expect(page.locator('mark')).toHaveText('CLOSED');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
  expect(errors).toEqual([]);
  await page.getByLabel('Search NOTAMs').blur();
  await page.evaluate(()=>window.scrollTo(0,0));
  await page.screenshot({path:`../docs/screenshots/console-${viewport.width}.png`,fullPage:true});
 });
}
test('failed live request displays an error without an old briefing',async({page})=>{
 await page.route('**/api/briefings',route=>route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({detail:'Weather provider unavailable'})}));
 await page.goto('/');await page.getByRole('button',{name:'Load demo'}).click();
 await expect(page.getByText('DEMO DATA')).toBeVisible();
 await page.getByRole('button',{name:'Build briefing'}).click();
 await expect(page.getByRole('alert')).toContainText('Weather provider unavailable');
 await expect(page.getByText('DEMO DATA')).toHaveCount(0);
});
