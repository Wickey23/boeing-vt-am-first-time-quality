import {test,expect} from "@playwright/test";
test("live extrusion draft is isolated from committed geometry and cancels cleanly",async({page})=>{
 await page.goto("/cad/multi");await page.getByRole("button",{name:"New block body"}).click();
 const input=page.getByLabel("Extrusion depth (mm)",{exact:true}),status=page.getByRole("status",{name:"Extrusion preview status"});
 await input.fill("12");
 await expect(status).toContainText("Draft preview · 0.000 to 12.000 mm · 14400.000 mm³");
 await expect(page.getByText("Committed nominal volume: 9600.000 mm³",{exact:true})).toBeVisible();
 await input.fill("0");await expect(status).toContainText("Preview unavailable");
 await page.getByRole("button",{name:"Cancel parameter changes",exact:true}).click();await expect(status).toHaveCount(0);
 await page.getByRole("button",{name:"Open editor",exact:true}).click();await expect(input).toHaveValue("8");
});
