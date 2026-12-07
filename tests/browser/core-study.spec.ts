import {test,expect} from "@playwright/test";
import {readFile} from "node:fs/promises";
for(const name of ["Bridge structure","L-bracket"]){
 test("Core v1: "+name+" import, orientation, risk and exports",async({page})=>{
  await page.goto("/");
  await page.getByRole("button",{name:new RegExp(name)}).click();
  await page.getByRole("button",{name:"Confirm dimensions",exact:true}).click();
  await page.getByRole("button",{name:"Continue",exact:true}).click();
  await page.getByRole("button",{name:"Run orientation screening",exact:true}).click();
  const select=page.getByLabel("Orientation candidate");
  await expect(select).toBeVisible({timeout:45000});
  await page.getByRole("button",{name:"Original pose",exact:true}).click();
  await expect(select).toHaveValue("O01");
  await expect(page.getByText("Original vs selected orientation", {exact:true})).toBeVisible();
  if(name==="L-bracket")await select.selectOption({index:1});
  const candidate=await select.inputValue();
  await page.getByRole("button",{name:"Continue",exact:true}).click();
  const preflight=page.getByRole("region",{name:"Automatic LPBF failure-risk preflight"});
  await expect(preflight.getByRole("button",{name:/Export source-hashed evidence JSON/})).toBeVisible({timeout:45000});
  await page.getByRole("button",{name:"Continue",exact:true}).click();
  if(name==="Bridge structure"){
   await page.getByRole("button",{name:"Back",exact:true}).click();
   await expect(preflight).toContainText("Elevated down-facing surfaces require support/process review");
   await preflight.getByRole("button",{name:/Highlight .*relevant STL triangles in 3D/}).click();
   await expect(page.getByText(/source triangles highlighted/)).toBeVisible();
   await page.getByRole("button",{name:"Continue",exact:true}).click();
  }
  const jsonPromise=page.waitForEvent("download");
  await page.getByRole("button",{name:"Export complete JSON evidence"}).click();
  const json=await jsonPromise;
  const data=JSON.parse(await readFile((await json.path())!,"utf8"));
  expect(data.schema).toBe("orientai-core-1");
  expect(data.source.fileHashSha256).toMatch(/^[a-f0-9]{64}$/);
  expect(data.localizedRisk.sourceSha256).toBe(data.source.fileHashSha256);
  expect(data.selectedCandidate.id).toBe(candidate);
  expect(data.originalCandidate.id).toBe("O01");
  if(name==="Bridge structure")expect(data.localizedRisk.geometry.elevatedDownFacingAreaMm2).toBeCloseTo(420,3);
  expect(data.localizedRisk.rotationDeg).toEqual(data.selectedCandidate.rotation);
  const pdfPromise=page.waitForEvent("download");
  await page.getByRole("button",{name:"Export PDF summary"}).click();
  const pdf=await pdfPromise;
  expect((await readFile((await pdf.path())!)).subarray(0,4).toString()).toBe("%PDF");
 });
}
test("Core v1 blocks open mesh from continuing",async({page})=>{
 await page.goto("/");
 await page.locator('input[type="file"]').setInputFiles({name:"open.stl",mimeType:"model/stl",buffer:Buffer.from("solid open\nfacet normal 0 0 1\nouter loop\nvertex 0 0 0\nvertex 10 0 0\nvertex 0 10 0\nendloop\nendfacet\nendsolid open")});
 await expect(page.getByText("Repair blocking geometry before screening.")).toBeVisible();
 await expect(page.getByRole("button",{name:"Confirm dimensions",exact:true})).toBeDisabled();
 await expect(page.getByRole("button",{name:"Continue",exact:true})).toBeDisabled();
});

test("Core temperature: selected cube gets actual calculated heatmap and source-bound report",async({page})=>{
 await page.goto("/");
 await page.getByRole("button",{name:/Calibration cube/}).click();
 await page.getByRole("button",{name:"Confirm dimensions",exact:true}).click();
 await page.getByRole("button",{name:"Continue",exact:true}).click();
 await page.getByRole("button",{name:"Run orientation screening",exact:true}).click();
 await expect(page.getByLabel("Orientation candidate")).toBeVisible({timeout:45000});
 await page.getByRole("button",{name:"Original pose",exact:true}).click();
 await page.getByRole("button",{name:"Continue",exact:true}).click();
 await page.getByText("Temperature analysis (optional research study)",{exact:true}).click();
 await page.getByRole("checkbox",{name:/I understand these are hypothetical/}).check();
 await page.getByRole("button",{name:"Calculate temperature field"}).click();
 await expect(page.getByText("99.17 °C",{exact:true}).first()).toBeVisible({timeout:45000});
 await expect(page.getByText("Computed steady temperature · hypothetical inputs")).toBeVisible();
 await page.getByRole("button",{name:"Continue",exact:true}).click();
 const download=page.waitForEvent("download");
 await page.getByRole("button",{name:"Export complete JSON evidence"}).click();
 const data=JSON.parse(await readFile((await (await download).path())!,"utf8"));
 expect(data.thermalStudy.sourceSha256).toBe(data.source.fileHashSha256);
 expect(data.thermalStudy.candidateId).toBe(data.selectedCandidate.id);
 expect(data.thermalStudy.field.max).toBeCloseTo(99.1666667,4);
 expect(data.thermalStudy.field.values.length).toBe(36);
 expect(data.thermalStudy.provenance).toBe("HYPOTHETICAL_BOUNDARY_CONDITIONS");
 await page.getByRole("button",{name:"Back",exact:true}).click();
 await page.getByLabel("Thermal scenario").selectOption("zero");
 await expect(page.getByRole("button",{name:"Calculate temperature field"})).toBeDisabled();
 await page.getByRole("button",{name:"Continue",exact:true}).click();
 const again=page.waitForEvent("download");await page.getByRole("button",{name:"Export complete JSON evidence"}).click();
 const changed=JSON.parse(await readFile((await (await again).path())!,"utf8"));
 expect(changed.thermalStudy).toBeNull();
});
