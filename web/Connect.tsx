import { useState } from 'react'
import { ArrowUpRight, ShieldCheck, KeyRound, Eye, EyeOff, Trash2 } from 'lucide-react'
import { api, errorText, type Credential, type Provider } from './core'
import { Dialog } from './shared'
import { localMessage, t } from './i18n'
import './dialog-locales.css'

const providers = {
  linoroute: {
    name: () => 'LinoRouteAPI',
    url: 'https://linoroute.com/',
    host: 'linoroute.com/v1',
    models: ['deepseek-v4.1-flash', 'deepseek-v4-pro'],
  },
  deepseek: {
    name: () => t('DeepSeek 官方', 'DeepSeek 官方', 'DeepSeek Direct', 'DeepSeek 公式'),
    url: 'https://platform.deepseek.com/api_keys',
    host: 'api.deepseek.com',
    models: ['deepseek-flash', 'deepseek-v4-pro'],
  },
}

export default function Connect({
  current,
  apply,
  close,
}: {
  current?: Credential
  apply: (access?: Credential) => void
  close: () => void
}) {
  const [provider, choose] = useState<Provider>(current?.provider || 'linoroute')
  const config = providers[provider]
  const [key, change] = useState(current?.key || '')
  const [model, set] = useState(current?.model || config.models[0])
  const [visible, reveal] = useState(false)
  const [pending, busy] = useState(false)
  const [listed, notice] = useState<boolean>()
  const [error, warn] = useState('')
  const access = { provider, model: model.trim(), key: key.trim() }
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
  function validate() {
    reset()
    if (!window.isSecureContext) warn('请使用 HTTPS 或 localhost 接入 API。')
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
            'Lino CAD 免费开源。AI 用量由你选择的服务商计费，规则绘图和导出无需密钥。',
            'Lino CAD 免費開源。AI 用量由你選擇的服務商計費，規則繪圖與匯出無需金鑰。',
            'Lino CAD is free and open source. Your provider bills you for AI usage. Rule-based drawing and export work without a key.',
            'Lino CAD は無料のオープンソースです。AI の利用料は選択したサービスから請求されます。ルールによる作図と書き出しにキーは不要です。',
          )}
        </p>
        <div className="providers">
          {(Object.keys(providers) as Provider[]).map((id) => (
            <button
              type="button"
              key={id}
              aria-pressed={id === provider}
              disabled={pending}
              onClick={() => {
                if (id === provider) return
                reset()
                choose(id)
                set(providers[id].models[0])
                change('')
                reveal(false)
              }}
            >
              <strong>{providers[id].name()}</strong>
              <small>{providers[id].host}</small>
            </button>
          ))}
        </div>
        <div className="field-head">
          <label htmlFor="api-key">{t('API Key', 'API 金鑰', 'API key', 'API キー')}</label>
          <a href={config.url} rel="noreferrer" target="_blank">
            {t(
              `前往 ${config.name()}`,
              `前往 ${config.name()}`,
              `Visit ${config.name()}`,
              `${config.name()} を開く`,
            )}
            <ArrowUpRight />
          </a>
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
            disabled={pending}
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
          disabled={pending}
          onChange={(e) => {
            reset()
            set(e.target.value)
          }}
          spellCheck={false}
        />
        <datalist id="model-options">
          {config.models.map((m) => (
            <option key={m} value={m} />
          ))}
        </datalist>
        <div className="key-note">
          <ShieldCheck />{' '}
          <span>
            {t(
              '密钥仅在本页内存中使用，刷新即清除。',
              '金鑰僅存於本頁記憶體，重新整理即清除。',
              'Your key stays in page memory and is cleared on refresh. ',
              'キーはこのページのメモリにのみ保存され、再読み込みで消去されます。',
            )}
            {import.meta.env.MODE === 'pages'
              ? t(
                  '浏览器直接请求',
                  '瀏覽器直接連線至',
                  'Your browser sends requests directly to',
                  'ブラウザから直接',
                )
              : t(
                  '请求经过本站后端转发至',
                  '請求由本站伺服器轉送至',
                  'This site forwards requests through its server to',
                  'このサイトのサーバーを経由して',
                )}{' '}
            {config.host}
            {t(
              '，请只在信任的站点输入。检测仅查询模型列表。',
              '，請只在信任的網站輸入。測試僅查詢模型清單。',
              '. Only enter your key on a site you trust. The connection test only retrieves the model list.',
              ' に接続します。信頼できるサイトでのみ入力してください。接続テストではモデル一覧のみを取得します。',
            )}
          </span>
        </div>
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
          <button className="outline" type="button" disabled={pending || !key.trim()} onClick={check}>
            {pending
              ? t('检测中…', '測試中…', 'Testing…', '確認中…')
              : t('检测连接', '測試連線', 'Test connection', '接続テスト')}
          </button>
          <button className="primary" type="submit" disabled={!key.trim() || pending}>
            {t('本页使用', '在本頁使用', 'Use on this page', 'このページで使う')}
          </button>
        </div>
      </form>
    </Dialog>
  )
}
