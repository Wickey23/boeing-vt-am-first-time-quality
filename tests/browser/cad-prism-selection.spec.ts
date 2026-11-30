import {test,expect} from "@playwright/test";
test("face mode picks actual prism geometry and clears selection after mode change",async({page})=>{
 await page.goto("/cad/multi");await page.getByRole("button",{name:"New block body"}).click();
 await page.getByLabel("Geometry selection",{exact:true}).selectOption("face");
 const canvas=page.getByRole("region",{name:"Shared body viewport"}).locator("canvas");
 await expect(canvas).toBeVisible();await canvas.scrollIntoViewIfNeeded();
 const box=await canvas.boundingBox();if(!box)throw Error("Viewport unavailable");
 await page.mouse.click(box.x+box.width/2,box.y+box.height/2);
 await expect(page.getByRole("status",{name:"Geometry selection status"})).toContainText(/Body 1 · .*planar face/);
 await page.getByRole("button",{name:"Clear geometry selection"}).click();
 await expect(page.getByRole("status",{name:"Geometry selection status"})).toContainText("Click a supported face");
 await page.getByLabel("Geometry selection",{exact:true}).selectOption("body");
 await expect(page.getByRole("status",{name:"Geometry selection status"})).toHaveCount(0);
});
