import {test,expect} from "@playwright/test";
test("create and solve an equal-radius constraint in entity sketch",async({page})=>{
 await page.goto("/cad");
 await page.getByRole("navigation",{name:"Part Studio commands"}).getByRole("button",{name:"Edit XY sketch",exact:true}).click();
 await page.getByRole("button",{name:"Entity sketch",exact:true}).click();
 const plane=page.locator('svg[aria-label="Entity drawing plane"]');
 async function at(x:number,y:number){const pos=await plane.evaluate((node,p)=>{const m=(node as SVGSVGElement).getScreenCTM()!;const q=new DOMPoint(150+p.x*2.8,150-p.y*2.8).matrixTransform(m);return {x:q.x,y:q.y};},{x,y});await page.mouse.click(pos.x,pos.y);}
 await page.getByRole("button",{name:"Circle",exact:true}).click();
 await at(-15,0);await at(-10,0);await at(15,0);await at(23,0);
 await page.getByText("Sketch constraints (0)",{exact:true}).click();
 await page.getByLabel("Constraint type",{exact:true}).selectOption("equal-radius");
 await page.getByLabel("First entity",{exact:true}).selectOption({label:"1. circle"});
 await page.getByLabel("Second entity",{exact:true}).selectOption({label:"2. circle"});
 await page.getByRole("button",{name:"Add constraint",exact:true}).click();
 await page.getByRole("button",{name:"Solve constraints",exact:true}).click();
 await expect(page.getByRole("status",{name:"Constraint solve status"})).toContainText("Solved");
 await expect(page.getByLabel("Radius (mm)",{exact:true})).toHaveValue("6.5");
 await expect(page.getByText("Revision 1 of 1",{exact:true})).toBeVisible();
});
