import test from "node:test";
import assert from "node:assert/strict";
import {validateFiles,sourceDigest,validateProposal} from "../src/lib/senda-studio-policy.mjs";
const files={"index.html":"<h1>Hello</h1>","style.css":"","app.js":""};
test("source digest is stable and binds file bytes",()=>{
 assert.equal(sourceDigest(files),sourceDigest({"app.js":"","index.html":files["index.html"],"style.css":""}));
 assert.notEqual(sourceDigest(files),sourceDigest({...files,"app.js":"1"}));
});
test("reject extra paths, oversized unicode and malformed agent edits",()=>{
 assert.throws(()=>validateFiles({...files,"../secret":"x"}));
 assert.throws(()=>validateFiles({...files,"app.js":"😀".repeat(7000)}));
 assert.throws(()=>validateProposal({replacement:"x",summary:"x"},"../secret"));
 assert.throws(()=>validateProposal({replacement:"x",summary:""},"app.js"));
 assert.equal(validateProposal({replacement:"x",summary:"Edit"},"app.js").replacement,"x");
});
