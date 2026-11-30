import {test,expect} from "@playwright/test";
test("rollback inspection and persistent suppression are separate controls",async({page})=>{
 await page.goto("/cad/multi");await page.getByRole("button",{name:"New block body"}).click();await page.getByRole("button",{name:"New block body"}).click();
 const visible=page.getByRole("status",{name:"Visible body count"});
 await expect(visible).toContainText("2 of 2 bodies visible");
 await page.getByRole("button",{name:"Roll to Body 1",exact:true}).click();await expect(visible).toContainText("1 of 2 bodies visible");
 await expect(page.getByRole("button",{name:"New block body"})).toBeDisabled();
 await page.getByRole("button",{name:"Roll to end",exact:true}).click();await expect(visible).toContainText("2 of 2 bodies visible");
 await page.getByRole("button",{name:"Suppress Body 1",exact:true}).click();await expect(visible).toContainText("1 of 2 bodies visible");
 await page.getByRole("button",{name:"Save document"}).click();await page.reload();
 await expect(visible).toContainText("1 of 2 bodies visible");
 await page.getByRole("button",{name:"Unsuppress Body 1",exact:true}).click();await expect(visible).toContainText("2 of 2 bodies visible");
});
