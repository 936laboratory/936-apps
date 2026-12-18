/* ============================================================
   936 laboratory 客户端多语言（1.3.0）
   zh-Hans / zh-Hant / en / ja，四份字典键集完全一致。
   启动时按系统语言自动选择，不提供手动切换入口。
   ============================================================ */
(function () {
  'use strict';

  var DICT = {
    'zh-Hans': {
      'gate.title': '登录',
      'gate.continueApi': '使用 936 laboratory API 继续',
      'gate.localDownload': '在本地下载权重',
      'gate.keyPh': '粘贴你的 API Key',
      'gate.submit': '继续',
      'gate.noteLead': '注意，我们不会对 API 进行收费，之所以使用 API Key 鉴权，是因为让 936 laboratory 的算力遭到合理利用。如果你没有 API Key，',
      'gate.createLink': '可在这里直接创建',
      'gate.noteTail': '。',
      'gate.verifying': '正在校验 API Key…',
      'gate.back': '返回',
      'drawer.listAria': '对话列表',
      'drawer.historyAria': '历史对话',
      'drawer.searchAria': '搜索对话',
      'drawer.closeAria': '关闭',
      'drawer.pinned': '置顶',
      'drawer.recent': '最近',
      'drawer.today': '今天',
      'drawer.yesterday': '昨天',
      'drawer.earlier': '更早',
      'drawer.empty': '暂无对话',
      'drawer.noMatch': '没有匹配的对话',
      'drawer.searchPh': '搜索对话',
      'drawer.newChat': '新对话',
      'drawer.apiName': '936 laboratory API',
      'drawer.connected': '已连接',
      'drawer.disconnected': '未连接',
      'drawer.clearKey': '清除 API Key',
      'drawer.clearKeyConfirm': '再次点击即可清除已保存的 API Key，清除后需要重新输入才能使用 936 laboratory API models。',
      'drawer.versionTitle': 'chat 前端版本',
      'drawer.pin': '置顶',
      'drawer.unpin': '取消置顶',
      'drawer.delete': '删除对话',
      'chat.emptyTitle': '与 936 对话',
      'chat.inputPh': '询问 936',
      'chat.replying': '936 回复中…',
      'chat.newChatAria': '新对话',
      'chat.brandAria': '切换模型',
      'chat.jumpAria': '滚到底部',
      'chat.addAria': '添加',
      'chat.micAria': '语音输入',
      'chat.sendAria': '发送',
      'chat.selectModel': '选择模型',
      'chat.copy': '复制',
      'chat.copied': '已复制',
      'chat.copyFail': '复制失败',
      'chat.speak': '朗读',
      'chat.regenerate': '重新生成',
      'chat.genFail': '生成失败',
      'chat.genFailDetail': '生成失败：{message}',
      'chat.emptyReply': '（空回复）',
      'chat.emptyMessage': '消息为空。',
      'chat.chooseModelFirst': '请先选择模型',
      'chat.needKey': '请先保存 936 laboratory API Key',
      'chat.apiGroup': '936 laboratory API models',
      'chat.keyRequired': '需要 API Key',
      'chat.rateLimited': '请求过多，请稍后再试',
      'chat.attachmentUnsupported': '当前对话暂不支持附件上传',
      'chat.voiceUnavailable': '语音输入不可用，请键入',
      'chat.serviceUnavailable': '服务暂时不可用，请稍后重试',
      'chat.responseInvalid': '响应异常（{status}）',
      'chat.noRetain': '此会话不保存对话，刷新或关闭页面后无法恢复',
      'chat.embeddingDims': '{dims} 维',
      'local.title': '在本地下载权重',
      'local.leadDesktop': '选择 936 模型下载。下载完成后可直接在本地对话。',
      'local.leadOther': '选择 936 模型下载。Android 与网页端下载的权重可在桌面客户端使用。',
      'local.download': '下载权重',
      'local.use': '使用此模型',
      'local.downloaded': '已下载',
      'local.downloading': '下载中 {percent}%',
      'local.desc': '{quantization} 权重',
      'local.meta': '{size}，需 {memory} GB 内存，{cores} 核',
      'local.insufficient': '此设备无法进行推理，可使用 936 laboratory API 来使用我们的模型',
      'local.noteDesktop': '下载完成后，可在模型菜单中选择对应的本地模型直接对话。',
      'local.noteOther': '本地推理目前由 Windows 与 Linux 客户端提供。Android 与网页端可下载权重，或保存 API Key 后使用 936 laboratory API models。',
      'local.openedBrowser': '已在浏览器中打开权重下载。',
      'local.downloadFail': '下载未开始，请稍后重试。',
      'local.unsupported': '不支持的模型。',
      'local.loadFail': '暂时无法载入权重清单，请稍后重试。',
      'local.closeAria': '关闭',
      'web.localUnavailable': '本地推理当前仅在 Windows 与 Linux 客户端提供。',
      'error.E_NETWORK': '网络不可用，请检查网络后重试。',
      'error.E_KEY_INVALID': 'API Key 无效，请检查后重新输入。',
      'error.E_KEY_MISSING': '未填写 API Key。',
      'error.E_RATE_LIMITED': '请求过多，请稍后再试。',
      'error.E_TOO_LONG': '对话过长，请开始新对话。',
      'error.E_MODEL_UNKNOWN': '模型不存在。',
      'error.E_UPSTREAM': '上游服务暂时不可用，请稍后重试。',
      'error.E_RESPONSE_TOO_LONG': '响应过长，请缩短输入后重试。',
      'error.E_BUSY': '正在回复中，请稍后再试。',
      'error.E_UNSUPPORTED': '不支持此操作。',
      'error.E_STORE': '本地存储失败。',
      'error.E_NO_LOCAL_WEIGHTS': '尚未下载本地权重。',
      'error.E_LOCAL_UNAVAILABLE': '本机不支持本地推理。',
      'error.E_LOCAL_START': '本地推理启动失败。',
      'error.E_LOCAL_TIMEOUT': '本地推理超时。'
    },
    'zh-Hant': {
      'gate.title': '登入',
      'gate.continueApi': '使用 936 laboratory API 繼續',
      'gate.localDownload': '在本地下載權重',
      'gate.keyPh': '貼上你的 API Key',
      'gate.submit': '繼續',
      'gate.noteLead': '注意，我們不會對 API 進行收費，之所以使用 API Key 驗證，是因為讓 936 laboratory 的算力遭到合理利用。如果你沒有 API Key，',
      'gate.createLink': '可在此直接建立',
      'gate.noteTail': '。',
      'gate.verifying': '正在驗證 API Key…',
      'gate.back': '返回',
      'drawer.listAria': '對話列表',
      'drawer.historyAria': '歷史對話',
      'drawer.searchAria': '搜尋對話',
      'drawer.closeAria': '關閉',
      'drawer.pinned': '置頂',
      'drawer.recent': '最近',
      'drawer.today': '今天',
      'drawer.yesterday': '昨天',
      'drawer.earlier': '更早',
      'drawer.empty': '暫無對話',
      'drawer.noMatch': '沒有符合的對話',
      'drawer.searchPh': '搜尋對話',
      'drawer.newChat': '新對話',
      'drawer.apiName': '936 laboratory API',
      'drawer.connected': '已連線',
      'drawer.disconnected': '未連線',
      'drawer.clearKey': '清除 API Key',
      'drawer.clearKeyConfirm': '再次點擊即可清除已儲存的 API Key，清除後需要重新輸入才能使用 936 laboratory API models。',
      'drawer.versionTitle': 'chat 前端版本',
      'drawer.pin': '置頂',
      'drawer.unpin': '取消置頂',
      'drawer.delete': '刪除對話',
      'chat.emptyTitle': '與 936 對話',
      'chat.inputPh': '詢問 936',
      'chat.replying': '936 回覆中…',
      'chat.newChatAria': '新對話',
      'chat.brandAria': '切換模型',
      'chat.jumpAria': '捲動到底部',
      'chat.addAria': '新增',
      'chat.micAria': '語音輸入',
      'chat.sendAria': '傳送',
      'chat.selectModel': '選擇模型',
      'chat.copy': '複製',
      'chat.copied': '已複製',
      'chat.copyFail': '複製失敗',
      'chat.speak': '朗讀',
      'chat.regenerate': '重新生成',
      'chat.genFail': '生成失敗',
      'chat.genFailDetail': '生成失敗：{message}',
      'chat.emptyReply': '（空回覆）',
      'chat.emptyMessage': '訊息為空。',
      'chat.chooseModelFirst': '請先選擇模型',
      'chat.needKey': '請先儲存 936 laboratory API Key',
      'chat.apiGroup': '936 laboratory API models',
      'chat.keyRequired': '需要 API Key',
      'chat.rateLimited': '請求過多，請稍後再試',
      'chat.attachmentUnsupported': '目前對話暫不支援附件上傳',
      'chat.voiceUnavailable': '語音輸入不可用，請使用鍵盤輸入',
      'chat.serviceUnavailable': '服務暫時不可用，請稍後再試',
      'chat.responseInvalid': '回應異常（{status}）',
      'chat.noRetain': '此工作階段不儲存對話，重新整理或關閉頁面後無法恢復',
      'chat.embeddingDims': '{dims} 維',
      'local.title': '在本地下載權重',
      'local.leadDesktop': '選擇 936 模型下載。下載完成後可直接在本地對話。',
      'local.leadOther': '選擇 936 模型下載。Android 與網頁端下載的權重可在桌面用戶端使用。',
      'local.download': '下載權重',
      'local.use': '使用此模型',
      'local.downloaded': '已下載',
      'local.downloading': '下載中 {percent}%',
      'local.desc': '{quantization} 權重',
      'local.meta': '{size}，需 {memory} GB 記憶體，{cores} 核心',
      'local.insufficient': '此裝置無法進行推理，可使用 936 laboratory API 來使用我們的模型',
      'local.noteDesktop': '下載完成後，可在模型選單中選擇對應的本地模型直接對話。',
      'local.noteOther': '本地推理目前由 Windows 與 Linux 用戶端提供。Android 與網頁端可下載權重，或儲存 API Key 後使用 936 laboratory API models。',
      'local.openedBrowser': '已在瀏覽器中開啟權重下載。',
      'local.downloadFail': '下載未開始，請稍後再試。',
      'local.unsupported': '不支援的模型。',
      'local.loadFail': '暫時無法載入權重清單，請稍後再試。',
      'local.closeAria': '關閉',
      'web.localUnavailable': '本地推理目前僅在 Windows 與 Linux 用戶端提供。',
      'error.E_NETWORK': '網路不可用，請檢查網路後重試。',
      'error.E_KEY_INVALID': 'API Key 無效，請檢查後重新輸入。',
      'error.E_KEY_MISSING': '未填寫 API Key。',
      'error.E_RATE_LIMITED': '請求過多，請稍後再試。',
      'error.E_TOO_LONG': '對話過長，請開始新對話。',
      'error.E_MODEL_UNKNOWN': '模型不存在。',
      'error.E_UPSTREAM': '上游服務暫時不可用，請稍後再試。',
      'error.E_RESPONSE_TOO_LONG': '回應過長，請縮短輸入後重試。',
      'error.E_BUSY': '正在回覆中，請稍後再試。',
      'error.E_UNSUPPORTED': '不支援此操作。',
      'error.E_STORE': '本地儲存失敗。',
      'error.E_NO_LOCAL_WEIGHTS': '尚未下載本地權重。',
      'error.E_LOCAL_UNAVAILABLE': '本機不支援本地推理。',
      'error.E_LOCAL_START': '本地推理啟動失敗。',
      'error.E_LOCAL_TIMEOUT': '本地推理逾時。'
    },
    'en': {
      'gate.title': 'Sign in',
      'gate.continueApi': 'Continue with 936 laboratory API',
      'gate.localDownload': 'Download weights locally',
      'gate.keyPh': 'Paste your API key',
      'gate.submit': 'Continue',
      'gate.noteLead': 'Note: we do not charge for the API. API key authentication exists so that compute at 936 laboratory is used reasonably. If you do not have an API key, ',
      'gate.createLink': 'create one right here',
      'gate.noteTail': '.',
      'gate.verifying': 'Checking your API key…',
      'gate.back': 'Back',
      'drawer.listAria': 'Conversations',
      'drawer.historyAria': 'Chat history',
      'drawer.searchAria': 'Search conversations',
      'drawer.closeAria': 'Close',
      'drawer.pinned': 'Pinned',
      'drawer.recent': 'Recent',
      'drawer.today': 'Today',
      'drawer.yesterday': 'Yesterday',
      'drawer.earlier': 'Earlier',
      'drawer.empty': 'No conversations yet',
      'drawer.noMatch': 'No matching conversations',
      'drawer.searchPh': 'Search conversations',
      'drawer.newChat': 'New chat',
      'drawer.apiName': '936 laboratory API',
      'drawer.connected': 'Connected',
      'drawer.disconnected': 'Not connected',
      'drawer.clearKey': 'Clear API key',
      'drawer.clearKeyConfirm': 'Click again to clear the saved API key. You will need to enter it again to use 936 laboratory API models.',
      'drawer.versionTitle': 'chat frontend version',
      'drawer.pin': 'Pin',
      'drawer.unpin': 'Unpin',
      'drawer.delete': 'Delete conversation',
      'chat.emptyTitle': 'Chat with 936',
      'chat.inputPh': 'Ask 936',
      'chat.replying': '936 is replying…',
      'chat.newChatAria': 'New chat',
      'chat.brandAria': 'Switch model',
      'chat.jumpAria': 'Scroll to bottom',
      'chat.addAria': 'Add',
      'chat.micAria': 'Voice input',
      'chat.sendAria': 'Send',
      'chat.selectModel': 'Select model',
      'chat.copy': 'Copy',
      'chat.copied': 'Copied',
      'chat.copyFail': 'Copy failed',
      'chat.speak': 'Read aloud',
      'chat.regenerate': 'Regenerate',
      'chat.genFail': 'Generation failed',
      'chat.genFailDetail': 'Generation failed: {message}',
      'chat.emptyReply': '(empty reply)',
      'chat.emptyMessage': 'The message is empty.',
      'chat.chooseModelFirst': 'Select a model first',
      'chat.needKey': 'Save your 936 laboratory API key first',
      'chat.apiGroup': '936 laboratory API models',
      'chat.keyRequired': 'API key required',
      'chat.rateLimited': 'Too many requests, please try again later',
      'chat.attachmentUnsupported': 'Attachments are not supported in this conversation',
      'chat.voiceUnavailable': 'Voice input is unavailable, please type instead',
      'chat.serviceUnavailable': 'Service temporarily unavailable, please try again later',
      'chat.responseInvalid': 'Unexpected response ({status})',
      'chat.noRetain': 'This conversation is not saved and cannot be restored after a refresh or closing the page',
      'chat.embeddingDims': '{dims} dims',
      'local.title': 'Download weights locally',
      'local.leadDesktop': 'Choose a 936 model to download. Once downloaded you can chat with it locally.',
      'local.leadOther': 'Choose a 936 model to download. Weights downloaded on Android or the web can be used in the desktop client.',
      'local.download': 'Download weights',
      'local.use': 'Use this model',
      'local.downloaded': 'Downloaded',
      'local.downloading': 'Downloading {percent}%',
      'local.desc': '{quantization} weights',
      'local.meta': '{size}, needs {memory} GB memory and {cores} cores',
      'local.insufficient': 'This device cannot run inference. You can use 936 laboratory API to use our models.',
      'local.noteDesktop': 'After the download finishes, pick the matching local model in the model menu to chat.',
      'local.noteOther': 'Local inference is currently provided by the Windows and Linux clients. Android and the web can download weights, or save an API key to use 936 laboratory API models.',
      'local.openedBrowser': 'Opened the weights download in your browser.',
      'local.downloadFail': 'The download did not start, please try again later.',
      'local.unsupported': 'Unsupported model.',
      'local.loadFail': 'Could not load the weights list, please try again later.',
      'local.closeAria': 'Close',
      'web.localUnavailable': 'Local inference is currently available only in the Windows and Linux clients.',
      'error.E_NETWORK': 'Network unavailable, please check your connection and try again.',
      'error.E_KEY_INVALID': 'Invalid API key, please check it and try again.',
      'error.E_KEY_MISSING': 'API key not provided.',
      'error.E_RATE_LIMITED': 'Too many requests, please try again later.',
      'error.E_TOO_LONG': 'Conversation too long, please start a new chat.',
      'error.E_MODEL_UNKNOWN': 'Model not found.',
      'error.E_UPSTREAM': 'Upstream service unavailable, please try again later.',
      'error.E_RESPONSE_TOO_LONG': 'Response too long, please shorten your input and try again.',
      'error.E_BUSY': 'Already replying, please wait.',
      'error.E_UNSUPPORTED': 'Unsupported operation.',
      'error.E_STORE': 'Local storage failed.',
      'error.E_NO_LOCAL_WEIGHTS': 'Local weights are not downloaded yet.',
      'error.E_LOCAL_UNAVAILABLE': 'This device does not support local inference.',
      'error.E_LOCAL_START': 'Local inference failed to start.',
      'error.E_LOCAL_TIMEOUT': 'Local inference timed out.'
    },
    'ja': {
      'gate.title': 'サインイン',
      'gate.continueApi': '936 laboratory API で続行',
      'gate.localDownload': 'ローカルにウェイトをダウンロード',
      'gate.keyPh': 'API Key を貼り付け',
      'gate.submit': '続行',
      'gate.noteLead': 'ご注意: API の利用に料金はかかりません。API Key による認証は、936 laboratory の計算資源を適切に利用するためのものです。API Key をお持ちでない場合は、',
      'gate.createLink': 'ここから作成できます',
      'gate.noteTail': '。',
      'gate.verifying': 'API Key を確認しています…',
      'gate.back': '戻る',
      'drawer.listAria': '会話一覧',
      'drawer.historyAria': '会話履歴',
      'drawer.searchAria': '会話を検索',
      'drawer.closeAria': '閉じる',
      'drawer.pinned': 'ピン留め',
      'drawer.recent': '最近',
      'drawer.today': '今日',
      'drawer.yesterday': '昨日',
      'drawer.earlier': 'それ以前',
      'drawer.empty': '会話はまだありません',
      'drawer.noMatch': '一致する会話はありません',
      'drawer.searchPh': '会話を検索',
      'drawer.newChat': '新しい会話',
      'drawer.apiName': '936 laboratory API',
      'drawer.connected': '接続済み',
      'drawer.disconnected': '未接続',
      'drawer.clearKey': 'API Key を削除',
      'drawer.clearKeyConfirm': 'もう一度クリックすると保存済みの API Key を削除します。削除後は 936 laboratory API models を利用するために再入力が必要です。',
      'drawer.versionTitle': 'chat フロントエンドのバージョン',
      'drawer.pin': 'ピン留め',
      'drawer.unpin': 'ピン留めを解除',
      'drawer.delete': '会話を削除',
      'chat.emptyTitle': '936 と会話',
      'chat.inputPh': '936 に質問',
      'chat.replying': '936 が返信中…',
      'chat.newChatAria': '新しい会話',
      'chat.brandAria': 'モデルを切り替え',
      'chat.jumpAria': '一番下までスクロール',
      'chat.addAria': '追加',
      'chat.micAria': '音声入力',
      'chat.sendAria': '送信',
      'chat.selectModel': 'モデルを選択',
      'chat.copy': 'コピー',
      'chat.copied': 'コピーしました',
      'chat.copyFail': 'コピーに失敗しました',
      'chat.speak': '読み上げ',
      'chat.regenerate': '再生成',
      'chat.genFail': '生成に失敗しました',
      'chat.genFailDetail': '生成に失敗しました: {message}',
      'chat.emptyReply': '（空の返信）',
      'chat.emptyMessage': 'メッセージが空です。',
      'chat.chooseModelFirst': '先にモデルを選択してください',
      'chat.needKey': '先に 936 laboratory API Key を保存してください',
      'chat.apiGroup': '936 laboratory API models',
      'chat.keyRequired': 'API Key が必要です',
      'chat.rateLimited': 'リクエストが多すぎます。しばらくしてからお試しください',
      'chat.attachmentUnsupported': 'この会話は添付ファイルに未対応です',
      'chat.voiceUnavailable': '音声入力は利用できません。キーボードで入力してください',
      'chat.serviceUnavailable': 'サービスが一時的に利用できません。しばらくしてからお試しください',
      'chat.responseInvalid': '応答が異常です（{status}）',
      'chat.noRetain': 'この会話は保存されません。再読み込みまたはページを閉じると復元できません',
      'chat.embeddingDims': '{dims} 次元',
      'local.title': 'ローカルにウェイトをダウンロード',
      'local.leadDesktop': '936 モデルを選択してダウンロードします。完了後はローカルで会話できます。',
      'local.leadOther': '936 モデルを選択してダウンロードします。Android やウェブでダウンロードしたウェイトはデスクトップクライアントで利用できます。',
      'local.download': 'ウェイトをダウンロード',
      'local.use': 'このモデルを使う',
      'local.downloaded': 'ダウンロード済み',
      'local.downloading': 'ダウンロード中 {percent}%',
      'local.desc': '{quantization} ウェイト',
      'local.meta': '{size}、{memory} GB メモリ、{cores} コアが必要',
      'local.insufficient': 'このデバイスでは推論できません。936 laboratory API を使えば当社のモデルを利用できます。',
      'local.noteDesktop': 'ダウンロード完了後、モデルメニューで対応するローカルモデルを選ぶと会話できます。',
      'local.noteOther': 'ローカル推論は現在 Windows と Linux のクライアントで提供しています。Android とウェブではウェイトをダウンロードするか、API Key を保存して 936 laboratory API models を利用できます。',
      'local.openedBrowser': 'ブラウザでウェイトのダウンロードを開きました。',
      'local.downloadFail': 'ダウンロードが開始されませんでした。しばらくしてからお試しください。',
      'local.unsupported': '未対応のモデルです。',
      'local.loadFail': 'ウェイト一覧を読み込めませんでした。しばらくしてからお試しください。',
      'local.closeAria': '閉じる',
      'web.localUnavailable': 'ローカル推論は現在 Windows と Linux のクライアントでのみ利用できます。',
      'error.E_NETWORK': 'ネットワークが利用できません。接続を確認してください。',
      'error.E_KEY_INVALID': 'API Key が無効です。確認して再入力してください。',
      'error.E_KEY_MISSING': 'API Key が入力されていません。',
      'error.E_RATE_LIMITED': 'リクエストが多すぎます。しばらくしてからお試しください。',
      'error.E_TOO_LONG': '会話が長すぎます。新しい会話を開始してください。',
      'error.E_MODEL_UNKNOWN': 'モデルが存在しません。',
      'error.E_UPSTREAM': '上流サービスが一時的に利用できません。しばらくしてからお試しください。',
      'error.E_RESPONSE_TOO_LONG': '応答が長すぎます。入力を短くして再試行してください。',
      'error.E_BUSY': '返信中です。しばらくしてからお試しください。',
      'error.E_UNSUPPORTED': '未対応の操作です。',
      'error.E_STORE': 'ローカル保存に失敗しました。',
      'error.E_NO_LOCAL_WEIGHTS': 'ローカルウェイトが未ダウンロードです。',
      'error.E_LOCAL_UNAVAILABLE': 'このデバイスはローカル推論に対応していません。',
      'error.E_LOCAL_START': 'ローカル推論の起動に失敗しました。',
      'error.E_LOCAL_TIMEOUT': 'ローカル推論がタイムアウトしました。'
    }
  };

  var LANGS = ['zh-Hans', 'zh-Hant', 'en', 'ja'];

  function normalize(tag) {
    return String(tag || '').toLowerCase().replace(/_/g, '-');
  }

  function match(tag) {
    var s = normalize(tag);
    if (!s) return '';
    if (s.indexOf('zh-hant') === 0 || s.indexOf('zh-tw') === 0 || s.indexOf('zh-hk') === 0 || s.indexOf('zh-mo') === 0) return 'zh-Hant';
    if (s.indexOf('zh') === 0) return 'zh-Hans';
    if (s.indexOf('ja') === 0) return 'ja';
    if (s.indexOf('en') === 0) return 'en';
    return '';
  }

  function detect() {
    var nav = typeof navigator !== 'undefined' ? navigator : {};
    var list = [];
    if (nav.languages && nav.languages.length) {
      for (var i = 0; i < nav.languages.length; i++) list.push(nav.languages[i]);
    }
    if (nav.language) list.push(nav.language);
    for (var j = 0; j < list.length; j++) {
      var hit = match(list[j]);
      if (hit) return hit;
    }
    return 'en';
  }

  var lang = detect();
  if (LANGS.indexOf(lang) < 0) lang = 'en';

  function t(key, vars) {
    var table = DICT[lang] || DICT.en;
    var text = table[key];
    if (text === undefined) text = DICT.en[key];
    if (text === undefined) return key;
    if (vars) {
      text = String(text).replace(/\{(\w+)\}/g, function (m, name) {
        return vars[name] !== undefined && vars[name] !== null ? String(vars[name]) : m;
      });
    }
    return text;
  }

  function each(scope, attr, fn) {
    if (!scope) return;
    if (scope.nodeType === 1 && scope.hasAttribute(attr) && !scope.hasAttribute(attr + '-done')) {
      scope.setAttribute(attr + '-done', '');
      fn(scope);
    }
    var nodes = scope.querySelectorAll ? scope.querySelectorAll('[' + attr + ']') : [];
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      if (el.hasAttribute(attr + '-done')) continue;
      el.setAttribute(attr + '-done', '');
      fn(el);
    }
  }

  function apply(root) {
    var scope = root || document;
    each(scope, 'data-i18n', function (el) { el.textContent = t(el.getAttribute('data-i18n')); });
    each(scope, 'data-i18n-ph', function (el) { el.setAttribute('placeholder', t(el.getAttribute('data-i18n-ph'))); });
    each(scope, 'data-i18n-title', function (el) { el.setAttribute('title', t(el.getAttribute('data-i18n-title'))); });
    each(scope, 'data-i18n-aria', function (el) { el.setAttribute('aria-label', t(el.getAttribute('data-i18n-aria'))); });
  }

  function errorText(code, fallback) {
    var table = DICT[lang] || DICT.en;
    var key = 'error.' + String(code || '');
    var text = code ? table[key] : '';
    if (text) return text;
    if (fallback) return String(fallback);
    return DICT.en['error.E_UPSTREAM'] || String(code || '');
  }

  function boot() {
    if (typeof document !== 'undefined' && document.documentElement) document.documentElement.lang = lang;
    apply(typeof document !== 'undefined' ? document : null);
  }

  window.L936I18N = {
    lang: lang,
    t: t,
    apply: apply,
    errorText: errorText
  };

  if (typeof document !== 'undefined') {
    boot();
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  }
})();
