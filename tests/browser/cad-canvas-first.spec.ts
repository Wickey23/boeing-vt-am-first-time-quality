import {test,expect} from "@playwright/test";
test("Part Studio uses the main canvas for drawing and exposes contextual feature commands",async({page})=>{
 await page.goto("/cad/multi");await page.getByRole("button",{name:"New sketch",exact:true}).click();
 const canvas=page.getByRole("region",{name:"Shared body viewport"});
 await expect(canvas.locator('svg[aria-label="Entity drawing plane"]')).toBeVisible();
 await expect(page.locator('[aria-label="Sketch drawing commands"]').getByRole("button",{name:"Circle",exact:true})).toBeVisible();
 await page.getByRole("button",{name:"3D model",exact:true}).click();
 await expect(canvas.locator('svg[aria-label="Entity drawing plane"]')).toHaveCount(0);
 await page.getByRole("button",{name:"Sketch plane",exact:true}).click();
 await expect(canvas.locator('svg[aria-label="Entity drawing plane"]')).toBeVisible();
 await page.getByRole("button",{name:"Feature actions: Sketch 1",exact:true}).click();
 await expect(page.getByRole("menu",{name:"Sketch 1"})).toBeVisible();
 await expect(page.getByRole("menuitem",{name:"Suppress",exact:true})).toBeEnabled();
 await page.keyboard.press("Escape");
 await expect(page.getByRole("menu",{name:"Sketch 1"})).toHaveCount(0);
});
