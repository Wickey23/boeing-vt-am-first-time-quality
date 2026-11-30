import {test,expect} from "@playwright/test";
test("offset closed sketch loop and regenerate a verified solid",async({page})=>{
 await page.goto("/cad");
 const ribbon=page.getByRole("navigation",{name:"Part Studio commands"});
 await ribbon.getByRole("button",{name:"Edit XY sketch",exact:true}).click();
 await page.getByRole("button",{name:"Entity sketch",exact:true}).click();
 const plane=page.locator('svg[aria-label="Entity drawing plane"]');
 async function at(x:number,y:number){const q=await plane.evaluate((node,p)=>{const m=(node as SVGSVGElement).getScreenCTM()!;const q=new DOMPoint(150+p.x*2.8,150-p.y*2.8).matrixTransform(m);return {x:q.x,y:q.y};},{x,y});await page.mouse.click(q.x,q.y);}
 await page.getByRole("button",{name:"Rectangle",exact:true}).click();await at(-10,-5);await at(10,5);
 await page.getByText("Sketch patterns and loop offset",{exact:true}).click();
 await page.getByLabel("Pattern operation",{exact:true}).selectOption("offset");
 await page.getByRole("button",{name:"Select all profile entities",exact:true}).click();
 await page.getByLabel("Replace selected loop instead of copying",{exact:true}).check();
 await page.getByRole("button",{name:"Apply pattern or offset",exact:true}).click();
 await expect(page.getByRole("status",{name:"Sketch pattern status"})).toContainText("Operation applied");
 await expect(page.getByText("4 entities · One valid solid profile",{exact:true})).toBeVisible();
 await page.getByRole("button",{name:"Use sketch as base profile"}).click();
 await ribbon.getByRole("button",{name:"Regenerate",exact:true}).click();
 await expect(page.getByText("Revision 2 of 2",{exact:true})).toBeVisible();
});
