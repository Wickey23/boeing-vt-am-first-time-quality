import {test,expect} from "@playwright/test";
test("revolute joint supports bounded pose updates and explicit screening",async({page})=>{
 await page.goto("/cad/assembly");
 const add=page.getByRole("button",{name:"Insert example block"});
 await add.click();await add.click();
 const mates=page.getByRole("region",{name:"Assembly mates"});
 await mates.getByLabel("Mate type").selectOption("revolute");
 await mates.getByRole("button",{name:"Apply coordinate mate"}).click();
 const controls=mates.getByRole("region",{name:"Joint motion controls"});
 await expect(controls).toContainText("1 degree of freedom");
 await controls.getByLabel("Exact joint position").fill("45");
 await controls.getByRole("button",{name:"Apply and screen pose"}).click();
 await expect(controls).toContainText("Current solved position: 45");
 await expect(page.getByText("Joint pose solved and bounding boxes screened.",{exact:false})).toBeVisible();
 await controls.getByLabel("Exact joint position").fill("100");
 await expect(controls.getByRole("button",{name:"Apply and screen pose"})).toBeDisabled();
});
