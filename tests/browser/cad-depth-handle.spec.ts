import {test,expect} from "@playwright/test";
test("viewport depth handle changes draft without committing the body",async({page})=>{
 await page.goto("/cad/multi");await page.getByRole("button",{name:"New block body",exact:true}).click();
 const handle=page.getByRole("button",{name:"Drag extrusion depth",exact:true});
 const input=page.getByLabel("Extrusion depth (mm)",{exact:true});
 await expect(handle).toBeVisible();await handle.focus();await handle.press("ArrowUp");await expect(input).toHaveValue("9");
 await expect(page.getByRole("status",{name:"Extrusion preview status"})).toContainText("0.000 to 9.000 mm");
 const box=await handle.boundingBox();if(!box)throw Error("Depth handle missing");
 await page.mouse.move(box.x+box.width/2,box.y+box.height/2);await page.mouse.down();await page.mouse.move(box.x+box.width/2,box.y+box.height/2-25,{steps:5});await page.mouse.up();
 await expect(input).not.toHaveValue("9");await expect(page.getByText("Committed nominal volume: 9600.000 mm³",{exact:true})).toBeVisible();
 await page.getByRole("button",{name:"Cancel parameter changes",exact:true}).click();await expect(handle).toHaveCount(0);
 await page.getByRole("button",{name:"Open editor",exact:true}).click();await expect(input).toHaveValue("8");
});
