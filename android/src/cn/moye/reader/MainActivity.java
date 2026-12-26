package cn.moye.reader;

import android.app.Activity;
import android.content.ClipData;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.WindowInsets;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;
import java.io.ByteArrayInputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.HashMap;
import java.util.Locale;
import java.util.UUID;
import org.json.JSONObject;

public final class MainActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private static final String START = "https://" + HOST + "/assets/index.html";
    private static final int PICK_FILES = 41, SAVE_BACKUP = 42;
    private WebView webView;
    private Narrator narrator;
    private ValueCallback<Uri[]> fileCallback;
    private byte[] pendingBackup;
    private final String bridgeToken = UUID.randomUUID().toString();

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.rgb(247, 248, 244));
        webView = new WebView(this);
        narrator=new Narrator(this,webView);
        webView.setBackgroundColor(Color.rgb(247, 248, 244));
        root.addView(webView, new FrameLayout.LayoutParams(-1, -1));
        root.setOnApplyWindowInsetsListener((v, insets) -> {
            int l, t, r, b;
            if (Build.VERSION.SDK_INT >= 30) {
                android.graphics.Insets bars = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                l=bars.left; t=bars.top; r=bars.right; b=bars.bottom;
            } else {
                l=insets.getSystemWindowInsetLeft(); t=insets.getSystemWindowInsetTop(); r=insets.getSystemWindowInsetRight(); b=insets.getSystemWindowInsetBottom();
            }
            v.setPadding(l, t, r, b); return insets;
        });
        setContentView(root);
        root.requestApplyInsets();
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(true);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setJavaScriptCanOpenWindowsAutomatically(false);
        settings.setSupportMultipleWindows(false);
        settings.setMediaPlaybackRequiresUserGesture(true);
        settings.setTextZoom(100);
        // No INTERNET or storage permission: app content and book data stay local.
        webView.addJavascriptInterface(new BackupBridge(), "MoyeAndroid");
        webView.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if ("https".equals(uri.getScheme()) && HOST.equals(uri.getHost()) && uri.getPath()!=null && uri.getPath().startsWith("/assets/")) {
                    String path = uri.getPath().substring(8);
                    if (path.contains("..") || path.contains("\\")) return errorResponse();
                    try {
                        InputStream stream = getAssets().open("www/" + path);
                        HashMap<String,String> headers = new HashMap<>();
                        headers.put("Cache-Control", "no-store");
                        headers.put("X-Content-Type-Options", "nosniff");
                        return new WebResourceResponse(mime(path), "UTF-8", 200, "OK", headers, stream);
                    } catch (Exception e) { return errorResponse(); }
                }
                return errorResponse();
            }
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                String scheme = request.getUrl().getScheme();
                if ("blob".equals(scheme) || "about".equals(scheme)) return false;
                if (HOST.equals(request.getUrl().getHost()) && "https".equals(scheme)) return false;
                if (request.isForMainFrame() && ("https".equals(scheme) || "http".equals(scheme))) {
                    try { startActivity(new Intent(Intent.ACTION_VIEW, request.getUrl())); } catch (Exception e) { message("无法打开外部链接"); }
                }
                return true;
            }
            @Override public void onPageFinished(WebView view, String url) {
                if (START.equals(url)) view.evaluateJavascript("window.moyeNativeToken="+JSONObject.quote(bridgeToken)+";", null);
            }
        });
        webView.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (fileCallback != null) fileCallback.onReceiveValue(null);
                fileCallback = callback;
                Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                boolean imageOnly = params.getAcceptTypes() != null && params.getAcceptTypes().length == 1 && "image/*".equals(params.getAcceptTypes()[0]);
                intent.setType(imageOnly ? "image/*" : "*/*");
                intent.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, params.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE);
                intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                try { startActivityForResult(Intent.createChooser(intent, imageOnly ? "选择封面或背景图片" : "选择书籍、字体或备份文件"), PICK_FILES); }
                catch (Exception e) { fileCallback.onReceiveValue(null); fileCallback=null; message("未找到文件选择器"); }
                return true;
            }
        });
        webView.loadUrl(START);
    }

    private static String mime(String name) {
        name=name.toLowerCase(Locale.ROOT);
        if(name.endsWith(".html"))return "text/html";
        if(name.endsWith(".js"))return "text/javascript";
        if(name.endsWith(".css"))return "text/css";
        if(name.endsWith(".svg"))return "image/svg+xml";
        if(name.endsWith(".json") || name.endsWith(".webmanifest"))return "application/json";
        if(name.endsWith(".md"))return "text/plain";
        return "application/octet-stream";
    }
    private static WebResourceResponse errorResponse() {
        return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found", new HashMap<>(), new ByteArrayInputStream(new byte[0]));
    }
    private void message(String text) { runOnUiThread(() -> Toast.makeText(this,text,Toast.LENGTH_LONG).show()); }

    public final class BackupBridge {
        @JavascriptInterface public void readingDisplay(String token,boolean full,int brightness) {
            if(!bridgeToken.equals(token))return;
            runOnUiThread(()->{
                if(isFinishing()||isDestroyed())return;
                android.view.WindowManager.LayoutParams lp=getWindow().getAttributes();
                float level=brightness<=0?-1f:Math.max(0.04f,Math.min(1f,brightness/100f));
                if(lp.screenBrightness!=level){lp.screenBrightness=level;getWindow().setAttributes(lp);}
                if(android.os.Build.VERSION.SDK_INT>=30){
                    android.view.WindowInsetsController controller=getWindow().getInsetsController();
                    if(controller!=null){
                        if(full){controller.setSystemBarsBehavior(android.view.WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);controller.hide(WindowInsets.Type.systemBars());}
                        else controller.show(WindowInsets.Type.systemBars());
                    }
                }else getWindow().getDecorView().setSystemUiVisibility(full?View.SYSTEM_UI_FLAG_FULLSCREEN|View.SYSTEM_UI_FLAG_HIDE_NAVIGATION|View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY:View.SYSTEM_UI_FLAG_VISIBLE);
            });
        }
        @JavascriptInterface public void speak(String token,String id,String body,float rate) {
            if(bridgeToken.equals(token))runOnUiThread(() -> narrator.speak(id,body,rate));
        }
        @JavascriptInterface public void silence(String token) {
            if(bridgeToken.equals(token))runOnUiThread(() -> narrator.stop());
        }
        @JavascriptInterface public void exportLocal(String token,String name,String data) {
            if(!bridgeToken.equals(token)||name==null||data==null||data.length()>100*1024*1024)return;
            String ext=name.substring(name.lastIndexOf('.')+1);
            String mime;
            switch(ext){
                case "txt":mime="text/plain";break;
                case "md":mime="text/markdown";break;
                case "json":mime="application/json";break;
                case "png":case "webp":case "gif":case "avif":case "jpg":mime="image/"+(ext.equals("jpg")?"jpeg":ext);break;
                default:return;
            }
            try{
                byte[] bytes=mime.startsWith("image/")?android.util.Base64.decode(data,0):data.getBytes(StandardCharsets.UTF_8);
                if(bytes.length>100*1024*1024){message("文件超过 100 MiB");return;}
                saveLocal(name.replace('/','_').replace((char)92,'_'),mime,bytes);
            }catch(IllegalArgumentException e){message("无法保存文件");}
        }
        @JavascriptInterface public void saveBackup(String token, String json) {
            if(!bridgeToken.equals(token) || json==null)return;
            if(json.length()>100*1024*1024){message("备份过大，请选择仅导出进度");return;}
            boolean progressOnly=json.startsWith("{\"format\":\"moye-progress-v2\"");
            byte[] bytes=json.getBytes(StandardCharsets.UTF_8);
            if(bytes.length>100*1024*1024){message("备份超过 100 MB，请选择仅导出进度");return;}
            saveLocal((progressOnly?"墨页进度-":"墨页书架备份-")+new SimpleDateFormat("yyyy-MM-dd",Locale.ROOT).format(new Date())+".json","application/json",bytes);
        }
        private void saveLocal(String name,String mime,byte[] bytes){
            runOnUiThread(() -> {
                if(pendingBackup!=null){message("请先完成当前文件保存");return;}
                pendingBackup=bytes;
                Intent intent=new Intent(Intent.ACTION_CREATE_DOCUMENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                intent.setType(mime);
                intent.putExtra(Intent.EXTRA_TITLE,name);
                try {startActivityForResult(intent,SAVE_BACKUP);}catch(Exception e){pendingBackup=null;message("无法打开备份保存位置");}
            });
        }
    }
    @Override protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request,result,data);
        if(request==PICK_FILES && fileCallback!=null) {
            ArrayList<Uri> uris=new ArrayList<>();
            if(result==RESULT_OK && data!=null) {
                ClipData clips=data.getClipData();
                if(clips!=null)for(int i=0;i<clips.getItemCount();i++)uris.add(clips.getItemAt(i).getUri());
                else if(data.getData()!=null)uris.add(data.getData());
            }
            fileCallback.onReceiveValue(uris.isEmpty()?null:uris.toArray(new Uri[0]));fileCallback=null;
        }
        if(request==SAVE_BACKUP) {
            byte[] bytes=pendingBackup;pendingBackup=null;
            if(result==RESULT_OK && data!=null && data.getData()!=null && bytes!=null) {
                Uri destination=data.getData();
                new Thread(() -> {
                    try(OutputStream stream=getContentResolver().openOutputStream(destination,"w")) {
                        if(stream==null)throw new java.io.IOException();stream.write(bytes);stream.flush();message("文件已保存");
                    } catch(Exception e){message("保存失败，请检查所选位置的可用空间");}
                },"moye-backup").start();
            }
        }
    }
    @Override public void onBackPressed() {
        webView.evaluateJavascript("(()=>{if(window.moyeVolumeBack?.())return 'handled';const d=document.querySelector('#dialog');if(d&&d.open){d.close();return 'handled'}const r=document.querySelector('#reader');if(r&&!r.hidden){closeReader();return 'handled'}if(typeof view!=='undefined'&&view!=='shelf'){view='shelf';render();return 'handled'}if(typeof currentFolder==='function'&&view==='shelf'&&currentFolder()){enterFolder('');return 'handled'}return 'exit'})()", result -> {if("\"exit\"".equals(result))finish();});
    }
    @Override protected void onPause(){narrator.stop();webView.evaluateJavascript("window.moyePause26?.();window.stopVoice?.();if(typeof saveProgress==='function')saveProgress();",null);webView.onPause();super.onPause();}
    @Override protected void onResume(){super.onResume();if(webView!=null){webView.onResume();webView.evaluateJavascript("window.moyeResume26?.()",null);}}
    @Override protected void onDestroy(){narrator.close();if(fileCallback!=null)fileCallback.onReceiveValue(null);webView.removeJavascriptInterface("MoyeAndroid");webView.destroy();super.onDestroy();}
}
