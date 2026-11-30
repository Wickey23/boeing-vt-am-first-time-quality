import {test,expect} from "@playwright/test";
test("start offset and draft persist and verified geometry is exposed",async({page})=>{
 await page.goto("/cad/multi");await page.getByRole("button",{name:"New block body"}).click();
 await page.getByLabel("Start offset (mm)",{exact:true}).fill("3");
 await page.getByLabel("Draft angle (deg)",{exact:true}).fill("10");
 await page.getByRole("button",{name:"Regenerate body"}).click();
 await expect(page.getByText("Committed extrusion interval: 3.000 to 11.000 mm along sketch normal.")).toBeVisible();
 await expect(page.getByText("Draft: 10° · STL geometry verified; precision Boolean unavailable.")).toBeVisible();
 await page.getByRole("button",{name:"Save document"}).click();await page.reload();
 await page.getByRole("button",{name:"Body 1 · independent",exact:true}).click();
 await expect(page.getByLabel("Draft angle (deg)",{exact:true})).toHaveValue("10");
 await expect(page.getByLabel("Start offset (mm)",{exact:true})).toHaveValue("3");
 await expect(page.getByRole("button",{name:"Export selected STL"})).toBeEnabled();
});
