import {test,expect} from "@playwright/test";
test("Part Studio exposes functional feature commands and collapsible docks",async({page})=>{
 await page.setViewportSize({width:1440,height:900});
 await page.goto("/cad");
 const tabs=page.getByRole("navigation",{name:"CAD document workspaces"});
 await expect(tabs.getByRole("link",{name:"Part Studio"})).toHaveAttribute("aria-current","page");
 const tree=page.getByRole("complementary",{name:"Feature tree"});
 const properties=page.getByRole("region",{name:"Feature properties"});
 await expect(tree).toBeVisible();await expect(properties).toBeVisible();
 await page.getByRole("button",{name:"Toggle properties panel"}).click();await expect(properties).toBeHidden();
 await page.getByRole("navigation",{name:"Part Studio commands"}).getByRole("button",{name:"Hole",exact:true}).click();
 await expect(properties).toBeVisible();
 await expect(page.getByText("Additional through-holes",{exact:true})).toBeVisible();
 await page.getByRole("button",{name:"Toggle feature or instance tree"}).click();await expect(tree).toBeHidden();
 await page.getByRole("button",{name:"Toggle feature or instance tree"}).click();await expect(tree).toBeVisible();
 await page.getByRole("button",{name:"Edit XY sketch"}).click();
 await expect(page.getByRole("region",{name:"Interactive XY sketch",exact:true})).toBeVisible();
 await page.getByRole("button",{name:"3D workspace"}).click();
 await expect(page.getByRole("region",{name:"CAD graphics viewport"})).toBeVisible();
});
test("Assembly Studio uses document tabs, instances and mate features",async({page})=>{
 await page.setViewportSize({width:1440,height:900});
 await page.goto("/cad/assembly");
 await expect(page.getByRole("navigation",{name:"CAD document workspaces"}).getByRole("link",{name:"Assembly"})).toHaveAttribute("aria-current","page");
 await page.getByRole("button",{name:"Insert example block"}).click();
 await expect(page.getByRole("complementary",{name:"Assembly component tree"}).getByRole("button",{name:"Fixed · Example block"})).toBeVisible();
 await expect(page.getByText("Mate features (0)",{exact:true})).toBeVisible();
 await page.getByRole("button",{name:"Toggle properties panel"}).click();
 await expect(page.getByRole("region",{name:"Placement and interference review"})).toBeHidden();
 await page.getByRole("button",{name:"Toggle properties panel"}).click();
 await expect(page.getByRole("region",{name:"Assembly mates"})).toBeVisible();
});
test("narrow screen keeps canvas first and both panels accessible",async({page})=>{
 await page.setViewportSize({width:390,height:844});
 await page.goto("/cad");
 const canvas=page.getByRole("region",{name:"CAD graphics viewport"}),tree=page.getByRole("complementary",{name:"Feature tree"});
 await expect(canvas).toBeVisible();
 const a=await canvas.boundingBox(),b=await tree.boundingBox();expect(a!.y).toBeLessThan(b!.y);
 await page.getByRole("button",{name:"Toggle properties panel"}).click();
 await expect(page.getByRole("region",{name:"Feature properties"})).toBeHidden();
 await page.getByRole("button",{name:"Toggle properties panel"}).click();
 await expect(page.getByRole("region",{name:"Feature properties"})).toBeVisible();
});

test("focused hole editing hides unrelated controls and cancellation retains earlier draft",async({page})=>{
 await page.setViewportSize({width:1440,height:900});await page.goto("/cad");
 const properties=page.getByRole("region",{name:"Feature properties"});
 const toolbar=page.getByRole("navigation",{name:"Part Studio commands"});
 await properties.getByLabel("Width (mm)",{exact:true}).fill("48");
 await toolbar.getByRole("button",{name:"Hole",exact:true}).click();
 await expect(properties.getByLabel("Width (mm)",{exact:true})).toHaveCount(0);
 await expect(properties.getByText("Top-face features",{exact:true})).toHaveCount(0);
 await properties.getByLabel("Centered hole diameter (mm)",{exact:true}).fill("4");
 await properties.getByRole("button",{name:"Cancel focused edits"}).click();
 await expect(properties.getByLabel("Width (mm)",{exact:true})).toHaveValue("48");
 await expect(properties.getByLabel("Centered hole diameter (mm)",{exact:true})).toHaveValue("0");
 await expect(toolbar.getByRole("button",{name:"Regenerate",exact:true})).toBeEnabled();
});
test("apply focused feature creates one committed revision and tree reopens editor",async({page})=>{
 await page.setViewportSize({width:1440,height:900});await page.goto("/cad");
 const properties=page.getByRole("region",{name:"Feature properties"});
 const toolbar=page.getByRole("navigation",{name:"Part Studio commands"});
 await toolbar.getByRole("button",{name:"Hole",exact:true}).click();
 await properties.getByLabel("Centered hole diameter (mm)",{exact:true}).fill("4");
 await properties.getByRole("button",{name:"Apply feature",exact:true}).click();
 await expect(page.getByText("Revision 2 of 2",{exact:true})).toBeVisible();
 await expect(toolbar.getByRole("button",{name:"Regenerate",exact:true})).toBeDisabled();
 await page.getByRole("complementary",{name:"Feature tree"}).getByRole("button",{name:"Centered hole · Ø 4 mm",exact:true}).click();
 await expect(properties.getByLabel("Centered hole diameter (mm)",{exact:true})).toHaveValue("4");
 await expect(properties.getByLabel("Width (mm)",{exact:true})).toHaveCount(0);
});

test("command search executes the same guarded Part Studio actions",async({page})=>{
 await page.goto("/cad");
 const toolbar=page.getByRole("navigation",{name:"Part Studio commands"});
 const search=toolbar.getByRole("searchbox",{name:"Search CAD commands"});
 await search.fill("drill");
 await expect(toolbar.getByRole("button",{name:"Hole",exact:true})).toBeVisible();
 await search.press("Enter");
 await expect(search).toHaveValue("");
 await expect(page.getByRole("region",{name:"Feature properties"}).getByLabel("Centered hole diameter (mm)",{exact:true})).toBeVisible();
 await search.fill("undo");
 await expect(toolbar.getByRole("button",{name:"Undo",exact:true})).toBeDisabled();
 await search.press("Enter");
 await expect(search).toHaveValue("undo");
 await search.press("Escape");
 await expect(search).toHaveValue("");
 await search.fill("no matching command");
 await expect(toolbar.getByRole("status")).toHaveText("No matching CAD commands.");
});

test("Part Studio exposes revision-scoped mesh selection filters",async({page})=>{
 await page.goto("/cad");
 const controls=page.getByRole("group",{name:"Mesh selection controls"});
 await expect(controls.getByRole("combobox",{name:"Selection filter"})).toBeDisabled();
 await controls.getByRole("button",{name:"Select geometry"}).click();
 await controls.getByRole("combobox",{name:"Selection filter"}).selectOption("edge");
 await expect(controls.getByRole("status",{name:"Mesh selection count"})).toHaveText("0 selected");
 await expect(controls.getByRole("button",{name:"Clear selection"})).toBeDisabled();
 await expect(page.getByText("Click to toggle mesh entities.",{exact:false})).toBeVisible();
});

test("switching feature tools establishes a separate cancel baseline",async({page})=>{
 await page.goto("/cad");
 const toolbar=page.getByRole("navigation",{name:"Part Studio commands"});
 const properties=page.getByRole("region",{name:"Feature properties"});
 await toolbar.getByRole("button",{name:"Hole",exact:true}).click();
 await properties.getByLabel("Centered hole diameter (mm)",{exact:true}).fill("4");
 page.once("dialog",dialog=>dialog.accept());
 await toolbar.getByRole("button",{name:"Extrude",exact:true}).click();
 await properties.getByLabel("Width (mm)",{exact:true}).fill("48");
 await properties.getByRole("button",{name:"Cancel focused edits"}).click();
 await expect(properties.getByLabel("Width (mm)",{exact:true})).toHaveValue("40");
 await expect(properties.getByLabel("Centered hole diameter (mm)",{exact:true})).toHaveValue("4");
 await expect(toolbar.getByRole("button",{name:"Regenerate",exact:true})).toBeEnabled();
});
test("cancelling a base modeling command restores the original profile",async({page})=>{
 await page.goto("/cad");
 const toolbar=page.getByRole("navigation",{name:"Part Studio commands"});
 const properties=page.getByRole("region",{name:"Feature properties"});
 await toolbar.getByRole("button",{name:"Revolve",exact:true}).click();
 await expect(properties.getByLabel("Sketch profile")).toHaveValue("revolve");
 await properties.getByRole("button",{name:"Cancel focused edits"}).click();
 await expect(properties.getByLabel("Sketch profile")).toHaveValue("rectangle");
 await expect(toolbar.getByRole("button",{name:"Regenerate",exact:true})).toBeDisabled();
});

test("committed feature reference survives a dimension edit",async({page})=>{
 await page.goto("/cad");
 const tree=page.getByRole("complementary",{name:"Feature tree"});
 await tree.getByText("Feature reference tracker",{exact:true}).click();
 await tree.getByRole("combobox",{name:"Track reference"}).selectOption({label:"Base profile / rectangle"});
 await expect(tree.getByRole("status",{name:"Committed reference status"})).toHaveText("Resolved");
 await page.getByRole("region",{name:"Feature properties"}).getByLabel("Width (mm)",{exact:true}).fill("48");
 await expect(tree.getByRole("status",{name:"Draft reference status"})).toHaveText("Draft: Resolved");
 await page.getByRole("navigation",{name:"Part Studio commands"}).getByRole("button",{name:"Regenerate",exact:true}).click();
 await expect(tree.getByRole("status",{name:"Committed reference status"})).toHaveText("Resolved");
});

test("entity sketch mode is available without changing the committed profile",async({page})=>{
 await page.goto("/cad");
 const toolbar=page.getByRole("navigation",{name:"Part Studio commands"});
 await toolbar.getByRole("button",{name:"Edit XY sketch"}).click();
 await page.getByRole("button",{name:"Entity sketch",exact:true}).click();
 await expect(page.getByLabel("Entity drawing plane")).toBeVisible();
 await expect(page.getByRole("button",{name:"Use sketch as base profile"})).toBeDisabled();
 await page.getByRole("button",{name:"Profile sketch",exact:true}).click();
 await expect(page.getByRole("region",{name:"Interactive XY sketch",exact:true})).toBeVisible();
 await expect(toolbar.getByRole("button",{name:"Regenerate",exact:true})).toBeDisabled();
});

test("entity sketch exposes the constraint manager",async({page})=>{
 await page.goto("/cad");
 await page.getByRole("navigation",{name:"Part Studio commands"}).getByRole("button",{name:"Edit XY sketch"}).click();
 await page.getByRole("button",{name:"Entity sketch",exact:true}).click();
 await page.getByText("Sketch constraints (0)",{exact:true}).click();
 await expect(page.getByLabel("Constraint type")).toBeVisible();
 await expect(page.getByRole("button",{name:"Solve constraints"})).toBeDisabled();
});

test("feature replay loads a prefix as draft without immediately changing the committed revision",async({page})=>{
 await page.goto("/cad");
 const toolbar=page.getByRole("navigation",{name:"Part Studio commands"});
 const props=page.getByRole("region",{name:"Feature properties"});
 await toolbar.getByRole("button",{name:"Hole",exact:true}).click();
 await props.getByLabel("Centered hole diameter (mm)",{exact:true}).fill("4");
 await props.getByRole("button",{name:"Apply feature",exact:true}).click();
 await page.getByText("Ordered feature graph",{exact:true}).click();
 await page.getByRole("button",{name:"Base · rectangle",exact:true}).click();
 await expect(page.getByRole("status",{name:"Feature replay status"})).toContainText("1 of 2 features included.");
 page.once("dialog",dialog=>dialog.accept());
 await page.getByRole("button",{name:"Load feature prefix as draft"}).click();
 await expect(page.getByText("Revision 2 of 2",{exact:true})).toBeVisible();
 await expect(props.getByLabel("Centered hole diameter (mm)",{exact:true})).toHaveValue("0");
 await expect(toolbar.getByRole("button",{name:"Regenerate",exact:true})).toBeEnabled();
});

test("viewport dimension handle keyboard edit creates a draft",async({page})=>{
 await page.goto("/cad");
 await page.getByRole("button",{name:"Dimension handles",exact:true}).click();
 const handle=page.getByRole("button",{name:"Drag width dimension"});
 await expect(handle).toBeVisible();
 await handle.press("ArrowRight");
 await expect(page.getByRole("region",{name:"Feature properties"}).getByLabel("Width (mm)",{exact:true})).toHaveValue("41");
 await expect(page.getByRole("navigation",{name:"Part Studio commands"}).getByRole("button",{name:"Regenerate",exact:true})).toBeEnabled();
});

test("workspace context commands reuse guarded toolbar actions",async({page})=>{
 await page.goto("/cad");
 await page.getByRole("button",{name:"Workspace actions"}).click();
 const menu=page.getByRole("menu",{name:"Workspace commands"});
 await expect(menu.getByRole("menuitem",{name:"Undo",exact:true})).toBeDisabled();
 await menu.getByRole("menuitem",{name:"Hole",exact:true}).click();
 await expect(page.getByRole("region",{name:"Feature properties"}).getByLabel("Centered hole diameter (mm)",{exact:true})).toBeVisible();
 await expect(menu).toHaveCount(0);
});
test("feature context menu suppresses a committed hole only in the draft",async({page})=>{
 await page.goto("/cad");
 const toolbar=page.getByRole("navigation",{name:"Part Studio commands"});
 const props=page.getByRole("region",{name:"Feature properties"});
 await toolbar.getByRole("button",{name:"Hole",exact:true}).click();
 await props.getByLabel("Centered hole diameter (mm)",{exact:true}).fill("4");
 await props.getByRole("button",{name:"Apply feature",exact:true}).click();
 const feature=page.getByRole("complementary",{name:"Feature tree"}).getByRole("button",{name:"Centered hole · Ø 4 mm",exact:true});
 await feature.click({button:"right"});
 const menu=page.getByRole("menu",{name:"Feature commands"});
 await menu.getByRole("menuitem",{name:"Suppress feature"}).click();
 await expect(toolbar.getByRole("button",{name:"Regenerate",exact:true})).toBeEnabled();
 await expect(page.getByText("Revision 2 of 2",{exact:true})).toBeVisible();
 await feature.press("Shift+F10");
 await expect(menu.getByRole("menuitem",{name:"Restore feature"})).toBeVisible();
 await page.keyboard.press("Escape");await expect(menu).toHaveCount(0);
});

test("studio shortcuts open tools without intercepting text input",async({page})=>{
 await page.goto("/cad");
 const studio=page.getByRole("main",{name:"Part Studio workspace"});
 await studio.focus();await page.keyboard.press("h");
 const props=page.getByRole("region",{name:"Feature properties"});
 await expect(props.getByLabel("Centered hole diameter (mm)",{exact:true})).toBeVisible();
 await studio.focus();await page.keyboard.press("Escape");
 const name=props.getByLabel("Part name",{exact:true});
 await name.fill("Test part");await name.press("h");
 await expect(name).toHaveValue("Test parth");
 await studio.focus();await page.keyboard.press("/");
 await expect(page.getByRole("searchbox",{name:"Search CAD commands"})).toBeFocused();
});
test("shortcut reference and scoped mesh filters are usable by keyboard",async({page})=>{
 await page.goto("/cad");
 const studio=page.getByRole("main",{name:"Part Studio workspace"});
 await studio.focus();await page.keyboard.press("Shift+/");
 const search=page.getByRole("searchbox",{name:"Find shortcut"});
 await expect(search).toBeFocused();await search.fill("regenerate");
 await expect(page.getByText("Ctrl/Cmd + Enter",{exact:true})).toBeVisible();
 const group=page.getByRole("group",{name:"Mesh selection controls"});
 await group.focus();await page.keyboard.press("v");await page.keyboard.press("2");
 await expect(group.getByRole("combobox",{name:"Selection filter"})).toHaveValue("edge");
});
