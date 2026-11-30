import {test,expect} from "@playwright/test";
test("selected planar face creates a persistent attached sketch",async({page})=>{
 await page.goto("/cad/multi");await page.getByRole("button",{name:"New block body"}).click();
 await page.getByLabel("Geometry selection",{exact:true}).selectOption("face");
 const canvas=page.getByRole("region",{name:"Shared body viewport"}).locator("canvas");
 await expect(canvas).toBeVisible();await canvas.scrollIntoViewIfNeeded();
 const box=await canvas.boundingBox();if(!box)throw Error("Viewport unavailable");
 await page.mouse.click(box.x+box.width/2,box.y+box.height/2);
 await page.getByRole("button",{name:"Sketch on selected face",exact:true}).click();
 await expect(page.getByRole("status",{name:"Sketch face attachment"})).toContainText("Attached to Body 1");
 await expect(page.getByRole("status",{name:"Sketch face attachment"})).toContainText("Current reference");
 await page.getByRole("button",{name:"Save document"}).click();await page.reload();
 await page.getByRole("button",{name:/Sketch 1 · rev 1 · face/}).click();
 await expect(page.getByRole("status",{name:"Sketch face attachment"})).toContainText("Current reference");
});
