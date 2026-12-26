'use strict';
// Pure local inference. The caller decides whether and where to move the matches.
globalThis.MoyeSeries=(()=>{
 const compact=s=>String(s).normalize('NFKC').toLowerCase().replace(/[\s\p{P}\p{S}]+/gu,'');
 const nums='[0-9零〇一二三四五六七八九十百千万兩两壹贰叁肆伍陆柒捌玖拾]+';
 const vol=new RegExp('(?:第\\s*'+nums+'\\s*[卷册部集篇季辑弹话章回]|[卷册部集篇季辑]\\s*'+nums+'|(?:vol(?:ume)?\\.?|book|part|season)\\s*(?:\\d+|[ivxlcdm]+)\\b|[上中下][卷部册篇集]|番外(?:篇)?|外传|前传|后传|续篇|正传|特别篇|完结篇)','i');
 const numberEnd=new RegExp('(?:\\s*[-_.·:~(【\\[]*\\s*(?:[0-9零〇一二三四五六七八九十百千]+|[上中下]|(?:\\s|[（(\\[])[ivxlcdm]+)\\s*[)】\\]]*)$','i');
 const trim=s=>s.replace(/^[\s._·\-—:《「【\[()]+|[\s._·\-—:》」】\]()]+$/gu,'').trim();
 function analyze(title){
  const raw=String(title).normalize('NFKC').replace(/\.(txt|epub|md|markdown|html?)$/i,'').trim();
  const text=raw.replace(/(?:\s*[\[【(](?:完结|全本|完整版|校对版|精校版|精校|未删减|无删减|修订版|典藏版|插图版|完本|作者[:：].*?)[】\])])+\s*$/g,'')
    .replace(/\s+作者\s*[:：].*$/,'').replace(/^(?:\[\d+\]|\d{1,3}[、.)]\s+)\s*/,'').trim();
  const work=text.match(/^《([^》]+)》/);
  let stem=(work?work[1]:text).replace(/[\s._-]+(?:完结|完整版|校对版|精校版|无删减)$/,'');
  const pos=stem.search(vol);
  if(pos>=2)stem=stem.slice(0,pos);
  stem=stem.replace(/^(.{2,}?)(?:[0-9]{1,3}|[ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩ]+|(?<![A-Za-z])[IVX]{1,5})(?=\s|[·:—-]|\p{Script=Han}|$).*$/u,'$1');
  stem=stem.replace(/(?:\d{1,3}|[一二三四五六七八九十])\s*[:：·—-].*$/,'');
  const split=stem.match(/^(.{2,40}?)(?:\s*[:：·—|]|\s+-\s+|\s+(?:之|[0-9]+\s)).+/);
  if(split)stem=split[1];
  const suffix=stem.replace(numberEnd,'');
  if(compact(suffix).length>=2&&!/第$/.test(suffix))stem=suffix;
  stem=trim(stem);
  if(!stem||compact(stem).length<2)stem=trim(text);
  return {stem,key:compact(stem),full:compact(text)};
 }
 const invalid=new Set(['全部','未分组','全部分组','小说','精校版','正文','全集','合集','无限','都市','穿越','重生','玄幻','修仙','我的','作者','完结','untitled','book','volume','part']);
 function valid(k){return k.length>=2&&!invalid.has(k)&&!/^(\d+|[一二三四五六七八九十]+)$/.test(k)}
 function suggest(books,groups){
  const buckets=new Map(),placed=new Map(),names=new Map(),ambiguous=new Set();
  for(const g of groups){
   const k=compact(g.name);
   if(names.has(k))ambiguous.add(k);
   names.set(k,g);
  }
  for(const book of books){
   const info=analyze(book.title);if(!valid(info.key))continue;
   if(book.groupId&&groups.some(g=>g.id===book.groupId)){
    const old=placed.get(info.key);
    if((old&&old!==book.groupId)||(names.has(info.key)&&names.get(info.key).id!==book.groupId))ambiguous.add(info.key);
    placed.set(info.key,book.groupId);continue;
   }
   if(book.sample)continue;
   if(!buckets.has(info.key))buckets.set(info.key,{...info,items:[]});
   buckets.get(info.key).items.push(book);
  }
  const output=[],singles=[];
  function emit(items,stem,target,reason){
   output.push({name:target?.name||Array.from(stem).slice(0,40).join(''),target:target?.id||'',reason,
    items:items.slice().sort((a,b)=>a.title.localeCompare(b.title,'zh-CN',{numeric:true}))});
  }
  for(const bin of buckets.values()){
   const target=!ambiguous.has(bin.key)&&(names.get(bin.key)||groups.find(g=>g.id===placed.get(bin.key)));
   if(target||bin.items.length>=2)emit(bin.items,bin.stem,target,target?'匹配已有分组或组内系列':'书名主体相同');
   else singles.push(bin);
  }
  // Secondary pass over sorted neighbors. Require a substantial shared title, or a near-identical spelling.
  singles.sort((a,b)=>a.key<b.key?-1:1);
  for(let i=0;i<singles.length-1;i++){
   const a=singles[i],b=singles[i+1];
   let n=0;while(n<a.key.length&&a.key[n]===b.key[n])n++;
   const common=a.key.slice(0,n),short=Math.min(a.key.length,b.key.length);
   if(n<4||n/short<.65||!valid(common)||/^(穿越到了|重生之我|我在异界|我在末世|我在古代|我在修仙|我真的不)$/.test(common))continue;
   const items=[...a.items];
   while(i+1<singles.length&&singles[i+1].key.startsWith(common))items.push(...singles[++i].items);
   let stem='';for(const ch of a.stem){stem+=ch;if(compact(stem)===common)break}
   emit(items,trim(stem),null,'书名前半部分相似，请核对');
  }
  return output.sort((a,b)=>b.items.length-a.items.length);
 }
 return {suggest,analyze,compact};
})();

