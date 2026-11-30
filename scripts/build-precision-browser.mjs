// Generates experimental assets locally. Never executed by the normal production build.
import {build} from "esbuild";
import {createRequire} from "node:module";
import {dirname,resolve} from "node:path";
import {mkdir,copyFile} from "node:fs/promises";
const require=createRequire(import.meta.url);
const ocEntry=require.resolve("replicad-opencascadejs");
const out=resolve("public/precision-experimental");
await mkdir(out,{recursive:true});
await build({
 entryPoints:["scripts/precision-browser-worker.mjs"],bundle:true,platform:"browser",format:"esm",
 target:"es2022",outfile:resolve(out,"worker.mjs"),
 // Emscripten contains inactive Node-only branches. No Node APIs are used in the browser.
 external:["fs","path","crypto","module","url","worker_threads","node:*"],
 logLevel:"info"
});
await copyFile(resolve(dirname(ocEntry),"replicad_single.wasm"),resolve(out,"replicad_single.wasm"));
console.log("Experimental same-origin precision worker assets generated.");
