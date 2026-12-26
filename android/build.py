#!/usr/bin/env python3
"""Build a self-contained, signed APK with official Android SDK tools and JDK 17."""
import argparse, hashlib, os, shutil, subprocess, zipfile
from pathlib import Path
p=argparse.ArgumentParser()
p.add_argument('--sdk',type=Path,required=True,help='SDK root containing platforms/android-35 and build-tools/35.0.0, or extracted official ZIP folders')
p.add_argument('--web',type=Path)
p.add_argument('--keystore',type=Path,required=True)
p.add_argument('--password-file',type=Path,required=True)
p.add_argument('--out',type=Path,required=True)
a=p.parse_args();root=Path(__file__).resolve().parent
web=(a.web or (root/'web' if (root/'web').exists() else root.parent/'dist')).resolve()
sdk=a.sdk.resolve();platform=next(sdk.rglob('android.jar'));exe='.exe' if os.name=='nt' else '';tools=next(sdk.rglob('aapt2'+exe)).parent
build=root/'build';shutil.rmtree(build,ignore_errors=True);build.mkdir()
assets=build/'assets';shutil.copytree(web,assets/'www')
# Native APK has its own stable local origin and doesn't use a service worker.
app=assets/'www/app.js';s=app.read_text(encoding='utf-8');s=s.replace("if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{})",'')
s=s.replace('v2.7.1 · Web APP','v2.7.1 · Android').replace('当前浏览器','本应用').replace('此浏览器','本应用').replace('本版不提供在线书源或云端同步','本版内置离线资源，不提供在线书源或云端同步')
app.write_text(s,encoding='utf-8')
index=assets/'www/index.html';s=index.read_text(encoding='utf-8').replace('<script src="app.js"></script>','<script src="app.js"></script><script src="native-bridge.js"></script>');index.write_text(s,encoding='utf-8')
shutil.copy2(root/'assets/native-bridge.js',assets/'www/native-bridge.js')
classes=build/'classes';classes.mkdir();dex=build/'dex';dex.mkdir()
env=dict(os.environ)
def run(args):subprocess.run([str(v) for v in args],check=True,env=env)
run(['java','com.sun.tools.javac.Main','--release','8','-classpath',platform,'-encoding','UTF-8','-d',classes,*root.glob('src/**/*.java')])
run(['java','-cp',tools/'lib/d8.jar','com.android.tools.r8.D8','--release','--min-api','26','--lib',platform,'--output',dex,*classes.rglob('*.class')])
if os.name=='nt' and (tools/'aapt.exe').exists():
 run([tools/'aapt.exe','package','-f','-M',root/'AndroidManifest.xml','-S',root/'res','-A',assets,'-I',platform,'-F',build/'unsigned.apk'])
else:
 run([tools/('aapt2'+exe),'compile','--dir',root/'res','-o',build/'resources.zip'])
 run([tools/('aapt2'+exe),'link','-I',platform,'--manifest',root/'AndroidManifest.xml','-A',assets,'--min-sdk-version','26','--target-sdk-version','35','-o',build/'unsigned.apk',build/'resources.zip'])
with zipfile.ZipFile(build/'unsigned.apk','a',zipfile.ZIP_DEFLATED) as z:
 for f in dex.glob('*.dex'):z.write(f,f.name)
run([tools/('zipalign'+exe),'-f','4',build/'unsigned.apk',build/'aligned.apk'])
a.out.parent.mkdir(parents=True,exist_ok=True)
env['MOYE_KEYSTORE_PASS']=a.password_file.read_text(encoding='utf-8').strip()
run(['java','-jar',tools/'lib/apksigner.jar','sign','--ks',a.keystore,'--ks-key-alias','moye','--ks-pass','env:MOYE_KEYSTORE_PASS','--key-pass','env:MOYE_KEYSTORE_PASS','--v1-signing-enabled','false','--v2-signing-enabled','true','--v3-signing-enabled','true','--out',a.out,build/'aligned.apk'])
del env['MOYE_KEYSTORE_PASS']
run(['java','-jar',tools/'lib/apksigner.jar','verify','--verbose','--print-certs',a.out])
run([tools/('zipalign'+exe),'-c','4',a.out])
print('APK:',a.out.resolve());print('SHA256:',hashlib.sha256(a.out.read_bytes()).hexdigest())
