import {test,expect} from "@playwright/test";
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
 await expect(page.getByRole("button",{name:"Export STEP"})).toHaveCount(0);
});
