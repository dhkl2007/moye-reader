'use strict';
const assert=require('node:assert/strict');
require('../dist/chapters.js');
require('../dist/stream.js');
require('../dist/importers.js');
async function run(){
 const text='第一章 测试\r\n正文。\r\n第二章 结束\r\n尾声。';
 for(const input of [text,Buffer.from('\uFEFF'+text,'utf16le'),Buffer.from('b5dad2bbd5c220b2e2cad40ad5fdcec4a1a30ab5dab6fed5c220bde1caf80aceb2c9f9a1a3','hex')]){
  const file=new File([input],'演示.txt'),all=[];
  const b=await MoyeStream.parse(file,'auto',rows=>all.push(...rows));
  const old=await MoyeImport.parseFile(file,null,{inWorker:true});
  assert.equal(old.id,b.id);assert.deepEqual(all,old.chapters);assert.equal(all.length,2);
  console.log(b.encoding,'id + content PASS');
 }
 const noBreak='读🌳'.repeat(400000);let combined='';
 await MoyeStream.parse(new File([noBreak],'long.txt'),'auto',rows=>{combined+=rows.map(c=>c.text).join('')});
 assert.equal(combined,noBreak);console.log('unicode long line PASS');
 for(const mb of [20,100]){
  const t=performance.now();
  const expected='一二三四五六七八九十。'.repeat(210);
  const size=mb*1024*1024,parts=[];let bytes=0,n=0;
  while(bytes<size-10000){
   const str='正文 第'+(++n)+'章 旧梦\r\n'+expected+'\r\n';
   parts.push(str);bytes+=Buffer.byteLength(str);
  }
  parts.push(' '.repeat(size-bytes));
  const f=new File(parts,'bench.txt');parts.length=0;
  let count=0,max=0;
  const b=await MoyeStream.parse(f,'auto',rows=>{
   max=Math.max(max,rows.length);
   for(const c of rows){assert.equal(c.title,'第'+(++count)+'章 旧梦');assert.equal(c.text,expected)}
  });
  assert.equal(count,n);assert.equal(f.size,size);assert(max<150);
  console.log(JSON.stringify({mb,count,max,ms:Math.round(performance.now()-t),id:b.id}));
 }
 const big=new Blob(['x'.repeat(1024*1024)]);
 await assert.rejects(MoyeStream.parse(new File(Array(101).fill(big),'oversize.txt'),'auto',()=>{}),/100 MiB/);
 console.log('limit PASS');
}
run().catch(e=>{console.error(e.message.slice(0,260));process.exitCode=1});

