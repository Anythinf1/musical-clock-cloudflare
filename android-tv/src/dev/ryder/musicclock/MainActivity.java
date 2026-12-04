package dev.ryder.musicclock;
import android.app.Activity;
import android.os.Bundle;
import android.os.Build;
import android.graphics.Color;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import java.net.HttpURLConnection;
import java.net.URL;
import java.io.ByteArrayInputStream;
import java.io.InputStream;
import java.util.HashMap;
import java.util.Map;

/** Full-screen, local-only WebView host for filming the clock on Android TV. */
public final class MainActivity extends Activity {
  private WebView clock;
  // The HTTPS origin identifies this installed app to embedded media providers.
  // Only this app's own GET resources are served through the local ADB tunnel.
  private static final String APP_HOST="dev.ryder.musicclock";
  private WebResourceResponse localResource(WebResourceRequest request){
    if(!APP_HOST.equals(request.getUrl().getHost()))return null;
    try{
      if(!"GET".equals(request.getMethod()))throw new IllegalArgumentException("GET required");
      String path=request.getUrl().getEncodedPath();
      String query=request.getUrl().getEncodedQuery();
      HttpURLConnection connection=(HttpURLConnection)new URL("http://127.0.0.1:3000"+path+(query==null?"":"?"+query)).openConnection();
      connection.setConnectTimeout(10000);connection.setReadTimeout(20000);
      int status=connection.getResponseCode();String content=connection.getContentType();
      String mime=content==null?"application/octet-stream":content.split(";")[0];
      Map<String,String> headers=new HashMap<>();
      for(Map.Entry<String,java.util.List<String>> entry:connection.getHeaderFields().entrySet()){
        String key=entry.getKey();
        if(key!=null&&!key.equalsIgnoreCase("Transfer-Encoding")&&!key.equalsIgnoreCase("Connection"))headers.put(key,String.join(", ",entry.getValue()));
      }
      InputStream body=status>=400?connection.getErrorStream():connection.getInputStream();
      return new WebResourceResponse(mime,"UTF-8",status,connection.getResponseMessage(),headers,body==null?new ByteArrayInputStream(new byte[0]):body);
    }catch(Exception error){
      return new WebResourceResponse("text/plain","UTF-8",503,"Local clock unavailable",new HashMap<String,String>(),new ByteArrayInputStream("Keep the Mac clock server and TV debugging connection running.".getBytes(java.nio.charset.StandardCharsets.UTF_8)));
    }
  }
  private void immersive(){
    getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_FULLSCREEN|View.SYSTEM_UI_FLAG_HIDE_NAVIGATION|View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY|View.SYSTEM_UI_FLAG_LAYOUT_STABLE|View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN|View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
    if(Build.VERSION.SDK_INT>=30){
      getWindow().setDecorFitsSystemWindows(false);
      WindowInsetsController controller=getWindow().getInsetsController();
      if(controller!=null){controller.hide(WindowInsets.Type.systemBars());controller.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);}
    }
  }
  @Override public void onCreate(Bundle saved){
    super.onCreate(saved);getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON|WindowManager.LayoutParams.FLAG_FULLSCREEN);
    clock=new WebView(this);clock.setBackgroundColor(Color.BLACK);
    clock.getSettings().setJavaScriptEnabled(true);clock.getSettings().setDomStorageEnabled(true);
    clock.getSettings().setMediaPlaybackRequiresUserGesture(false);
    clock.setWebViewClient(new WebViewClient(){@Override public WebResourceResponse shouldInterceptRequest(WebView view,WebResourceRequest request){return localResource(request);}});clock.setWebChromeClient(new WebChromeClient());
    WebView.setWebContentsDebuggingEnabled(true);
    setContentView(clock);immersive();clock.loadUrl("https://"+APP_HOST+"/tv");
  }
  @Override public void onWindowFocusChanged(boolean focused){super.onWindowFocusChanged(focused);if(focused)immersive();}
  @Override protected void onDestroy(){if(clock!=null)clock.destroy();super.onDestroy();}
}
