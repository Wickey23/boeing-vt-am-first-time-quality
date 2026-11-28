import {test} from "node:test";
import assert from "node:assert/strict";
import {localCadProposal,validateCadProposal} from "../lib/cad-proposal";
import {DEFAULT_CAD_PART} from "../lib/native-cad-part";
test("plate command yields editable millimeter dimensions and through-hole",()=>{
 const {part}=localCadProposal("Make a plate 60 x 40 x 8 mm with a 12 mm centered hole",DEFAULT_CAD_PART);
 assert.ok(part);assert.equal(part.widthMm,60);assert.equal(part.lengthMm,40);assert.equal(part.depthMm,8);assert.equal(part.holeDiameterMm,12);
});
test("cylinder and dimension edits preserve supported geometry",()=>{
 const {part}=localCadProposal("Create a cylinder 30 x 10 mm",DEFAULT_CAD_PART);
 assert.ok(part);assert.equal(part.profile,"circle");assert.equal(part.diameterMm,30);
 const edit=localCadProposal("set depth to 12 mm",part);
 assert.equal(edit.part?.depthMm,12);assert.equal(edit.part?.diameterMm,30);
 assert.equal(localCadProposal("set width to 10 mm",part).part,null);
});
test("unsupported descriptions are not converted to guessed geometry",()=>{
 assert.equal(localCadProposal("make a turbine blade with fillets",DEFAULT_CAD_PART).part,null);
 assert.equal(localCadProposal("make a plate",DEFAULT_CAD_PART).part,null);
});
test("unsafe dimensions and malformed model responses are rejected",()=>{
 assert.throws(()=>localCadProposal("make a plate 5 x 5 x 8 mm with a 12 mm centered hole",DEFAULT_CAD_PART));
 assert.throws(()=>validateCadProposal({part:{...DEFAULT_CAD_PART,depthMm:-1},message:"invalid"}));
 assert.throws(()=>validateCadProposal({part:DEFAULT_CAD_PART,message:42}));
 assert.deepEqual(validateCadProposal({part:null,message:"Need dimensions."}),{part:null,message:"Need dimensions."});
});
