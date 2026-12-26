'use strict';
// Native picker writes the same portable JSON format as the web edition.
if(window.MoyeAndroid){
  window.exportBackup=function(){
    if(!window.moyeNativeToken){toast('正在准备备份，请稍后重试');return}
    try{MoyeAndroid.saveBackup(window.moyeNativeToken,JSON.stringify({format:'moye-v1',exportedAt:new Date().toISOString(),books,prefs}))}
    catch{toast('无法生成备份，请检查可用空间')}
  };
}
