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
