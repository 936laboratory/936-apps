package com.lab936.inference;

import android.app.Activity;
import android.app.ActivityManager;
import android.os.Bundle;
import android.os.Build;
import android.view.View;
import android.view.WindowInsets;
import android.webkit.WebView;
import android.webkit.WebSettings;
import android.webkit.WebViewClient;
import android.webkit.WebResourceRequest;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceResponse;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.graphics.Color;
import android.util.Base64;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import org.json.JSONObject;
import org.json.JSONArray;
import java.io.*;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.*;
import java.util.concurrent.*;
import javax.net.ssl.HttpsURLConnection;
import javax.crypto.*;
import javax.crypto.spec.GCMParameterSpec;

public class MainActivity extends Activity {
 private static final String ACCOUNTS="https://accounts.936laboratory.com",API="https://api.936laboratory.com";
 private WebView web;private SharedPreferences prefs;private final ExecutorService worker=Executors.newSingleThreadExecutor();
 private String token="",mode="",device="",verifier="";private JSONObject profile=null;private long expires=0;
 @Override public void onCreate(Bundle saved){
  super.onCreate(saved);prefs=getSharedPreferences("936-vault-v2",MODE_PRIVATE);
  getWindow().setStatusBarColor(Color.WHITE);getWindow().setNavigationBarColor(Color.WHITE);
  getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | (Build.VERSION.SDK_INT>=26?View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR:0));
  web=new WebView(this);web.setBackgroundColor(Color.WHITE);setContentView(web);
  if(Build.VERSION.SDK_INT>=30)web.setOnApplyWindowInsetsListener((v,insets)->{android.graphics.Insets bars=insets.getInsets(WindowInsets.Type.systemBars());v.setPadding(bars.left,bars.top,bars.right,bars.bottom);return insets;});
  WebSettings s=web.getSettings();s.setJavaScriptEnabled(true);s.setDomStorageEnabled(true);s.setAllowFileAccess(true);s.setAllowContentAccess(false);s.setAllowFileAccessFromFileURLs(false);s.setAllowUniversalAccessFromFileURLs(false);s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);s.setSupportMultipleWindows(false);
  web.addJavascriptInterface(new Bridge(),"Lab936Android");
  web.setWebViewClient(new WebViewClient(){
   @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest request){return !request.getUrl().toString().startsWith("file:///android_asset/www/");}
   @Override public WebResourceResponse shouldInterceptRequest(WebView v,WebResourceRequest request){String u=request.getUrl().toString();if(u.startsWith("https:")||u.startsWith("http:"))return new WebResourceResponse("text/plain","UTF-8",new ByteArrayInputStream(new byte[0]));return null;}
  });web.loadUrl("file:///android_asset/www/index.html");
 }
 private class Bridge {
  @JavascriptInterface public void postMessage(final String raw){
   if(raw==null||raw.length()>2200000)return;
   worker.execute(()->{String id="";JSONObject result=new JSONObject();try{JSONObject message=new JSONObject(raw);id=message.optString("id");if(!id.matches("[0-9]{1,12}"))return;JSONObject payload=message.optJSONObject("payload");Object value=invoke(message.optString("action"),payload==null?new JSONObject():payload);result.put("ok",true).put("data",value);}catch(Exception e){try{result.put("ok",false).put("message",e instanceof UserError?e.getMessage():"暂时无法完成，请检查网络后重试。");}catch(Exception ignored){}}final String js="window.__lab936Receive("+JSONObject.quote(id)+","+result.toString()+")";runOnUiThread(()->web.evaluateJavascript(js,null));});
  }
 }
 private static class UserError extends Exception {UserError(String s){super(s);}}
 private static String b64(byte[] bytes){return Base64.encodeToString(bytes,Base64.URL_SAFE|Base64.NO_WRAP|Base64.NO_PADDING);}
 private static String random(){byte[] b=new byte[32];new SecureRandom().nextBytes(b);return b64(b);}
 private static String sha(String value)throws Exception{byte[] b=MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8));StringBuilder out=new StringBuilder();for(byte x:b)out.append(String.format("%02x",x&255));return out.toString();}
 private SecretKey key()throws Exception{
  KeyStore store=KeyStore.getInstance("AndroidKeyStore");store.load(null);String alias="936-inference-vault-v2";
  if(!store.containsAlias(alias)){KeyGenerator gen=KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES,"AndroidKeyStore");gen.init(new KeyGenParameterSpec.Builder(alias,KeyProperties.PURPOSE_ENCRYPT|KeyProperties.PURPOSE_DECRYPT).setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build());gen.generateKey();}
  return (SecretKey)store.getKey(alias,null);
 }
 private void put(String name,String value)throws Exception{Cipher c=Cipher.getInstance("AES/GCM/NoPadding");c.init(Cipher.ENCRYPT_MODE,key());String encoded=Base64.encodeToString(c.getIV(),Base64.NO_WRAP)+"."+Base64.encodeToString(c.doFinal(value.getBytes(StandardCharsets.UTF_8)),Base64.NO_WRAP);if(!prefs.edit().putString(name,encoded).commit())throw new UserError("暂时无法保存登录，请重试。");}
 private String get(String name)throws Exception{String encoded=prefs.getString(name,null);if(encoded==null)return null;try{String[] p=encoded.split("\\.",2);Cipher c=Cipher.getInstance("AES/GCM/NoPadding");c.init(Cipher.DECRYPT_MODE,key(),new GCMParameterSpec(128,Base64.decode(p[0],Base64.DEFAULT)));return new String(c.doFinal(Base64.decode(p[1],Base64.DEFAULT)),StandardCharsets.UTF_8);}catch(Exception e){prefs.edit().remove(name).apply();return null;}}
 private void save()throws Exception{put("session",new JSONObject().put("token",token).put("mode",mode).toString());}
 private static class Reply {int status;JSONObject data;Reply(int s,JSONObject d){status=s;data=d;}}
 private Reply request(String origin,String path,String method,JSONObject body,String credential)throws Exception{
  if(!(origin.equals(API)||origin.equals(ACCOUNTS)))throw new UserError("请求无效。");
  HttpsURLConnection conn=(HttpsURLConnection)new URL(origin+path).openConnection();conn.setInstanceFollowRedirects(false);conn.setConnectTimeout(15000);conn.setReadTimeout(120000);conn.setRequestMethod(method);conn.setRequestProperty("Content-Type","application/json");
  if(credential!=null&&!credential.isEmpty())conn.setRequestProperty("Authorization","Bearer "+credential);
  try{if(body!=null){conn.setDoOutput(true);byte[] raw=body.toString().getBytes(StandardCharsets.UTF_8);try(OutputStream out=conn.getOutputStream()){out.write(raw);}}
   int status=conn.getResponseCode();InputStream input=status<400?conn.getInputStream():conn.getErrorStream();if(input==null)throw new UserError("服务暂时不可用。");ByteArrayOutputStream bytes=new ByteArrayOutputStream();try(InputStream in=input){byte[] buf=new byte[4096];int count;while((count=in.read(buf))!=-1){if(bytes.size()+count>2097152)throw new UserError("响应过长，请缩短对话后重试。");bytes.write(buf,0,count);}}
   return new Reply(status,new JSONObject(bytes.toString("UTF-8")));
  }finally{conn.disconnect();}
 }
 private JSONObject logged()throws Exception{return new JSONObject().put("loggedIn",true).put("persistent",true).put("user",new JSONObject().put("username",profile.getString("username")).put("retainData",profile.optBoolean("retainData",false)));}
 private void refresh()throws Exception{Reply r=request(API,"/v1/account","GET",null,token);if(r.status!=200)throw new UserError("登录已失效，请重新登录。");profile=r.data;}
 private void openAuthorization(String uri)throws Exception{
  Uri u=Uri.parse(uri);if(!ACCOUNTS.equals(u.getScheme()+"://"+u.getHost())||!"/auth".equals(u.getPath())||u.getQueryParameter("request")==null||!u.getQueryParameter("request").matches("[A-Za-z0-9_-]{43}"))throw new UserError("授权地址无效。");
  openExternal(uri,"无法打开浏览器，请安装浏览器后重试。");
 }
 private void openExternal(final String uri,String message)throws Exception{
  final CountDownLatch done=new CountDownLatch(1);final boolean[] ok={false};runOnUiThread(()->{try{startActivity(new Intent(Intent.ACTION_VIEW,Uri.parse(uri)));ok[0]=true;}catch(Exception ignored){}finally{done.countDown();}});done.await(5,TimeUnit.SECONDS);if(!ok[0])throw new UserError(message);
 }
 private Object invoke(String action,JSONObject p)throws Exception{
  if(action.equals("status")){
   if(token.isEmpty()){String saved=get("session");if(saved!=null){JSONObject j=new JSONObject(saved);if("account".equals(j.optString("mode"))){token=j.optString("token");mode=j.optString("mode");}else{prefs.edit().remove("session").commit();}}}
   if(token.isEmpty())return new JSONObject().put("loggedIn",false);
   try{refresh();return logged();}catch(Exception e){return new JSONObject().put("loggedIn",false).put("message","请检查网络连接，或重新登录。");}
  }
  if(action.equals("deviceInfo")){
   ActivityManager am=(ActivityManager)getSystemService(ACTIVITY_SERVICE);ActivityManager.MemoryInfo mi=new ActivityManager.MemoryInfo();if(am!=null)am.getMemoryInfo(mi);
   return new JSONObject().put("platform","android").put("memory",am==null?0:Math.round(mi.totalMem/1073741824.0*10)/10.0).put("cores",Runtime.getRuntime().availableProcessors());
  }
  if(action.equals("localModels")){
   JSONArray models=new JSONArray();
   models.put(new JSONObject().put("id","local:936-0.1").put("downloaded",false).put("downloading",false).put("progress",0).put("size",91230560));
   models.put(new JSONObject().put("id","local:936-0.5").put("downloaded",false).put("downloading",false).put("progress",0).put("size",397807520));
   return new JSONObject().put("models",models);
  }
  if(action.equals("localDownload")){
   String id=p.optString("id"),url=null;
   if(id.equals("local:936-0.1"))url="https://download.936laboratory.com/models/936-0.1-Final/936-0.1-Final-Q4_K_M.gguf";
   else if(id.equals("local:936-0.5"))url="https://download.936laboratory.com/models/936-0.5-series/936-0.5-exp-3-Q4_K_M.gguf";
   if(url==null)throw new UserError("不支持的模型。");
   openExternal(url,"无法打开浏览器，请安装浏览器后重试。");return new JSONObject().put("opened",true);
  }
  if(action.equals("chatLocal"))throw new UserError("本地推理当前仅在 Windows 与 Linux 客户端提供。");
  if(action.equals("accountStart")){
   verifier=random();String challenge=b64(MessageDigest.getInstance("SHA-256").digest(verifier.getBytes(StandardCharsets.UTF_8)));
   Reply r=request(ACCOUNTS,"/api/client-auth/start","POST",new JSONObject().put("client_id","936-inference-service").put("code_challenge_method","S256").put("code_challenge",challenge),null);
   if(r.status!=200)throw new UserError("暂时无法开始登录。");device=r.data.getString("device_code");expires=System.currentTimeMillis()+r.data.getLong("expires_in")*1000;String uri=r.data.getString("verification_uri");openAuthorization(uri);return new JSONObject().put("verification_uri",uri);
  }
  if(action.equals("accountPoll")){
   if(device.isEmpty()||System.currentTimeMillis()>expires)throw new UserError("授权已过期，请重新登录。");
   Reply r=request(ACCOUNTS,"/api/client-auth/poll","POST",new JSONObject().put("device_code",device).put("code_verifier",verifier),null);
   if(r.status==202||r.status==429)return new JSONObject().put("pending",true);
   if(r.status!=200)throw new UserError("授权未完成，请重新登录。");token=r.data.getString("access_token");profile=r.data.getJSONObject("user");mode="account";device="";verifier="";save();return logged();
  }
  if(action.equals("logout")){
   if(mode.equals("account")&&!token.isEmpty()){Reply r=request(ACCOUNTS,"/api/client-auth/revoke","POST",new JSONObject(),token);if(r.status!=200)throw new UserError("暂时无法退出，请稍后重试。");}
   token="";profile=null;device="";prefs.edit().remove("session").commit();return new JSONObject().put("ok",true);
  }
  if(token.isEmpty()||profile==null)throw new UserError("请先登录。");
  if(action.equals("models")){Reply r=request(API,"/v1/models","GET",null,token);if(r.status!=200)throw new UserError("暂时无法载入模型。");JSONArray result=new JSONArray(),all=r.data.optJSONArray("data");if(all!=null)for(int i=0;i<all.length();i++){String id=all.getJSONObject(i).optString("id");if(id.equals("936-0.1")||id.equals("936-0.5"))result.put(new JSONObject().put("id",id).put("name",id).put("desc",""));}return new JSONObject().put("models",result);}
  String history="history-"+sha(profile.getString("username"));
  if(action.equals("historyLoad")){boolean retain=profile.optBoolean("retainData",false);if(!retain)prefs.edit().remove(history).commit();String value=retain?get(history):null;return(value==null?new JSONObject().put("chats",new JSONArray()).put("currentId",JSONObject.NULL):new JSONObject(value)).put("retainData",retain);}
  if(action.equals("historySave")){if(profile.optBoolean("retainData",false)){String value=p.toString();if(value.length()>2097152)throw new UserError("对话记录过长。");put(history,value);}return new JSONObject().put("ok",true);}
  if(action.equals("chat")){
   String model=p.optString("model");JSONArray messages=p.optJSONArray("messages");if(!(model.equals("936-0.1")||model.equals("936-0.5"))||messages==null||messages.length()>80||p.toString().length()>128000)throw new UserError("请缩短对话后重试。");
   for(int i=0;i<messages.length();i++){JSONObject m=messages.getJSONObject(i);String role=m.optString("role");if(!(role.equals("user")||role.equals("assistant")||role.equals("system"))||!(m.get("content") instanceof String)||m.getString("content").length()>16000)throw new UserError("对话内容无效。");}
   Reply r=request(API,"/v1/chat/completions","POST",new JSONObject().put("model",model).put("messages",messages).put("stream",false).put("max_tokens",200),token);if(r.status!=200)throw new UserError(r.status==401?"登录已失效，请重新登录。":"暂时无法回复，请稍后重试。");return r.data;
  }
  throw new UserError("不支持此操作。");
 }
 @Override protected void onDestroy(){worker.shutdownNow();if(web!=null){web.removeJavascriptInterface("Lab936Android");web.destroy();}super.onDestroy();}
}
