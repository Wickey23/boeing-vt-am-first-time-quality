import {test,expect} from "@playwright/test";
test("sketch an outer plate and internal circle, then regenerate the perforated solid",async({page})=>{
 await page.goto("/cad");
 const ribbon=page.getByRole("navigation",{name:"Part Studio commands"});
 await ribbon.getByRole("button",{name:"Edit XY sketch",exact:true}).click();
 await page.getByRole("button",{name:"Entity sketch",exact:true}).click();
 const plane=page.locator('svg[aria-label="Entity drawing plane"]');
 async function at(x:number,y:number){const pos=await plane.evaluate((node,p)=>{const m=(node as SVGSVGElement).getScreenCTM()!;const q=new DOMPoint(150+p.x*2.8,150-p.y*2.8).matrixTransform(m);return {x:q.x,y:q.y};},{x,y});await page.mouse.click(pos.x,pos.y);}
 await page.getByRole("button",{name:"Rectangle",exact:true}).click();await at(-20,-15);await at(20,15);
 await page.getByRole("button",{name:"Circle",exact:true}).click();await at(0,0);await at(4,0);
 await expect(page.getByText("One valid solid profile · 1 internal circular cutout(s)",{exact:false})).toBeVisible();
 await page.getByRole("button",{name:"Use sketch as base profile"}).click();
 await expect(ribbon.getByRole("button",{name:"Regenerate",exact:true})).toBeEnabled();
 await ribbon.getByRole("button",{name:"Regenerate",exact:true}).click();
 await expect(page.getByText("Revision 2 of 2",{exact:true})).toBeVisible();
});
