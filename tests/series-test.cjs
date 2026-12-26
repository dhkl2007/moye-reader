'use strict';
const assert=require('node:assert/strict');
require('../dist/series.js');
const {suggest,analyze}=MoyeSeries;
for(const [stem,works] of Object.entries({
 '三体':['三体','三体Ⅱ：黑暗森林','三体3 死神永生','《三体》第一部','三体（下册）'],
 '诡秘之主':['诡秘之主 第1卷 小丑','诡秘之主 第二卷','诡秘之主·番外','诡秘之主（校对版）'],
 '斗罗大陆':['斗罗大陆','斗罗大陆2绝世唐门','斗罗大陆 III'],
 '一江春水':['一江春水（上）','一江春水 卷二','一江春水 外传','一江春水【全本】'],
 'Winter':['Winter Vol. 1','Winter book II']
})){
 for(const title of works)assert.equal(analyze(title).stem,stem,title);
 const books=works.map((title,id)=>({id,title}));assert.equal(suggest(books,[])[0].items.length,works.length);
}
const batch=Object.freeze([{id:'a',title:'春山探秘 上',groupId:'one'},{id:'b',title:'春山探秘 下'},{id:'c',title:'另一座山'},{id:'d',title:'春山探秘 番外',sample:true}].map(Object.freeze));
const groups=[{name:'我的珍藏',id:'one'}];
assert.equal(suggest(batch,groups)[0].target,'one');
assert.deepEqual(suggest(batch,groups)[0].items.map(b=>b.id),['b']);
assert.equal(suggest([{title:'云水漫游东海'},{title:'云水漫游西山'}],[]).length,1);
assert.equal(suggest([{title:'我的人生'},{title:'我的旅行'},{title:'小说1'},{title:'小说2'}],[]).length,0);
assert.equal(suggest([{title:'夜航1',groupId:'one'},{title:'夜航2',groupId:'two'},{title:'夜航3'}],[...groups,{id:'two',name:'另一个'}]).length,0);
console.log('PASS series, fuzzy matching, ambiguous groups, sample exclusions and immutability');

