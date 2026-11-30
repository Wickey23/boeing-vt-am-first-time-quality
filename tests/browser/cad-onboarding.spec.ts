import {test,expect} from "@playwright/test";
test("Part Studio walkthrough highlights controls, resumes and never commits edits",async({page})=>{
 await page.goto("/cad");
 const launch=page.getByRole("button",{name:"Open guided walkthrough"});
 await expect(launch).toHaveText("New here? Start tour");
 await launch.click();
 const tour=page.getByRole("region",{name:"Workspace guided walkthrough"});
 await expect(tour.getByRole("heading",{name:"Find modeling commands"})).toBeVisible();
 await tour.getByRole("button",{name:"Highlight control"}).click();
 await expect(page.getByRole("navigation",{name:"Part Studio commands"})).toHaveClass(/oaTourHighlight/);
 await tour.getByRole("button",{name:"Next",exact:true}).click();
 await expect(tour.getByRole("heading",{name:"Understand the feature tree"})).toBeVisible();
 await expect(page.getByRole("navigation",{name:"Part Studio commands"})).not.toHaveClass(/oaTourHighlight/);
 await tour.getByRole("button",{name:"Close walkthrough"}).click();
 await page.reload();
 await expect(launch).toHaveText("Resume tour");
 await launch.click();
 await expect(tour.getByRole("heading",{name:"Understand the feature tree"})).toBeVisible();
 await tour.getByRole("button",{name:"Skip tour"}).click();
 await expect(launch).toHaveText("Replay tour");
 await expect(page.getByText("Revision 1 of 1",{exact:true})).toBeVisible();
});
test("assembly and multi-body tours use separate workspace-specific guidance",async({page})=>{
 for(const [path,title] of [["/cad/assembly","Insert component snapshots"],["/cad/multi","Create separate sketches and bodies"]]){
  await page.goto(path);
  await page.getByRole("button",{name:"Open guided walkthrough"}).click();
  await expect(page.getByRole("region",{name:"Workspace guided walkthrough"}).getByRole("heading",{name:title})).toBeVisible();
 }
});
