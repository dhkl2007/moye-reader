package cn.moye.reader;

import android.app.Activity;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.speech.tts.Voice;
import android.webkit.WebView;
import java.util.Locale;
import java.util.Set;
import org.json.JSONObject;

/** One short utterance at a time. Only installed, non-network voices are eligible. */
final class Narrator {
    private final Activity owner;
    private final WebView page;
    private TextToSpeech engine;
    private String id, text;
    private boolean ready, closed;
    private float rate;
    Narrator(Activity activity, WebView view) { owner=activity; page=view; }
    void stop() { id=null; text=null; if(engine!=null) engine.stop(); }
    void close() { closed=true; stop(); if(engine!=null) engine.shutdown(); engine=null; }
    private void result(String key, boolean ok) {
        owner.runOnUiThread(() -> {
            if(closed || key==null || !key.equals(id)) return;
            id=null; text=null;
            page.evaluateJavascript("window.moyeSpoken && window.moyeSpoken("+JSONObject.quote(key)+","+ok+")",null);
        });
    }
    void speak(String key,String body,float speed) {
        if(closed || body==null || body.length()>1500 || key==null || key.length()>64) return;
        id=key; text=body; rate=Math.max(.5f,Math.min(2f,speed));
        if(ready){play();return;}
        if(engine!=null)return;
        try {
            engine=new TextToSpeech(owner, status -> page.post(() -> {
                if(closed)return;
                if(status!=TextToSpeech.SUCCESS){failInit();return;}
                engine.setOnUtteranceProgressListener(new UtteranceProgressListener(){
                    @Override public void onStart(String key){}
                    @Override public void onDone(String key){result(key,true);}
                    @Override public void onError(String key){result(key,false);}
                });
                ready=true;play();
            }));
        } catch(RuntimeException ex) {failInit();}
    }
    private void failInit(){
        if(engine!=null)engine.shutdown();
        ready=false;engine=null;result(id,false);
    }
    private void play() {
        if(id==null)return;
        try {
            Set<Voice> voices=engine.getVoices();
            Voice best=null; int high=-1;
            for(Voice v:voices){
                if(v.isNetworkConnectionRequired() || (v.getFeatures()!=null && v.getFeatures().contains(TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED)))continue;
                Locale l=v.getLocale();
                if(!"zh".equals(l.getLanguage()) && !"cmn".equals(l.getLanguage()))continue;
                int score=v.getQuality()+("CN".equals(l.getCountry())?1000:0);
                if(score>high){best=v;high=score;}
            }
            if(best==null || engine.setVoice(best)!=TextToSpeech.SUCCESS || engine.setSpeechRate(rate)!=TextToSpeech.SUCCESS ||
                engine.speak(text,TextToSpeech.QUEUE_FLUSH,null,id)!=TextToSpeech.SUCCESS) result(id,false);
        } catch(RuntimeException ex){result(id,false);}
    }
}

