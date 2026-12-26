'use strict';
// Reuse exactly the same decoding, hashing and heading rules as the foreground parser.
importScripts('chapters.js','importers.js');
self.onmessage=async({data})=>{try{const book=await MoyeImport.parseFile(data.file,null,{mode:data.mode,inWorker:true});self.postMessage({book})}catch(e){self.postMessage({error:e.message||'文本解析失败'})}};
