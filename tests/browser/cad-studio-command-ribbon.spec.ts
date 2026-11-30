import {test,expect} from "@playwright/test";
test("command ribbon opens a focused editor and cancel leaves committed geometry unchanged",async({page})=>{
 await page.goto("/cad/multi");const ribbon=page.getByRole("navigation",{name:"Part Studio commands"});
 await ribbon.getByRole("button",{name:"New block body",exact:true}).click();
 const editor=page.getByRole("region",{name:"Feature editor",exact:true});
 await expect(editor).toBeVisible();
 await editor.getByLabel("Extrusion depth (mm)",{exact:true}).fill("24");
 await editor.getByRole("button",{name:"Cancel parameter changes",exact:true}).click();
 await expect(editor).toHaveCount(0);
 await ribbon.getByRole("button",{name:"Open editor",exact:true}).click();
 await expect(editor.getByLabel("Extrusion depth (mm)",{exact:true})).toHaveValue("8");
 await editor.getByLabel("Extrusion depth (mm)",{exact:true}).fill("12");
 await editor.getByRole("button",{name:"Regenerate body",exact:true}).click();
 await expect(editor.getByText("Committed extrusion interval: 0.000 to 12.000 mm along sketch normal.")).toBeVisible();
 await editor.getByRole("button",{name:"Close feature editor",exact:true}).click();
 await ribbon.getByRole("button",{name:"New sketch",exact:true}).click();
 await expect(editor.getByLabel("Body name",{exact:true})).toHaveValue("Body 2");
 await expect(page.getByRole("region",{name:"Shared body viewport"})).toBeVisible();
});
