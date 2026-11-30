import {test,expect} from "@playwright/test";
import {readFile} from "node:fs/promises";
test("experimental Part Studio precision worker qualifies committed geometry",async({page})=>{
 test.skip(process.env.NEXT_PUBLIC_EXPERIMENTAL_PRECISION!=="1","isolated precision runtime assets only");
 test.setTimeout(90000);
 await page.goto("/cad");
 await page.getByText("Experimental precision kernel",{exact:true}).click();
 const run=page.getByRole("button",{name:"Run precision check"});
 await expect(run).toBeEnabled();
 await run.click();
 await expect(page.getByRole("status",{name:"Precision check status"})).toHaveText("Browser precision check passed.",{timeout:65000});
 await expect(page.getByText("9600.0000 mm³",{exact:true})).toHaveCount(2);
 const exportButton=page.getByRole("button",{name:"Download experimental STEP"});
 if(process.env.NEXT_PUBLIC_EXPERIMENTAL_STEP_EXPORT==="1"){
  await expect(exportButton).toBeEnabled();
  const pending=page.waitForEvent("download");await exportButton.click();
  const file=await pending;expect(file.suggestedFilename()).toMatch(/\.step$/);
  const text=await readFile((await file.path())!,"utf8");
  expect(text).toMatch(/^\s*ISO-10303-21;/i);expect(text).toMatch(/END-ISO-10303-21;\s*$/i);
 }else await expect(exportButton).toHaveCount(0);
 await expect(page.getByRole("button",{name:"Export STEP",exact:true})).toHaveCount(0);
});

test("experimental multi-body Boolean executes and exports separate STEP",async({page})=>{
 test.skip(process.env.NEXT_PUBLIC_EXPERIMENTAL_PRECISION!=="1"||process.env.NEXT_PUBLIC_EXPERIMENTAL_STEP_EXPORT!=="1","isolated precision runtime only");
 test.setTimeout(90000);await page.goto("/cad/multi");
 await page.getByRole("button",{name:"New block body"}).click();await page.getByRole("button",{name:"New block body"}).click();
 await page.getByText("Sketch reference plane · XY",{exact:true}).click();await page.getByLabel("Origin X (mm)",{exact:true}).fill("20");await page.getByRole("button",{name:"Apply reference plane"}).click();
 await page.getByText("Experimental precision Boolean",{exact:true}).click();
 await page.getByLabel("Target body",{exact:true}).selectOption({label:"Body 1"});
 await page.getByLabel("Tool body",{exact:true}).selectOption({label:"Body 2"});
 await page.getByRole("button",{name:"Run precision Boolean"}).click();
 await expect(page.getByRole("status",{name:"Boolean status"})).toHaveText("Precision Boolean verified. Source bodies unchanged.",{timeout:65000});
 await expect(page.getByText("Verified result volume: 14400.0000 mm³")).toBeVisible();
 await expect(page.getByRole("region",{name:"Verified Boolean result preview"})).toBeVisible();
 await page.getByRole("button",{name:"Save Boolean feature",exact:true}).click();
 await expect(page.getByRole("list",{name:"Ordered feature history"}).locator('[data-feature-kind="boolean"]')).toHaveCount(1);
 const pending=page.waitForEvent("download");await page.getByRole("button",{name:"Download Boolean STEP"}).click();const f=await pending;expect(f.suggestedFilename()).toBe("orientai-union.step");
 await expect(page.getByRole("list",{name:"Ordered feature history"}).locator('[data-feature-kind="extrusion"]')).toHaveCount(2);
 await page.getByRole("button",{name:"Save document",exact:true}).click();await page.reload();
 await page.getByText("Experimental precision Boolean",{exact:true}).click();
 await page.getByLabel("Saved Boolean feature",{exact:true}).selectOption({label:"Boolean 1"});
 await expect(page.getByRole("button",{name:"Run precision Boolean"})).toBeEnabled();
 await expect(page.getByRole("button",{name:"Download Boolean STEP"})).toHaveCount(0);
});

test("saved Boolean result can be used as a downstream operand",async({page})=>{
 test.skip(process.env.NEXT_PUBLIC_EXPERIMENTAL_PRECISION!=="1"||process.env.NEXT_PUBLIC_EXPERIMENTAL_STEP_EXPORT!=="1","isolated precision runtime only");test.setTimeout(90000);
 await page.goto("/cad/multi");await page.getByRole("button",{name:"New block body"}).click();await page.getByRole("button",{name:"New block body"}).click();
 await page.getByText("Sketch reference plane · XY",{exact:true}).click();await page.getByLabel("Origin X (mm)",{exact:true}).fill("20");await page.getByRole("button",{name:"Apply reference plane"}).click();
 await page.getByText("Experimental precision Boolean",{exact:true}).click();
 await page.getByLabel("Target body",{exact:true}).selectOption({label:"Body 1"});await page.getByLabel("Tool body",{exact:true}).selectOption({label:"Body 2"});
 await page.getByRole("button",{name:"Save Boolean feature",exact:true}).click();
 await page.getByLabel("Saved Boolean feature",{exact:true}).selectOption("");
 await page.getByLabel("Target body",{exact:true}).selectOption({label:"Boolean 1 (Boolean result)"});await page.getByLabel("Tool body",{exact:true}).selectOption({label:"Body 1"});await page.getByLabel("Boolean operation",{exact:true}).selectOption("intersect");
 await page.getByRole("button",{name:"Run precision Boolean"}).click();
 await expect(page.getByRole("status",{name:"Boolean status"})).toHaveText("Precision Boolean verified. Source bodies unchanged.",{timeout:65000});
 await expect(page.getByText("Verified result volume: 9600.0000 mm³")).toBeVisible();
});

test("mixed precision Boolean subtracts a linked cylindrical sketch from a block",async({page})=>{
 test.skip(process.env.NEXT_PUBLIC_EXPERIMENTAL_PRECISION!=="1"||process.env.NEXT_PUBLIC_EXPERIMENTAL_STEP_EXPORT!=="1","isolated precision runtime only");test.setTimeout(90000);
 await page.goto("/cad/multi");await page.getByRole("button",{name:"New block body"}).click();
 await page.getByRole("button",{name:"New sketch",exact:true}).click();
 const plane=page.locator('svg[aria-label="Entity drawing plane"]');await plane.scrollIntoViewIfNeeded();
 async function at(x:number,y:number){const q=await plane.evaluate((node,p)=>{const m=(node as SVGSVGElement).getScreenCTM()!;const q=new DOMPoint(150+p.x*2.8,150-p.y*2.8).matrixTransform(m);return {x:q.x,y:q.y};},{x,y});await page.mouse.click(q.x,q.y);}
 await page.getByRole("button",{name:"Circle",exact:true}).click();await plane.scrollIntoViewIfNeeded();await at(0,0);await at(5,0);
 await page.getByRole("button",{name:"Create linked body",exact:true}).click();
 await page.getByText("Experimental precision Boolean",{exact:true}).click();await page.getByLabel("Target body",{exact:true}).selectOption({label:"Body 1"});await page.getByLabel("Tool body",{exact:true}).selectOption({label:"Body 2"});await page.getByLabel("Boolean operation",{exact:true}).selectOption("subtract");
 await page.getByRole("button",{name:"Run precision Boolean"}).click();
 await expect(page.getByRole("status",{name:"Boolean status"})).toHaveText("Precision Boolean verified. Source bodies unchanged.",{timeout:65000});
 await expect(page.getByText("Verified result volume: "+(9600-200*Math.PI).toFixed(4)+" mm³")).toBeVisible();
});

test("extrusion Remove creates an editable feature and automatically verifies the result",async({page})=>{
 test.skip(process.env.NEXT_PUBLIC_EXPERIMENTAL_PRECISION!=="1"||process.env.NEXT_PUBLIC_EXPERIMENTAL_STEP_EXPORT!=="1","isolated precision runtime only");test.setTimeout(90000);
 await page.goto("/cad/multi");await page.getByRole("button",{name:"New block body"}).click();await page.getByRole("button",{name:"New block body"}).click();
 await page.getByLabel("Start offset (mm)",{exact:true}).fill("4");
 await page.getByLabel("Extrusion operation",{exact:true}).selectOption("remove");
 await page.getByLabel("Extrusion operation target",{exact:true}).selectOption({label:"Body 1"});
 await page.getByRole("button",{name:"Apply extrusion operation"}).click();
 await expect(page.getByRole("status",{name:"Boolean status"})).toHaveText("Precision Boolean verified. Source bodies unchanged.",{timeout:65000});
 await expect(page.getByText("Verified result volume: 4800.0000 mm³",{exact:true})).toBeVisible();
 await expect(page.getByRole("status",{name:"Visible Boolean result count"})).toHaveText("1 of 1 Boolean results visible");
 await expect(page.getByRole("status",{name:"Visible body count"})).toContainText("0 of 2 bodies visible");
 await expect(page.getByRole("button",{name:"Download Boolean STEP"})).toBeEnabled();
 await expect(page.getByRole("button",{name:"Body 2 · independent",exact:true})).toBeVisible();
 await page.getByRole("button",{name:"Save document"}).click();await page.reload();
 await expect(page.getByText("Remove extrusion Body 2 · subtract (regenerate in Boolean editor)",{exact:true})).toBeVisible();
});

test("sketch extrusion Remove creates a linked tool and verified shared result in one command",async({page})=>{
 test.skip(process.env.NEXT_PUBLIC_EXPERIMENTAL_PRECISION!=="1"||process.env.NEXT_PUBLIC_EXPERIMENTAL_STEP_EXPORT!=="1","isolated precision runtime only");test.setTimeout(90000);
 await page.goto("/cad/multi");await page.getByRole("button",{name:"New block body"}).click();await page.getByRole("button",{name:"New sketch",exact:true}).click();
 const plane=page.locator('svg[aria-label="Entity drawing plane"]');
 async function at(x:number,y:number){const q=await plane.evaluate((node,p)=>{const m=(node as SVGSVGElement).getScreenCTM()!;const q=new DOMPoint(150+p.x*2.8,150-p.y*2.8).matrixTransform(m);return {x:q.x,y:q.y};},{x,y});await page.mouse.click(q.x,q.y);}
 await page.getByRole("button",{name:"Circle",exact:true}).click();await plane.scrollIntoViewIfNeeded();await at(0,0);await at(5,0);
 await page.getByLabel("Extrusion depth (mm)",{exact:true}).fill("10");await page.getByLabel("Start offset (mm)",{exact:true}).fill("-1");
 await page.getByLabel("Extrusion operation",{exact:true}).selectOption("remove");await page.getByLabel("Extrusion operation target",{exact:true}).selectOption({label:"Body 1"});
 await page.getByRole("button",{name:"Apply sketch extrusion operation",exact:true}).click();
 await expect(page.getByRole("status",{name:"Boolean status"})).toHaveText("Precision Boolean verified. Source bodies unchanged.",{timeout:65000});
 await expect(page.getByText("Verified result volume: "+(9600-200*Math.PI).toFixed(4)+" mm³",{exact:true})).toBeVisible();
 await expect(page.getByRole("status",{name:"Visible Boolean result count"})).toHaveText("1 of 1 Boolean results visible");
 await expect(page.getByRole("button",{name:"Body 2 · current",exact:true})).toBeVisible();
});
