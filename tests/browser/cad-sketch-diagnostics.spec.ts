import {test,expect} from "@playwright/test";
test("constraint diagnostics reports local freedom and invalidates stale results",async({page})=>{
 await page.goto("/cad");
 await page.getByRole("navigation",{name:"Part Studio commands"}).getByRole("button",{name:"Edit XY sketch",exact:true}).click();
 await page.getByRole("button",{name:"Entity sketch",exact:true}).click();
 const plane=page.locator('svg[aria-label="Entity drawing plane"]');
 async function at(x:number,y:number){const q=await plane.evaluate((node,p)=>{const m=(node as SVGSVGElement).getScreenCTM()!;const q=new DOMPoint(150+p.x*2.8,150-p.y*2.8).matrixTransform(m);return {x:q.x,y:q.y};},{x,y});await page.mouse.click(q.x,q.y);}
 await page.getByRole("button",{name:"Line",exact:true}).click();await at(-10,0);await at(10,0);
 await page.getByText("Sketch constraints (0)",{exact:true}).click();
 await page.getByRole("button",{name:"Analyze constraints"}).click();
 const result=page.getByRole("region",{name:"Constraint diagnostics"});
 await expect(result).toContainText("Local parameter freedom: 4");
 await page.getByLabel("First entity",{exact:true}).selectOption({label:"1. line"});
 await page.getByRole("button",{name:"Add constraint",exact:true}).click();
 await expect(result).toHaveCount(0);
 await page.getByRole("button",{name:"Analyze constraints"}).click();
 await expect(result).toContainText("Local parameter freedom: 3");
});
