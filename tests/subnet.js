const assert = require("node:assert/strict");
const vm = require("node:vm");
const {subnet,validate} = vm.runInNewContext(require("node:fs").readFileSync("static/academy.js","utf8")+"\nAcademy");
assert.equal(subnet("0.0.0.0/0").broadcast,"255.255.255.255");
assert.equal(subnet("255.255.255.255/32").hosts,1);
assert.equal(subnet("10.0.0.3/31").range,"10.0.0.2 – 10.0.0.3");
assert.equal(subnet("10.147.23.91/13").network,"10.144.0.0");
for (const bad of ["10.0.0.0/33","::/0","10.0.00.1/8","256.1.1.2/8","1.2.3/4"]) assert.throws(()=>subnet(bad));
for (const bad of [{"external":"1"},{"tssr-cartes":"null"},{"tssr-academy":"{}"},{"tssr-prog-m01":"2"}]) assert.throws(()=>validate(bad));
