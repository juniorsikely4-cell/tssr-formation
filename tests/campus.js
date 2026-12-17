const assert=require("node:assert/strict");
const vm=require("node:vm");
const campus=vm.runInNewContext(require("node:fs").readFileSync("static/simulations.js","utf8")+"\n"+require("node:fs").readFileSync("static/campus.js","utf8")+"\nCampus");
const net={routing:true,allow:true,nodes:[10,20].map(v=>({subnet:v,vlan:v,gateway:v,host:12,up:true}))};
assert.ok(campus.validNet(net));
assert.ok(campus.trace(net,0,1).ok);
for(const prop of ["routing","allow"]){
  assert.ok(!campus.trace({...net,[prop]:false},0,1).ok);
}
net.nodes[1].gateway=0;
assert.match(campus.trace(net,0,1).path.at(-1),/retour/);
net.nodes[1].subnet=10;
assert.match(campus.trace(net,0,1).path.at(-1),/ARP direct/);
net.nodes[1].vlan=10;
assert.match(campus.trace(net,0,1).path.at(-1),/Conflit/);
net.nodes[1].host=13;
assert.ok(campus.trace(net,0,1).ok);
net.nodes[1].up=false;
assert.ok(!campus.trace(net,0,1).ok);
assert.throws(()=>campus.validate({reports:[]}));
