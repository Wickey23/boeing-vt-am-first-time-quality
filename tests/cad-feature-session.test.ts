import {test} from "node:test";
import assert from "node:assert/strict";
import {DEFAULT_CAD_PART,type CadPart} from "../lib/native-cad-part";
import {beginFeatureSession,featureSessionChanged,cancelFeatureSession,commitFeatureDraft} from "../lib/cad-feature-session";
const base={...DEFAULT_CAD_PART};
test("cancel restores earlier draft and preview state without sharing mutable snapshots",()=>{
 const earlier={...base,widthMm:48};
 const session=beginFeatureSession("cad-holes",{draft:earlier,preview:false,sketch:true});
 assert.equal(featureSessionChanged(session,earlier),false);
 assert.equal(featureSessionChanged(session,{...earlier,holeDiameterMm:4}),true);
 const restored=cancelFeatureSession(session);
 assert.deepEqual(restored,{draft:earlier,preview:false,sketch:true});
 restored.draft.widthMm=999;
 assert.equal(cancelFeatureSession(session).draft.widthMm,48);
});
test("successive feature baselines retain edits accepted into the draft",()=>{
 const first=beginFeatureSession("cad-holes",{draft:base,preview:false,sketch:false});
 const edited={...base,holeDiameterMm:4};
 assert.equal(featureSessionChanged(first,edited),true);
 const second=beginFeatureSession("cad-profile",{draft:edited,preview:true,sketch:false});
 assert.equal(cancelFeatureSession(second).draft.holeDiameterMm,4);
});
test("commit validates and verifies before replacing history; invalid draft cannot commit",()=>{
 const history=[base,{...base,widthMm:60}];
 const draft={...base,widthMm:48};
 const validate=(p:CadPart)=>p;
 assert.throws(()=>commitFeatureDraft(history,0,draft,validate,()=>{throw Error("invalid mesh");}),/invalid mesh/);
 assert.equal(history.length,2);
 const result=commitFeatureDraft(history,0,draft,validate,()=>true)!;
 assert.deepEqual(result.history,[base,draft]);
 assert.equal(result.index,1);
 assert.equal(commitFeatureDraft(history,0,base,validate,()=>true),null);
});
