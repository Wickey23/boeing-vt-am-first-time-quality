import {test,expect} from "@playwright/test";
test("ellipse sketch exposes accurate dimensions and explicit polygon conversion",async({page})=>{
 await page.goto("/cad");
 await page.getByRole("navigation",{name:"Part Studio commands"}).getByRole("button",{name:"Edit XY sketch",exact:true}).click();
 await page.getByRole("button",{name:"Entity sketch",exact:true}).click();
 const plane=page.locator('svg[aria-label="Entity drawing plane"]');
 async function at(x:number,y:number){const q=await plane.evaluate((node,p)=>{const m=(node as SVGSVGElement).getScreenCTM()!;const q=new DOMPoint(150+p.x*2.8,150-p.y*2.8).matrixTransform(m);return {x:q.x,y:q.y};},{x,y});await page.mouse.click(q.x,q.y);}
 await page.getByRole("button",{name:"Ellipse",exact:true}).click();await at(0,0);await at(20,0);await at(0,10);
 await expect(page.getByLabel("Major radius (mm)",{exact:true})).toHaveValue("20");
 await expect(page.getByLabel("Minor radius (mm)",{exact:true})).toHaveValue("10");
 await expect(page.getByRole("button",{name:"Use sketch as base profile"})).toBeDisabled();
 page.once("dialog",d=>d.accept());
 await page.getByRole("button",{name:"Approximate ellipse as 48 lines"}).click();
 await expect(page.getByText("48 entities · One valid solid profile",{exact:true})).toBeVisible();
 await expect(page.getByRole("button",{name:"Use sketch as base profile"})).toBeEnabled();
});
