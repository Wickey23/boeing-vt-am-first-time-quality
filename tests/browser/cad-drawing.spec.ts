import {test,expect} from "@playwright/test";
import {readFile} from "node:fs/promises";
test("verified Part Studio revision creates exportable preliminary drawing",async({page})=>{
 await page.goto("/cad");
 const create=page.getByRole("button",{name:"Create drawing",exact:true});
 await expect(create).toBeEnabled();await create.click();
 await expect(page).toHaveURL(/\/cad\/drawing$/);
 await expect(page.getByRole("img",{name:"Dimensioned top, front and right engineering drawing views"})).toBeVisible();
 await expect(page.getByRole("region",{name:"Engineering drawing sheet"})).toBeVisible();
 const pending=page.waitForEvent("download");await page.getByRole("button",{name:"Export drawing SVG"}).click();
 const file=await pending;expect(file.suggestedFilename()).toMatch(/rev-1\.svg$/);
 const text=await readFile((await file.path())!,"utf8");expect(text).toContain("NOT FOR MANUFACTURE");expect(text).toContain("TOP (XY)");
});
