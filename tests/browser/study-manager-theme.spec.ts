import {test,expect} from "@playwright/test";
for(const colorScheme of ["light","dark"] as const){
 test("study manager has a consistent readable palette in "+colorScheme+" preference",async({page})=>{
  await page.emulateMedia({colorScheme});
  await page.goto("/");
  const heading=page.getByRole("heading",{name:"Engineering studies",exact:true});
  await expect(heading).toBeVisible();
  const contrasts=await page.evaluate(()=>{
   const luminance=(c:string)=>{const rgb=c.match(/[\d.]+/g)!.slice(0,3).map(x=>Number(x)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);return .2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2];};
   const ratio=(fg:string,bg:string)=>{const a=luminance(fg),b=luminance(bg);return (Math.max(a,b)+.05)/(Math.min(a,b)+.05);};
   return [[".oaGreeting",".oaHome"],[".oaSubGreeting",".oaHome"],[".oaNavActive",".oaNavActive"],[".oaBuildTickerValue",".oaBuildTicker"],[".oaComposer textarea",".oaComposer"],[".oaComposerAction",".oaComposer"],[".oaWorkspaceLaunch strong",".oaWorkspaceLaunch"]].map(([f,b])=>{const foreground=getComputedStyle(document.querySelector(f)!);const background=getComputedStyle(document.querySelector(b)!);return {selector:f,contrast:ratio(foreground.color,background.backgroundColor)};});
  });
  for(const c of contrasts)expect(c.contrast,c.selector).toBeGreaterThanOrEqual(4.5);
  await expect(page.getByRole("link",{name:"Part Studio",exact:false}).first()).toBeVisible();
  await expect(page.getByRole("link",{name:"Open engineering sandbox",exact:false})).toBeVisible();
  await page.locator(".oaWorkspaceLaunch").filter({hasText:"Part Studio"}).click();
  await expect(page).toHaveURL(/\/cad$/);
 });
}
