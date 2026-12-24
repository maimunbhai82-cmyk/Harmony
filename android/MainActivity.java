package app.harmony.local;

import android.app.Activity;
import android.os.Bundle;
import android.content.Intent;
import android.net.Uri;
import android.webkit.*;
import java.io.IOException;
import java.util.ArrayList;

public class MainActivity extends Activity {
    private WebView web;
    private ValueCallback<Uri[]> picker;
    private static final String HOME = "https://appassets.androidplatform.net/";

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        web = new WebView(this);
        web.setBackgroundColor(0xff0e0e15);
        web.setOnApplyWindowInsetsListener((v,i) -> {
            v.setPadding(i.getSystemWindowInsetLeft(),i.getSystemWindowInsetTop(),
                         i.getSystemWindowInsetRight(),i.getSystemWindowInsetBottom());
            return i;
        });
        setContentView(web);
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        web.setWebViewClient(new WebViewClient(){
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest req) {
                Uri target=req.getUrl();
                if(req.isForMainFrame() && "https".equals(target.getScheme()) && ("audius.co".equals(target.getHost()) || "music.apple.com".equals(target.getHost()) || "itunes.apple.com".equals(target.getHost()))){
                    try { startActivity(new Intent(Intent.ACTION_VIEW,target)); }
                    catch(android.content.ActivityNotFoundException e){ android.widget.Toast.makeText(MainActivity.this,"Install a browser to open this link",android.widget.Toast.LENGTH_SHORT).show(); }
                    return true;
                }
                return !target.toString().startsWith(HOME);
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView v,WebResourceRequest req){
                String url=req.getUrl().toString();
                if(!req.isForMainFrame() && "https".equals(req.getUrl().getScheme()) && req.getUrl().getHost()!=null && ("itunes.apple.com".equals(req.getUrl().getHost()) || req.getUrl().getHost().endsWith(".mzstatic.com")))return null;
                if(url.startsWith("https://commons.wikimedia.org/w/api.php?") || url.startsWith("https://upload.wikimedia.org/wikipedia/commons/"))return null;
                if(url.startsWith("https://api.audius.co/v1/tracks/search?") || url.startsWith("https://api.audius.co/v1/tracks/trending?"))return null;
                if(url.startsWith(HOME)){
                    String file=req.getUrl().getLastPathSegment();
                    if(file==null) file="index.html";
                    if(file.matches("[a-z]+\\.(html|css|js)")) try {
                        String type=file.endsWith("js")?"application/javascript":file.endsWith("css")?"text/css":"text/html";
                        return new WebResourceResponse(type,"UTF-8",getAssets().open(file));
                    } catch(IOException ignored){}
                }
                if(!req.isForMainFrame() && "https".equals(req.getUrl().getScheme())
                    && req.getUrl().getPath()!=null && req.getUrl().getPath().startsWith("/music/"))return null;
                return new WebResourceResponse("text/plain","UTF-8",null);
            }
        });
        web.setWebChromeClient(new WebChromeClient(){
            @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams params){
                if(picker!=null)picker.onReceiveValue(null);
                picker=cb;
                Intent i=new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                    .setType("*/*").putExtra(Intent.EXTRA_ALLOW_MULTIPLE,true)
                    .putExtra(Intent.EXTRA_MIME_TYPES,new String[]{"audio/*","text/plain","application/octet-stream","application/x-subrip"});
                try { startActivityForResult(i,7); }
                catch(android.content.ActivityNotFoundException e){cb.onReceiveValue(null);picker=null;}
                return true;
            }
        });
        web.loadUrl(HOME);
    }
    @Override protected void onActivityResult(int code,int result,Intent data){
        super.onActivityResult(code,result,data);
        if(code!=7||picker==null)return;
        ArrayList<Uri> files=new ArrayList<>();
        if(result==RESULT_OK&&data!=null){
            if(data.getClipData()!=null){
                for(int i=0;i<data.getClipData().getItemCount();i++)
                    files.add(data.getClipData().getItemAt(i).getUri());
            }else if(data.getData()!=null)files.add(data.getData());
        }
        files.removeIf(u->u==null||!"content".equals(u.getScheme()));
        picker.onReceiveValue(files.isEmpty()?null:files.toArray(new Uri[0]));
        picker=null;
    }
    @Override public void onBackPressed(){
        web.evaluateJavascript("if(modal.open){modal.close()}else if(page!=='Home'){go('Home')}else{false}",s->{
            if("false".equals(s))moveTaskToBack(true);
        });
    }
    @Override protected void onDestroy(){web.destroy();super.onDestroy();}
}

