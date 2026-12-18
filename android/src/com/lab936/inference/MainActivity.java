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
import android.content.SharedPreferences;
import android.content.Intent;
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
import java.util.regex.Pattern;
import javax.net.ssl.HttpsURLConnection;
import javax.crypto.*;
import javax.crypto.spec.GCMParameterSpec;

public class MainActivity extends Activity {
 private static final String API="https://api.936laboratory.com";
 private static final Pattern KEY_PATTERN=Pattern.compile("[A-Za-z0-9._-]{8,512}");
 private static final int MAX_MESSAGES=80,MAX_CONTENT=16000,MAX_REQUEST=128000,MAX_INPUT=8192,MAX_HISTORY=2097152,MAX_BODY=2097152,CACHE_MS=30000;
 private WebView web;private SharedPreferences prefs;private final ExecutorService worker=Executors.newSingleThreadExecutor();
 private String apiKey="";private boolean keyLoaded=false;private boolean busy=false;
 private JSONArray modelsCache=null;private long modelsAt=0;
 private JSONArray downloadsCache=null;private long downloadsAt=0;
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
   worker.execute(()->{
    String id="";JSONObject result=new JSONObject();
    try{
     JSONObject message=new JSONObject(raw);id=message.optString("id");if(!id.matches("[0-9]{1,12}"))return;JSONObject payload=message.optJSONObject("payload");Object value=invoke(message.optString("action"),payload==null?new JSONObject():payload);result.put("ok",true).put("data",value);
    }catch(Exception e){
     try{
      String code=e instanceof UserError?((UserError)e).code:"E_UPSTREAM";
      String message=e instanceof UserError?e.getMessage():"暂时无法完成，请检查网络后重试。";
      result.put("ok",false).put("code",code).put("message",message);
     }catch(Exception ignored){}
    }
    final String js="window.__lab936Receive("+JSONObject.quote(id)+","+result.toString()+")";
    runOnUiThread(()->web.evaluateJavascript(js,null));
   });
  }
 }
 private static class UserError extends Exception {
  final String code;
  UserError(String code,String message){super(message);this.code=code;}
 }
 private SecretKey key()throws Exception{
  KeyStore store=KeyStore.getInstance("AndroidKeyStore");store.load(null);String alias="936-inference-vault-v2";
  if(!store.containsAlias(alias)){KeyGenerator gen=KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES,"AndroidKeyStore");gen.init(new KeyGenParameterSpec.Builder(alias,KeyProperties.PURPOSE_ENCRYPT|KeyProperties.PURPOSE_DECRYPT).setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build());gen.generateKey();}
  return (SecretKey)store.getKey(alias,null);
 }
 private void put(String name,String value)throws Exception{Cipher c=Cipher.getInstance("AES/GCM/NoPadding");c.init(Cipher.ENCRYPT_MODE,key());String encoded=Base64.encodeToString(c.getIV(),Base64.NO_WRAP)+"."+Base64.encodeToString(c.doFinal(value.getBytes(StandardCharsets.UTF_8)),Base64.NO_WRAP);if(!prefs.edit().putString(name,encoded).commit())throw new UserError("E_STORE","无法保存数据，请重试。");}
 private String get(String name)throws Exception{String encoded=prefs.getString(name,null);if(encoded==null)return null;try{String[] p=encoded.split("\\.",2);Cipher c=Cipher.getInstance("AES/GCM/NoPadding");c.init(Cipher.DECRYPT_MODE,key(),new GCMParameterSpec(128,Base64.decode(p[0],Base64.DEFAULT)));return new String(c.doFinal(Base64.decode(p[1],Base64.DEFAULT)),StandardCharsets.UTF_8);}catch(Exception e){prefs.edit().remove(name).apply();return null;}}
 private void loadKey(){
  if(keyLoaded)return;keyLoaded=true;
  String saved=null;try{saved=get("session");}catch(Exception e){saved=null;}
  if(saved==null||saved.isEmpty())return;
  try{
   JSONObject j=new JSONObject(saved);String key=j.optString("key","").trim();
   if(KEY_PATTERN.matcher(key).matches())apiKey=key;else prefs.edit().remove("session").commit();
  }catch(Exception e){prefs.edit().remove("session").commit();}
 }
 private static class Reply {int status;JSONObject data;Reply(int s,JSONObject d){status=s;data=d;}}
 private Reply request(String origin,String path,String method,JSONObject body,String credential)throws Exception{
  if(!API.equals(origin))throw new UserError("E_UNSUPPORTED","请求无效。");
  HttpsURLConnection conn=null;
  try{
   conn=(HttpsURLConnection)new URL(origin+path).openConnection();conn.setInstanceFollowRedirects(false);conn.setConnectTimeout(15000);conn.setReadTimeout(120000);conn.setRequestMethod(method);conn.setRequestProperty("Content-Type","application/json");
   if(credential!=null&&!credential.isEmpty())conn.setRequestProperty("Authorization","Bearer "+credential);
   if(body!=null){conn.setDoOutput(true);byte[] raw=body.toString().getBytes(StandardCharsets.UTF_8);try(OutputStream out=conn.getOutputStream()){out.write(raw);}}
   int status=conn.getResponseCode();InputStream input=status<400?conn.getInputStream():conn.getErrorStream();
   if(input==null)return new Reply(status,new JSONObject());
   ByteArrayOutputStream bytes=new ByteArrayOutputStream();
   try(InputStream in=input){byte[] buf=new byte[4096];int count;while((count=in.read(buf))!=-1){if(bytes.size()+count>MAX_BODY)throw new UserError("E_RESPONSE_TOO_LONG","响应过长，请稍后重试。");bytes.write(buf,0,count);}}
   JSONObject data;try{data=new JSONObject(bytes.toString("UTF-8"));}catch(Exception ignored){data=new JSONObject();}
   return new Reply(status,data);
  }catch(UserError e){throw e;}catch(Exception e){throw new UserError("E_NETWORK","网络不可用，请检查网络连接后重试。");}
  finally{if(conn!=null)conn.disconnect();}
 }
 private static JSONArray readModels(JSONObject data)throws Exception{
  JSONArray out=new JSONArray();JSONArray list=data==null?null:data.optJSONArray("data");
  if(list==null)return out;
  for(int i=0;i<list.length();i++){
   JSONObject raw=list.optJSONObject(i);if(raw==null)continue;String id=raw.optString("id","").trim();if(id.isEmpty())continue;
   boolean embedding="embedding".equals(raw.optString("type",""));
   JSONObject model=new JSONObject().put("id",id).put("name",raw.optString("name",id)).put("type",embedding?"embedding":"chat");
   if(embedding){int dimensions=raw.optInt("dimensions",0);if(dimensions>0)model.put("dimensions",dimensions);}
   String version=raw.optString("version","").trim();if(!version.isEmpty())model.put("version",version);
   String desc=raw.optString("desc","");if(!desc.isEmpty())model.put("desc",desc);
   out.put(model);
  }
  return out;
 }
 private static JSONArray readDownloads(JSONObject data)throws Exception{
  JSONArray out=new JSONArray();JSONArray list=data==null?null:data.optJSONArray("data");
  if(list==null)return out;
  for(int i=0;i<list.length();i++){
   JSONObject raw=list.optJSONObject(i);if(raw==null)continue;
   String model=raw.optString("model","").trim(),id=raw.optString("id","").trim();
   if(id.isEmpty())id=model.isEmpty()?"":"local:"+model;
   if(id.isEmpty())continue;
   String name=raw.optString("name","");if(name.isEmpty())name=model.isEmpty()?id:model;
   out.put(new JSONObject().put("id",id).put("model",model).put("name",name).put("file",raw.optString("file","")).put("size",raw.optLong("size",0)).put("url",raw.optString("url","")).put("template",raw.optString("template","")).put("quantization",raw.optString("quantization","")).put("min_memory_gb",raw.optInt("min_memory_gb",0)).put("min_cores",raw.optInt("min_cores",0)));
  }
  return out;
 }
 private JSONArray fetchModels(boolean force)throws Exception{
  if(apiKey.isEmpty())throw new UserError("E_KEY_MISSING","请先填写 API Key。");
  if(!force&&modelsCache!=null&&System.currentTimeMillis()-modelsAt<CACHE_MS)return modelsCache;
  Reply r=request(API,"/v1/models","GET",null,apiKey);
  if(r.status==401)throw new UserError("E_KEY_INVALID","API Key 无效，请检查后重试。");
  if(r.status==429)throw new UserError("E_RATE_LIMITED","请求过多，请稍后再试。");
  if(r.status!=200)throw new UserError("E_UPSTREAM","暂时无法载入模型列表，请稍后重试。");
  modelsCache=readModels(r.data);modelsAt=System.currentTimeMillis();
  return modelsCache;
 }
 private JSONArray fetchDownloads(boolean force)throws Exception{
  if(!force&&downloadsCache!=null&&System.currentTimeMillis()-downloadsAt<CACHE_MS)return downloadsCache;
  Reply r=request(API,"/v1/downloads","GET",null,null);
  if(r.status!=200)throw new UserError("E_UPSTREAM","暂时无法载入本地权重列表，请稍后重试。");
  downloadsCache=readDownloads(r.data);downloadsAt=System.currentTimeMillis();
  return downloadsCache;
 }
 private static boolean hasModel(JSONArray list,String id,String type){
  for(int i=0;i<list.length();i++){JSONObject model=list.optJSONObject(i);if(model!=null&&id.equals(model.optString("id"))&&type.equals(model.optString("type")))return true;}
  return false;
 }
 private static JSONObject resolveModel(JSONArray list,String id){
  if(list==null||id==null||id.isEmpty())return null;
  for(int i=0;i<list.length();i++){JSONObject model=list.optJSONObject(i);if(model!=null&&id.equals(model.optString("id","")))return model;}
  for(int i=0;i<list.length();i++){
   JSONObject model=list.optJSONObject(i);if(model==null||!"embedding".equals(model.optString("type")))continue;
   String version=model.optString("version","");
   if(!version.isEmpty()&&id.equals(model.optString("id","")+"-"+version))return model;
  }
  return null;
 }
 private static void validateMessages(JSONArray messages)throws Exception{
  if(messages==null)throw new UserError("E_TOO_LONG","对话内容无效。");
  if(messages.length()>MAX_MESSAGES)throw new UserError("E_TOO_LONG","请缩短对话后重试。");
  for(int i=0;i<messages.length();i++){
   JSONObject message=messages.optJSONObject(i);if(message==null)throw new UserError("E_TOO_LONG","对话内容无效。");
   String role=message.optString("role","");if(!(role.equals("user")||role.equals("assistant")||role.equals("system")))throw new UserError("E_TOO_LONG","对话内容无效。");
   Object content=message.opt("content");if(!(content instanceof String)||((String)content).length()>MAX_CONTENT)throw new UserError("E_TOO_LONG","对话内容过长，请缩短后重试。");
  }
  if(messages.toString().length()>MAX_REQUEST)throw new UserError("E_TOO_LONG","请缩短对话后重试。");
 }
 private JSONObject historyLoad()throws Exception{
  JSONObject out=new JSONObject().put("chats",new JSONArray()).put("currentId",JSONObject.NULL);
  String raw=null;try{raw=get("history");}catch(Exception e){raw=null;}
  if(raw==null||raw.isEmpty())return out;
  try{
   JSONObject saved=new JSONObject(raw);JSONArray chats=saved.optJSONArray("chats");
   if(chats!=null)out.put("chats",chats);
   if(!saved.isNull("currentId"))out.put("currentId",saved.getString("currentId"));
   return out;
  }catch(Exception e){prefs.edit().remove("history").commit();return out;}
 }
 private JSONObject historySave(JSONObject p)throws Exception{
  JSONArray chats=p.optJSONArray("chats");if(chats==null)throw new UserError("E_UNSUPPORTED","对话记录格式无效。");
  Object rawId=p.opt("currentId");String currentId=(rawId==null||rawId==JSONObject.NULL)?null:String.valueOf(rawId);
  String raw=new JSONObject().put("chats",chats).put("currentId",currentId==null?JSONObject.NULL:currentId).toString();
  if(raw.length()>MAX_HISTORY)throw new UserError("E_TOO_LONG","对话记录过长。");
  put("history",raw);
  return new JSONObject().put("ok",true);
 }
 private void openExternal(final String uri,final String message)throws Exception{
  final CountDownLatch done=new CountDownLatch(1);final boolean[] ok={false};
  runOnUiThread(()->{try{startActivity(new Intent(Intent.ACTION_VIEW,Uri.parse(uri)));ok[0]=true;}catch(Exception ignored){}finally{done.countDown();}});
  done.await(5,TimeUnit.SECONDS);
  if(!ok[0])throw new UserError("E_UPSTREAM",message);
 }
 private Object invoke(String action,JSONObject p)throws Exception{
  if(action.equals("status")){loadKey();return new JSONObject().put("hasKey",!apiKey.isEmpty()).put("persistent",true);}
  if(action.equals("keySave")){
   String key=p.optString("key","").trim();
   if(!KEY_PATTERN.matcher(key).matches())throw new UserError("E_KEY_INVALID","API Key 无效，请检查后重试。");
   Reply r=request(API,"/v1/models","GET",null,key);
   if(r.status==401)throw new UserError("E_KEY_INVALID","API Key 无效，请检查后重试。");
   if(r.status==429)throw new UserError("E_RATE_LIMITED","请求过多，请稍后再试。");
   if(r.status!=200)throw new UserError("E_UPSTREAM","暂时无法校验 API Key，请稍后重试。");
   JSONArray models=readModels(r.data);
   apiKey=key;keyLoaded=true;
   try{put("session",new JSONObject().put("key",key).toString());}catch(Exception e){apiKey="";throw e;}
   modelsCache=models;modelsAt=System.currentTimeMillis();
   return new JSONObject().put("ok",true).put("models",models);
  }
  if(action.equals("keyClear")){apiKey="";keyLoaded=true;modelsCache=null;modelsAt=0;prefs.edit().remove("session").commit();return new JSONObject().put("ok",true);}
  if(action.equals("models"))return new JSONObject().put("models",fetchModels(false));
  if(action.equals("downloads"))return new JSONObject().put("models",fetchDownloads(false));
  if(action.equals("deviceInfo")){
   ActivityManager am=(ActivityManager)getSystemService(ACTIVITY_SERVICE);ActivityManager.MemoryInfo mi=new ActivityManager.MemoryInfo();if(am!=null)am.getMemoryInfo(mi);
   return new JSONObject().put("platform","android").put("memory",am==null?0:Math.round(mi.totalMem/1073741824.0*10)/10.0).put("cores",Runtime.getRuntime().availableProcessors());
  }
  if(action.equals("localModels")){
   JSONArray list=fetchDownloads(false),result=new JSONArray();
   for(int i=0;i<list.length();i++){
    JSONObject item=list.optJSONObject(i);if(item==null)continue;
    result.put(new JSONObject().put("id",item.optString("id","")).put("name",item.optString("name","")).put("downloaded",false).put("downloading",false).put("progress",0).put("size",item.optLong("size",0)).put("error",""));
   }
   return new JSONObject().put("models",result);
  }
  if(action.equals("localDownload")){
   String id=p.optString("id","").trim();
   if(id.isEmpty())throw new UserError("E_UNSUPPORTED","不支持的模型。");
   JSONArray list=fetchDownloads(false);JSONObject entry=null;
   for(int i=0;i<list.length();i++){JSONObject item=list.optJSONObject(i);if(item!=null&&id.equals(item.optString("id",""))){entry=item;break;}}
   if(entry==null)throw new UserError("E_UNSUPPORTED","不支持的模型。");
   String url=entry.optString("url","");
   Uri uri;try{uri=Uri.parse(url);}catch(Exception e){throw new UserError("E_UPSTREAM","下载地址无效，请稍后重试。");}
   String host=uri.getHost();
   if(!"https".equals(uri.getScheme())||host==null||!(host.equals("download.936laboratory.com")||host.equals("api.936laboratory.com"))||uri.getUserInfo()!=null||(uri.getPort()!=-1&&uri.getPort()!=443))throw new UserError("E_UPSTREAM","下载地址无效，请稍后重试。");
   openExternal(url,"无法打开浏览器，请安装浏览器后重试。");
   return new JSONObject().put("opened",true);
  }
  if(action.equals("chatLocal"))throw new UserError("E_LOCAL_UNAVAILABLE","本地推理当前仅在 Windows 与 Linux 客户端提供。");
  if(action.equals("chat")){
   if(busy)throw new UserError("E_BUSY","请等待当前回复完成。");
   if(apiKey.isEmpty())throw new UserError("E_KEY_MISSING","请先填写 API Key。");
   String model=p.optString("model","").trim();
   if(model.isEmpty())throw new UserError("E_MODEL_UNKNOWN","模型不存在。");
   JSONArray messages=p.optJSONArray("messages");validateMessages(messages);
   if(!hasModel(fetchModels(false),model,"chat"))throw new UserError("E_MODEL_UNKNOWN","模型不存在。");
   busy=true;
   try{
    Reply r=request(API,"/v1/chat/completions","POST",new JSONObject().put("model",model).put("messages",messages).put("stream",false).put("max_tokens",200),apiKey);
    if(r.status==401)throw new UserError("E_KEY_INVALID","API Key 无效，请重新填写。");
    if(r.status==429)throw new UserError("E_RATE_LIMITED","请求过多，请稍后再试。");
    if(r.status==413)throw new UserError("E_TOO_LONG","对话过长，请缩短后重试。");
    if(r.status!=200)throw new UserError("E_UPSTREAM","暂时无法回复，请稍后重试。");
    return r.data;
   }finally{busy=false;}
  }
  if(action.equals("embedding")){
   if(apiKey.isEmpty())throw new UserError("E_KEY_MISSING","请先填写 API Key。");
   String model=p.optString("model","").trim();
   if(model.isEmpty())throw new UserError("E_MODEL_UNKNOWN","模型不存在。");
   String input=p.optString("input","");
   if(input.trim().isEmpty())throw new UserError("E_TOO_LONG","请输入需要向量化的文本。");
   if(input.length()>MAX_INPUT)throw new UserError("E_TOO_LONG","文本过长，请缩短后重试。");
   JSONObject target=resolveModel(fetchModels(false),model);
   if(target==null||!"embedding".equals(target.optString("type")))throw new UserError("E_MODEL_UNKNOWN","模型不存在。");
   Reply r=request(API,"/v1/embeddings","POST",new JSONObject().put("model",model).put("input",input).put("encoding_format","float"),apiKey);
   if(r.status==401)throw new UserError("E_KEY_INVALID","API Key 无效，请重新填写。");
   if(r.status==404)throw new UserError("E_MODEL_UNKNOWN","模型不存在。");
   if(r.status==429)throw new UserError("E_RATE_LIMITED","请求过多，请稍后再试。");
   if(r.status!=200)throw new UserError("E_UPSTREAM","暂时无法生成向量，请稍后重试。");
   JSONArray rows=r.data.optJSONArray("data");JSONObject row=rows!=null&&rows.length()>0?rows.optJSONObject(0):null;JSONArray vector=row==null?null:row.optJSONArray("embedding");
   if(vector==null||vector.length()==0)throw new UserError("E_UPSTREAM","向量结果异常，请稍后重试。");
   for(int i=0;i<vector.length();i++){if(!(vector.opt(i) instanceof Number))throw new UserError("E_UPSTREAM","向量结果异常，请稍后重试。");}
   String echoed=r.data.optString("model",model);if(echoed.isEmpty())echoed=model;
   return new JSONObject().put("model",echoed).put("dimensions",vector.length()).put("embedding",vector);
  }
  if(action.equals("historyLoad"))return historyLoad();
  if(action.equals("historySave"))return historySave(p);
  throw new UserError("E_UNSUPPORTED","不支持此操作。");
 }
 @Override protected void onDestroy(){worker.shutdownNow();if(web!=null){web.removeJavascriptInterface("Lab936Android");web.destroy();}super.onDestroy();}
}
