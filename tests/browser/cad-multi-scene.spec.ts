import {test,expect} from "@playwright/test";
test("multi-body scene selection and visibility controls preserve both solids",async({page})=>{
 await page.goto("/cad/multi");
 await page.getByRole("button",{name:"New block body"}).click();
 await page.getByRole("button",{name:"New block body"}).click();
 const count=page.getByRole("status",{name:"Visible body count"});
 await expect(count).toContainText("2 of 2 bodies visible");
 await page.getByRole("button",{name:"Hide Body 1",exact:true}).click();await expect(count).toContainText("1 of 2 bodies visible");
 await page.getByRole("button",{name:"Show all bodies"}).click();await expect(count).toContainText("2 of 2 bodies visible");
 await page.getByRole("button",{name:"Body 1 · independent",exact:true}).click();
 await page.getByRole("button",{name:"Isolate selected body"}).click();await expect(count).toContainText("1 of 2 bodies visible");
 await page.getByRole("button",{name:"Show all bodies"}).click();await expect(count).toContainText("2 of 2 bodies visible");
 await expect(page.getByRole("list",{name:"Ordered feature history"}).locator('[data-feature-kind="extrusion"]')).toHaveCount(2);
});
