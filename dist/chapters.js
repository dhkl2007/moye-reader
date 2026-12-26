/* Independent chapter inference. Trusted structural headings outrank text heuristics. */
'use strict';
globalThis.MoyeChapters = (() => {
  const normalize=s=>String(s).normalize('NFKC').replace(/[\u200b-\u200d\ufeff]/g,'').trim();
  const numeral='[0-9零〇一二三四五六七八九十百千万两兩廿卅壹贰叁肆伍陆柒捌玖拾佰仟萬億亿]+';
  function candidate(raw) {
    if(raw.length>140)return null;
    const clean=normalize(raw).replace(/^(?:正文|本卷正文)\s*(?=第)/,'').replace(/^[【\[]\s*(第[^】\]]{1,18}[章节節回卷部篇集])\s*[】\]]\s*(.+)$/,'$1 $2');
    if(/^第/.test(clean)&&clean!==raw.trim())raw=clean;
    const s=normalize(raw).replace(/^[【\[（(]\s*(.*?)\s*[】\]）)]$/,'$1');
    if(!s||s.length>75||/[。；;]/.test(s)||/https?:|www\./i.test(s))return null;
    let m=s.match(new RegExp('^第\\s*('+numeral+')\\s*([章节節回卷部篇集])(?:\\s*[:：、.．-]?\\s*)(.*)$'));
    if(m){const tail=m[3];if(tail.length>45||/[,，]/.test(tail)||/^(?:讲述|介绍|提到|的内容|主要是|已经|里面|是指)/.test(tail))return null;return {title:raw.trim(),level:/[卷部集]/.test(m[2])?1:/[节節]/.test(m[2])?3:2,family:'cn-'+m[2],strong:true}}
    m=s.match(/^(chapter|chap\.?|volume|vol\.?|part|book)\s+([0-9]+|[ivxlcdm]+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)(?:\b|[.:：-])\s*[.:：-]?\s*(.{0,48})$/i);
    if(m)return {title:raw.trim(),level:/^(chapter|chap)/i.test(m[1])?2:1,family:/^(chapter|chap)/i.test(m[1])?'en-chapter':'en-part',strong:true};
    if(/^(序章|楔子|序言|前言|引子|引言|后记|後記|尾声|尾聲|终章|終章|番外(?:篇)?|prologue|epilogue|preface)(?:$|[\s:：\d一二三四五六七八九十].{0,35}$)/i.test(s))return {title:raw.trim(),level:2,family:'special',strong:true};
    m=s.match(/^(?:\d{1,5}|[一二三四五六七八九十百]+)[、.．]\s*(.{1,40})$/)||s.match(/^第?([一二三四五六七八九十百]+)、(.{1,40})$/)||s.match(/^[（(](\d{1,5}|[一二三四五六七八九十百]+)[)）]\s*(.{1,40})$/);
    if(m&&!/[，,!?！？]/.test(s))return {title:raw.trim(),level:2,family:'numbered',strong:false};
    return null;
  }
  function splitLong(title,text,level=1) {
    text=text.trim();if(!text)return [];
    // Keep real paragraphs intact. Split oversized paragraphs near sentence endings.
    const chunks=[];let pending='';const limit=12000;
    const push=()=>{if(pending.trim())chunks.push(pending.trim());pending=''};
    for(let line of text.split('\n')){
      if(pending.length+line.length+1>limit)push();
      while(line.length>limit){let cut=limit;const search=line.slice(8000,limit);const matches=[...search.matchAll(/[。！？.!?](?:[”’"']?)(?:\s|$)?/g)];if(matches.length){const m=matches[matches.length-1];cut=8000+m.index+m[0].length}if(/[\uD800-\uDBFF]/.test(line[cut-1]))cut--;chunks.push(line.slice(0,cut));line=line.slice(cut)}
      pending+=(pending?'\n':'')+line;
    }
    push();return chunks.map((text,i)=>({title:(title||'正文').slice(0,300)+(i?' · 续 '+(i+1):''),text,level,continuation:i>0}));
  }
  function threshold(headings,mode='auto',text=false) {
    if(!headings.length)return 6;if(mode==='all')return 6;if(mode==='main')return Math.min(...headings.map(h=>h.level));
    if(text){if(headings.some(h=>h.level===2&&h.family!=='special'))return 2;if(headings.some(h=>h.level===3))return 3;return Math.min(...headings.map(h=>h.level))}
    const named=headings.filter(h=>{const c=candidate(h.text||h.title||'');return c&&c.strong&&c.level===2&&c.family!=='special'});if(named.length)return Math.max(...named.map(h=>h.level));
    const counts=new Map();headings.forEach(h=>counts.set(h.level,(counts.get(h.level)||0)+1));
    const repeated=[...counts].filter(([,n])=>n>=2).map(([l])=>l);
    return repeated.length?Math.min(...repeated):Math.max(...headings.map(h=>h.level));
  }
  function assemble(blocks,fallback='正文',mode='auto',text=false) {
    const heads=blocks.filter(b=>b.heading);const depth=threshold(heads,mode,text);const result=[];let title=fallback,level=1,body=[],hasHeading=false,pendingHeaders=[];
    const flush=()=>{const value=body.join('\n').trim();if(value){result.push(...splitLong(title,[...pendingHeaders,value].join('\n'),level));pendingHeaders=[];body=[];return true}return false};
    for(const b of blocks){if(b.heading&&b.level<=depth){if(!flush()&&hasHeading)pendingHeaders.push(title);title=b.text;level=b.level;hasHeading=true}else body.push(b.text)}
    if(!flush()&&hasHeading){const t=[...pendingHeaders,title].join('\n');if(result.length)result[result.length-1].text+='\n'+t;else result.push({title,text:t,level,continuation:false})}
    return result;
  }
  function plain(text,mode='auto',protectedLines=new Set()) {
    const lines=text.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').split('\n');
    const candidates=lines.map((t,i)=>{const c=protectedLines.has(i)?null:candidate(t);return c?{...c,index:i}:null}).filter(Boolean);
    const accepted=new Set(candidates.filter(c=>c.strong).map(c=>c.index));
    const weak=candidates.filter(c=>!c.strong);
    // Bare numbered lists are not chapters: require repeated, spaced titles with actual prose.
    if(weak.length>=3){for(let j=0;j<weak.length;j++){const c=weak[j],next=weak[j+1]?.index??lines.length;const body=lines.slice(c.index+1,next).join('\n').trim();if((c.index===0||!lines[c.index-1].trim())&&body.length>=60)accepted.add(c.index)}}
    // Suppress TOC-only heading runs, while retaining the original TOC as front matter.
    const titleKey=t=>normalize(t).replace(/[.·…]{2,}\s*\d+$/,'').trim();
    const lastTitleIndex=new Map(candidates.map(c=>[titleKey(c.title),c.index]));
    let run=[];const finish=()=>{if(run.length>=3){for(const c of run)if(lastTitleIndex.get(titleKey(c.title))>c.index)accepted.delete(c.index)}run=[]};
    for(const c of candidates){if(run.length&&lines.slice(run[run.length-1].index+1,c.index).some(t=>t.trim()))finish();run.push(c)}finish();
    const byIndex=new Map(candidates.map(c=>[c.index,c]));
    return assemble(lines.map((t,i)=>accepted.has(i)?{text:t.trim(),heading:true,...byIndex.get(i)}:{text:t}),accepted.size?'正文 / 前言':'正文',mode,true);
  }
  // Re-imported files keep positions by text anchors; approximate only if no anchor survives.
  function remapPosition(oldChapters,newChapters,position) {
    const chapter=Math.max(0,Math.min(oldChapters.length-1,position.chapter||0)),ratio=Math.max(0,Math.min(1,position.ratio||0));
    const norm=s=>s.replace(/\s/g,'');const old=norm(oldChapters[chapter].text),next=newChapters.map(c=>norm(c.text));
    const index=Math.min(Math.max(0,old.length-24),Math.floor(old.length*ratio));const needle=old.slice(index,index+48);
    if(needle.length>=8){let match=null;for(let i=0;i<next.length;i++){const at=next[i].indexOf(needle);if(at>=0){if(match||next[i].indexOf(needle,at+1)>=0){match=null;break}match={chapter:i,ratio:Math.min(1,at/Math.max(1,next[i].length)),approximate:false}}}if(match)return match}
    const oldLengths=oldChapters.map(c=>norm(c.text).length),total=oldLengths.reduce((a,b)=>a+b,0);
    const progress=(oldLengths.slice(0,chapter).reduce((a,b)=>a+b,0)+(oldLengths[chapter]||0)*ratio)/Math.max(1,total);let offset=progress*next.reduce((sum,t)=>sum+t.length,0);
    for(let i=0;i<next.length;i++){if(offset<=next[i].length||i===next.length-1)return {chapter:i,ratio:Math.min(1,offset/Math.max(1,next[i].length)),approximate:true};offset-=next[i].length}
    return {chapter:0,ratio:0,approximate:true};
  }
  return {candidate,threshold,splitLong,assemble,plain,remapPosition};
})();
