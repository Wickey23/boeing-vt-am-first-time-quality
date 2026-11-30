import {test,expect} from "@playwright/test";
test("named sketch reference persists and creates a verified placed body",async({page})=>{
 await page.goto("/cad/multi");await page.getByRole("button",{name:"New sketch",exact:true}).click();
 await page.getByText("Sketch reference plane · XY",{exact:true}).click();
 await page.getByLabel("Reference plane",{exact:true}).selectOption("XZ");
 await page.getByRole("button",{name:"Apply reference plane"}).click();
 await expect(page.getByText("Entity sketch · XZ",{exact:true})).toBeVisible();
 const plane=page.locator('svg[aria-label="Entity drawing plane"]');
 async function at(x:number,y:number){const q=await plane.evaluate((node,p)=>{const m=(node as SVGSVGElement).getScreenCTM()!;const q=new DOMPoint(150+p.x*2.8,150-p.y*2.8).matrixTransform(m);return {x:q.x,y:q.y};},{x,y});await page.mouse.click(q.x,q.y);}
 await page.getByRole("button",{name:"Circle",exact:true}).click();await plane.scrollIntoViewIfNeeded();await at(0,0);await at(5,0);
 await page.getByRole("button",{name:"Create linked body",exact:true}).click();
 await expect(page.getByText("Body reference: XZ · exported in document coordinates.")).toBeVisible();
 await page.getByRole("button",{name:"Save document"}).click();await page.reload();
 await page.getByRole("button",{name:"Body 1 · current"}).click();
 await expect(page.getByText("Body reference: XZ · exported in document coordinates.")).toBeVisible();
 await expect(page.getByRole("button",{name:"Export selected STL"})).toBeEnabled();
});
