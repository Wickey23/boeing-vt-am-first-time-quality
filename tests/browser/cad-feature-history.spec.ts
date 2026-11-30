import {test,expect} from "@playwright/test";
test("unified feature order supports persistent independent reordering",async({page})=>{
 await page.goto("/cad/multi");await page.getByRole("button",{name:"New block body"}).click();await page.getByRole("button",{name:"New sketch",exact:true}).click();
 const tree=page.getByRole("list",{name:"Ordered feature history"});
 await expect(tree.getByRole("listitem").nth(0)).toContainText("Body 1");
 await page.getByRole("button",{name:"Move Sketch 1 earlier",exact:true}).click();
 await expect(tree.getByRole("listitem").nth(0)).toContainText("Sketch 1");
 await page.getByRole("button",{name:"Save document"}).click();await page.reload();
 await expect(tree.getByRole("listitem").nth(0)).toContainText("Sketch 1");
});
