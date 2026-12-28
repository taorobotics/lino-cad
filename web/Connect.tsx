import { useState } from 'react'
import { ArrowRight, Check, Plug, ShieldCheck, KeyRound, Eye, EyeOff, Trash2 } from 'lucide-react'
import { api, errorText, presets, providerName, type Credential, type Provider } from './core'
import { Dialog } from './shared'
import { localMessage, t } from './i18n'
import './dialog-locales.css'

const providers: Provider[] = [...Object.keys(presets) as (keyof typeof presets)[], 'custom']
const direct = import.meta.env.MODE === 'pages'

// Keep the address visible, and validate it before saving a credential in page memory.
function validBaseUrl(value: string, key: string) {
  const parts = /^https:\/\/([a-zA-Z0-9.-]+)(?::([1-9]\d{0,4}))?((?:\/[\w.~-]+)*)\/?$/.exec(value)
  if (!parts || value.length > 512 || (key && value.includes(key))) return false
  const [, host, port, path] = parts
  const labels = host.split('.')
  return host.length <= 253 && labels.length > 1 && /^[a-z]/i.test(labels.at(-1)!) &&
    labels.every(s => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(s)) &&
    (!port || Number(port) <= 65535) && ![...labels, ...path.split('/')].some(
      part => part === '..' || part === '.' || /^sk-/i.test(part),
    )
}

export default function Connect({
  current,
  customBaseUrl,
  apply,
  close,
}: {
  current?: Credential
  customBaseUrl?: string
  apply: (access?: Credential) => void
  close: () => void
}) {
  const [provider, choose] = useState<Provider>(current?.provider || 'linoroute')
  const config = provider === 'custom' ? undefined : presets[provider]
  const [custom, setCustom] = useState(current?.provider === 'custom' ? current.baseUrl : '')
  const address = (direct ? custom : customBaseUrl || '').trim()
  const unavailable = provider === 'custom' && !direct && !customBaseUrl
  const [key, change] = useState(current?.key || '')
  const [model, set] = useState(current?.model || config?.models[0] || '')
  const [visible, reveal] = useState(false)
  const [pending, busy] = useState(false)
  const [listed, notice] = useState<boolean>()
  const [error, warn] = useState('')
  const fields = { model: model.trim(), key: key.trim() }
  const access: Credential = provider === 'custom'
    ? { ...fields, provider, baseUrl: address.replace(/\/$/, '') }
    : { ...fields, provider }
  const name = provider === 'linoroute' ? 'LinoRoute' : providerName(provider)
  function validationError(message: string) {
    switch (message) {
      case '请使用 HTTPS 或 localhost 接入 API。':
        return t(
          message,
          '請使用 HTTPS 或 localhost 連接 API。',
          'Use HTTPS or localhost to connect to the API.',
          'API には HTTPS または localhost から接続してください。',
        )
      case '请检查密钥长度，密钥不能包含空格。':
        return t(
          message,
          '請確認金鑰長度，金鑰不可包含空格。',
          'Check the key length and remove any spaces.',
          'キーの長さを確認し、空白を取り除いてください。',
        )
      case '请填写模型 ID，请勿在这里填写密钥。':
        return t(
          message,
          '請輸入模型 ID，請勿在此填入金鑰。',
          'Enter the model ID here. Keep your key in the API key field.',
          'ここにはモデル ID を入力してください。API キーはキー欄に入力します。',
        )
      default:
        return localMessage(message)
    }
  }
  function reset() {
    warn('')
    notice(undefined)
  }
  function clearKey() {
    reset()
    change('')
    reveal(false)
  }
  function validate() {
    reset()
    if (!window.isSecureContext) warn('请使用 HTTPS 或 localhost 接入 API。')
    else if (unavailable) warn('自定义服务未启用或地址与服务器配置不一致。')
    else if (provider === 'custom' && !validBaseUrl(address, access.key))
      warn('请填写有效的 HTTPS 服务地址，不要包含密钥、账号、查询参数或片段。')
    else if (provider === 'custom' && /\/(?:chat\/completions|models)\/?$/i.test(address))
      warn('请只填写 Base URL，去掉结尾的 /chat/completions 或 /models。')
    else if (!/^[!-~]{8,512}$/.test(access.key)) warn('请检查密钥长度，密钥不能包含空格。')
    else if (
      !/^[A-Za-z0-9][A-Za-z0-9._:/-]{0,99}$/.test(access.model) ||
      /^sk-/i.test(access.model) ||
      access.model.includes(access.key)
    )
      warn('请填写模型 ID，请勿在这里填写密钥。')
    else return true
    return false
  }
  async function check() {
    if (!validate()) return
    busy(true)
    try {
      const response = await api<{ listed: boolean }>('check', {}, undefined, access)
      notice(response.listed)
    } catch (e) {
      warn(errorText(e))
    } finally {
      busy(false)
    }
  }
  return (
    <Dialog
      title={t('接入自己的 API', '連接自己的 API', 'Connect your API', '自分の API を接続')}
      close={close}
    >
      <form
        className="connection"
        autoComplete="off"
        onSubmit={(e) => {
          e.preventDefault()
          if (!pending && validate()) apply(access)
        }}
      >
        <p>
          {t(
            '规则绘图和导出免费。AI 用量由所选服务商计费。',
            '規則繪圖與匯出免費。AI 用量由所選服務商計費。',
            'Drawing with rules and exporting are free. Your provider bills you for AI usage.',
            'ルール作図と書き出しは無料です。AI 利用料は接続先から請求されます。',
          )}
        </p>
        <div className="providers" role="group" aria-label={t('服务商','服務商','Provider','サービス')}>
          {providers.map((id) => (
            <button
              key={id}
              type="button"
              data-provider={id}
              aria-pressed={id === provider}
              disabled={pending}
              onClick={() => {
                if (id === provider) return
                clearKey()
                choose(id)
                set(id === 'custom' ? '' : presets[id].models[0])
              }}
            >
              {id === 'linoroute' ? (
                <>
                  <svg viewBox="0 0 38 38" aria-hidden="true" className="route-mark">
                    <rect width="38" height="38" rx="12" fill="#1f56e6" />
                    <path d="M11 12a2.9 2.9 0 1 1 5.8 0v12a3 3 0 0 0 6 0v-2.8a2.9 2.9 0 0 1 5.8 0V24A8.8 8.8 0 0 1 11 24Z" fill="#fff" transform="translate(-1.2 -1.95)" />
                    <circle cx="24.5" cy="10.4" r="3.1" fill="#fff" />
                  </svg>
                  <span>
                    <strong>LinoRoute</strong>
                    <span className="recommended">{t('推荐', '推薦', 'Recommended', 'おすすめ')}</span>
                    <small>{t(
                      '一个密钥切换多家模型 · 作者运营',
                      '一把金鑰切換多家模型 · 作者營運',
                      'One key for multiple providers · Run by the creator',
                      '複数社のモデルを 1 つのキーで · 作者運営',
                    )}</small>
                  </span>
                </>
              ) : id === 'custom' ? (
                <>
                  <Plug aria-hidden="true" />
                  <strong>{t('自定义', '自訂', 'Custom', 'カスタム')}</strong>
                  <small>{t('OpenAI 兼容接口', 'OpenAI 相容介面', 'OpenAI-compatible', 'OpenAI 互換')}</small>
                </>
              ) : (
                <strong>{providerName(id)}</strong>
              )}
              {id === provider && (id === 'linoroute' || id === 'custom') && <Check className="provider-tick" aria-hidden="true" />}
            </button>
          ))}
        </div>
        {unavailable ? (
          <p className="custom-info" role="status">
            {t(
              '此站点未配置自定义接口。部署者可在 .env 中设置 LINO_CUSTOM_BASE_URL 后重启服务。',
              '此站點未設定自訂介面。部署者可在 .env 設定 LINO_CUSTOM_BASE_URL 後重新啟動服務。',
              'To enable a custom endpoint, the site owner can set LINO_CUSTOM_BASE_URL in .env and restart the server.',
              'カスタム接続先は未設定です。管理者が .env に LINO_CUSTOM_BASE_URL を設定し、サーバーを再起動してください。',
            )}
          </p>
        ) : provider === 'custom' && (
          <>
            <label className="field-head" htmlFor="api-base-url">
              {direct ? 'Base URL' : t('站点指定的 Base URL', '站點指定的 Base URL', 'Site Base URL', '管理者指定の Base URL')}
            </label>
            <input
              id="api-base-url"
              className="name-field"
              type="text"
              inputMode="url"
              autoComplete="off"
              maxLength={512}
              spellCheck={false}
              placeholder="https://api.example.com/v1"
              readOnly={!direct}
              value={direct ? custom : address}
              disabled={pending}
              onChange={(e) => {
                clearKey()
                setCustom(e.target.value)
              }}
            />
          </>
        )}
        <div className="field-head">
          <label htmlFor="api-key">{t('API Key', 'API 金鑰', 'API key', 'API キー')}</label>
          {config && (
            <a href={config.url} rel={provider === 'linoroute' ? 'sponsored noopener noreferrer' : 'noopener noreferrer'} target="_blank">
              {t(`前往 ${name}`, `前往 ${name}`, `Visit ${name}`, `${name} を開く`)}
              <ArrowRight />
            </a>
          )}
        </div>
        <div className="key-input">
          <KeyRound />
          <input
            id="api-key"
            className="name-field"
            type={visible ? 'text' : 'password'}
            value={key}
            placeholder={t(
              '粘贴此服务商的密钥',
              '貼上此服務商的金鑰',
              'Paste your API key',
              'API キーを貼り付け',
            )}
            autoComplete="off"
            spellCheck={false}
            maxLength={512}
            disabled={pending || unavailable}
            onChange={(e) => {
              reset()
              change(e.target.value)
            }}
          />
          <button
            type="button"
            aria-label={
              visible
                ? t('隐藏密钥', '隱藏金鑰', 'Hide API key', 'キーを隠す')
                : t('显示密钥', '顯示金鑰', 'Show API key', 'キーを表示')
            }
            onClick={() => reveal(!visible)}
          >
            {visible ? <EyeOff /> : <Eye />}
          </button>
        </div>
        <label className="field-head" htmlFor="api-model">
          {t('模型 ID', '模型 ID', 'Model ID', 'モデル ID')}
        </label>
        <input
          className="name-field"
          id="api-model"
          maxLength={100}
          list="model-options"
          value={model}
          placeholder={t('填写对话模型 ID','請輸入對話模型 ID','Enter a chat model ID','チャットモデル ID を入力')}
          disabled={pending || unavailable}
          onChange={(e) => {
            reset()
            set(e.target.value)
          }}
          spellCheck={false}
        />
        <datalist id="model-options">
          {config?.models.map((m) => (
            <option key={m} value={m} />
          ))}
        </datalist>
        {!unavailable && (
          <div className="key-note">
            <ShieldCheck aria-hidden="true" />
            <span>
              {direct
                ? t('浏览器直连', '瀏覽器直連', 'Browser connects directly to', 'ブラウザから直接接続')
                : t('本站后端转发至', '本站伺服器轉送至', 'This server forwards requests to', 'サーバー経由の接続先')}{' '}
              <b>{config?.base.slice(8) || (validBaseUrl(address, access.key) ? address.slice(8) : 'Base URL')}</b>
              {t(
                '。请只使用可信服务。密钥仅保留在本页内存，刷新即清除。检测仅查询模型列表。',
                '。請只使用可信服務。金鑰僅存於本頁記憶體，重新整理即清除。測試僅查詢模型清單。',
                '. Use a trusted service. Keys stay in page memory until refresh. Testing only checks the model list.',
                '。信頼できる接続先のみご利用ください。キーは再読み込みで消去されます。テストではモデル一覧のみ取得します。',
              )}
            </span>
          </div>
        )}
        {listed !== undefined && (
          <p className="key-success" role="status">
            {listed
              ? t(
                  '已连接，服务商列出了这个模型。',
                  '已連接，服務商已列出此模型。',
                  'Connected. Your provider lists this model.',
                  '接続しました。モデル一覧にこの ID があります。',
                )
              : t(
                  '已连接，但模型列表中没有此 ID，请核对权限。',
                  '已連接，但模型清單中沒有此 ID，請確認權限。',
                  'Connected. This ID is missing from the model list. Check your access.',
                  '接続しましたが、モデル一覧にこの ID がありません。権限を確認してください。',
                )}
          </p>
        )}
        {error && (
          <p className="error" role="alert">
            {validationError(error)}
          </p>
        )}
        <div className="buttons">
          {current && (
            <button type="button" className="forget" disabled={pending} onClick={() => apply()}>
              <Trash2 />
              {t('清除', '清除', 'Clear', 'クリア')}
            </button>
          )}
          <button className="outline" type="button" disabled={pending || unavailable || !key.trim()} onClick={check}>
            {pending
              ? t('检测中…', '測試中…', 'Testing…', '確認中…')
              : t('检测连接', '測試連線', 'Test connection', '接続テスト')}
          </button>
          <button className="primary" type="submit" disabled={!key.trim() || unavailable || pending}>
            {t('本页使用', '在本頁使用', 'Use on this page', 'このページで使う')}
          </button>
        </div>
      </form>
    </Dialog>
  )
}
