import {test,expect} from "@playwright/test";
test("entity plane selection and exact move change only sketch geometry",async({page})=>{
 await page.goto("/cad");
 const ribbon=page.getByRole("navigation",{name:"Part Studio commands"});
 await ribbon.getByRole("button",{name:"Edit XY sketch",exact:true}).click();
 await page.getByRole("button",{name:"Entity sketch",exact:true}).click();
 const plane=page.locator('svg[aria-label="Entity drawing plane"]');
 async function at(x:number,y:number){const pos=await plane.evaluate((node,p)=>{const m=(node as SVGSVGElement).getScreenCTM()!;const q=new DOMPoint(150+p.x*2.8,150-p.y*2.8).matrixTransform(m);return {x:q.x,y:q.y};},{x,y});await page.mouse.click(pos.x,pos.y);}
 await page.getByRole("button",{name:"Line",exact:true}).click();await at(-10,0);await at(10,0);
 await page.getByRole("button",{name:"Select",exact:true}).click();await at(0,0);
 await expect(page.getByLabel("a x (mm)",{exact:true})).toHaveValue("-10");
 await page.getByText("Sketch editing tools",{exact:true}).click();
 await page.getByRole("button",{name:"Apply sketch edit"}).click();
 await expect(page.getByLabel("a x (mm)",{exact:true})).toHaveValue("-5");
 await expect(page.getByLabel("b x (mm)",{exact:true})).toHaveValue("15");
 await expect(page.getByText("Revision 1 of 1",{exact:true})).toBeVisible();
});
