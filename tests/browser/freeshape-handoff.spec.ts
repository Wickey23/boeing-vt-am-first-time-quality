import {test,expect} from "@playwright/test";
test("FreeShape handoff requires an STL and explicit millimetre confirmation",async({page})=>{
 await page.goto("/cad/freeshape");
 await expect(page.getByRole("heading",{name:"FreeShape CAD",exact:true})).toBeVisible();
 const button=page.getByRole("button",{name:"Open in ORIENTAI analysis"});
 await expect(button).toBeDisabled();
 await page.getByLabel("FreeShape STL").setInputFiles("public/verification/cube-10mm.stl");
 await expect(button).toBeDisabled();
 await page.getByLabel("I exported the intended part in millimetres.").check();
 await expect(button).toBeEnabled();await button.click();
 await expect(page).toHaveURL(/\/copilot\/workbench/);
});
