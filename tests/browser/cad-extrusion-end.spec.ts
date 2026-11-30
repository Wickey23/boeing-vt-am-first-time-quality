import {test,expect} from "@playwright/test";
test("symmetric and two-sided extrusion end conditions persist in the multi-body editor",async({page})=>{
 await page.goto("/cad/multi");await page.getByRole("button",{name:"New block body"}).click();
 await page.getByLabel("Extrusion end condition",{exact:true}).selectOption("symmetric");
 await page.getByRole("button",{name:"Regenerate body"}).click();
 await expect(page.getByText("Committed extrusion interval: -4.000 to 4.000 mm along sketch normal.")).toBeVisible();
 await page.getByLabel("Extrusion end condition",{exact:true}).selectOption("two-sided");await page.getByLabel("Negative side depth (mm)",{exact:true}).fill("2");await page.getByRole("button",{name:"Regenerate body"}).click();
 await expect(page.getByText("Committed extrusion interval: -2.000 to 6.000 mm along sketch normal.")).toBeVisible();
 await page.getByRole("button",{name:"Save document"}).click();await page.reload();
 await page.getByRole("button",{name:"Body 1 · independent",exact:true}).click();
 await expect(page.getByLabel("Extrusion end condition",{exact:true})).toHaveValue("two-sided");await expect(page.getByLabel("Negative side depth (mm)",{exact:true})).toHaveValue("2");
});
