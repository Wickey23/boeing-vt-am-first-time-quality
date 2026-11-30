import {test,expect} from "@playwright/test";
test("local command sequence is reviewed and loaded into an uncommitted draft",async({page})=>{
 await page.goto("/cad");
 await page.getByText("AI design assistant",{exact:true}).click();
 const assistant=page.getByRole("region",{name:"CAD design assistant"});
 await assistant.getByLabel("Describe your CAD design").fill("set depth to 12 mm; add a 5 mm hole at x 10 y -8 mm");
 await assistant.getByRole("button",{name:"Propose CAD design"}).click();
 await expect(assistant.getByRole("region",{name:"Proposed CAD command transaction"})).toContainText("Set extrusion depth (mm)");
 await assistant.getByRole("button",{name:"Load proposal into editable draft"}).click();
 await expect(page.getByRole("region",{name:"Feature properties"}).getByLabel("Extrusion depth (mm)",{exact:true})).toHaveValue("12");
 await expect(page.getByRole("navigation",{name:"Part Studio commands"}).getByRole("button",{name:"Regenerate",exact:true})).toBeEnabled();
 await expect(page.getByText("Revision 1 of 1",{exact:true})).toBeVisible();
});
