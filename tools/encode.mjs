import {MeshoptEncoder as E} from 'meshoptimizer';import fs from 'fs'
await E.ready;const [,,dir,out,...names]=process.argv
for(const n of names)for(const l of ['lo','md','hi']){const b=`${dir}/${n}_${l}`,h=JSON.parse(fs.readFileSync(b+'.json'));const rd=x=>new Uint8Array(fs.readFileSync(b+x))
 let I=new Uint32Array(rd('.i').buffer.slice(0));const [remap,u]=E.reorderMesh(I,true,true);h.v=u
 const st=[['.p',8],['.n',8]];if(h.color)st.push(['.c',4]);const chunks=[]
 for(const [x,s] of st){const a=rd(x),r=new Uint8Array(u*s);for(let i=0;i<remap.length;i++)if(remap[i]!==0xffffffff)r.set(a.subarray(i*s,i*s+s),remap[i]*s);chunks.push(E.encodeVertexBuffer(r,u,s))}
 chunks.push(E.encodeIndexBuffer(new Uint8Array(I.buffer),I.length,4));h.sizes=chunks.map(c=>c.length)
 let j=Buffer.from(JSON.stringify(h));j=Buffer.concat([j,Buffer.alloc((4-j.length%4)%4,32)]);const L=Buffer.alloc(4);L.writeUInt32LE(j.length);fs.writeFileSync(`${out}/${n}-${l}.bin`,Buffer.concat([L,j,...chunks]));console.log(n,l,u,I.length/3,fs.statSync(`${out}/${n}-${l}.bin`).size,h.sizes.join())}
