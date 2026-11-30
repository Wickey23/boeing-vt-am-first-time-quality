import {test,expect} from "@playwright/test";
test("sketch dragging previews without committing and Escape cancels",async({page})=>{
 await page.goto("/cad");
 await page.getByRole("navigation",{name:"Part Studio commands"}).getByRole("button",{name:"Edit XY sketch",exact:true}).click();
 await page.getByRole("button",{name:"Entity sketch",exact:true}).click();
 const plane=page.locator('svg[aria-label="Entity drawing plane"]');
 async function pos(x:number,y:number){return plane.evaluate((node,p)=>{const m=(node as SVGSVGElement).getScreenCTM()!;const q=new DOMPoint(150+p.x*2.8,150-p.y*2.8).matrixTransform(m);return {x:q.x,y:q.y};},{x,y});}
 async function click(x:number,y:number){const q=await pos(x,y);await page.mouse.click(q.x,q.y);}
 await page.getByRole("button",{name:"Line",exact:true}).click();await click(-10,0);await click(10,0);
 await page.getByRole("button",{name:"Drag",exact:true}).click();
 let a=await pos(10,0),b=await pos(15,5);await page.mouse.move(a.x,a.y);await page.mouse.down();await page.mouse.move(b.x,b.y,{steps:6});
 await expect(page.getByRole("status",{name:"Sketch drag status"})).toContainText("Drag preview");
 await expect(page.getByLabel("b x (mm)",{exact:true})).toHaveValue("10");
 await page.keyboard.press("Escape");await page.mouse.up();
 await expect(page.getByLabel("b x (mm)",{exact:true})).toHaveValue("10");
 a=await pos(10,0);b=await pos(15,5);await page.mouse.move(a.x,a.y);await page.mouse.down();await page.mouse.move(b.x,b.y,{steps:6});await page.mouse.up();
 await expect(page.getByLabel("b x (mm)",{exact:true})).toHaveValue("15");
 await expect(page.getByLabel("b y (mm)",{exact:true})).toHaveValue("5");
 await expect(page.getByText("Revision 1 of 1",{exact:true})).toBeVisible();
});
