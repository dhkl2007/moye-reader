'use strict';
importScripts('chapters.js','stream.js');
let ack;
self.onmessage=async({data})=>{
 if(data.next){ack();return}
 try{
  const book=await MoyeStream.parse(data.file,data.mode,rows=>new Promise(resolve=>{
   ack=resolve;postMessage({rows});
  }),progress=>postMessage({progress}));
  postMessage({book});
 }catch(e){postMessage({error:e.message||'解析失败'})}
};

