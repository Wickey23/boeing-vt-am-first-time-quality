import {test,expect} from "@playwright/test";
test("unconfigured collaboration does not transmit geometry or credentials",async({page})=>{
 test.skip(Boolean(process.env.NEXT_PUBLIC_ORIENTAI_COLLAB_URL),"Disabled-build test only");
 const requests:string[]=[];page.on("request",r=>{if(r.url().includes(".supabase.co/"))requests.push(r.url());});
 await page.goto("/cad");
 const button=page.getByRole("button",{name:"Cloud review",exact:true});
 await expect(button).toBeEnabled();await button.click();
 await expect(page.getByRole("heading",{name:"Cloud review workspace"})).toBeVisible();
 await expect(page.getByText("Cloud collaboration is not configured.",{exact:false})).toBeVisible();
 await expect(page.getByRole("button",{name:"Sign in",exact:true})).toHaveCount(0);
 expect(requests).toEqual([]);
});
