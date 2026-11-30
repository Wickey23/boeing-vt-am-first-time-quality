import {test,expect} from "@playwright/test";
test("multi-body workspace retains independent bodies and sketches through local save",async({page})=>{
 await page.goto("/cad/multi");
 await page.getByRole("button",{name:"New sketch",exact:true}).click();
 await page.getByRole("button",{name:"New sketch",exact:true}).click();
 await page.getByRole("button",{name:"New block body"}).click();
 await page.getByRole("button",{name:"New block body"}).click();
 const tree=page.getByRole("complementary",{name:"Multi-body document tree"});
 await expect(tree.getByRole("heading",{name:"Sketches (2)"})).toBeVisible();
 await expect(tree.getByRole("heading",{name:"Bodies (2)"})).toBeVisible();
 await page.getByRole("button",{name:"Save document"}).click();
 await expect(page.getByText("Multi-body document saved locally.")).toBeVisible();
 await page.reload();
 await expect(tree.getByRole("heading",{name:"Bodies (2)"})).toBeVisible();
 await tree.getByRole("button",{name:"Body 1 · independent"}).click();
 await expect(page.getByText("Committed nominal volume: 9600.000 mm³")).toBeVisible();
});
