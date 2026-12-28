import { useState } from 'react'
import { ArrowUpRight, ShieldCheck, KeyRound, Eye, EyeOff, Trash2 } from 'lucide-react'
import { api, errorText, type Credential, type Provider } from './core'
import { Dialog } from './shared'

const providers = {
  linoroute: {
    name: 'LinoRouteAPI',
    url: 'https://linoroute.com/',
    host: 'linoroute.com/v1',
    models: ['deepseek-v4.1-flash', 'deepseek-v4-pro'],
  },
  deepseek: {
    name: 'DeepSeek 官方',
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
  const [result, notice] = useState('')
  const [error, warn] = useState('')
  const access = { provider, model: model.trim(), key: key.trim() }
  function reset() {
    warn('')
    notice('')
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
      notice(
        response.listed
          ? '已连接，服务商列出了这个模型。'
          : '已连接，但模型列表中没有此 ID，请核对权限。',
      )
    } catch (e) {
      warn(errorText(e))
    } finally {
      busy(false)
    }
  }
  return (
    <Dialog title="接入自己的 API" close={close}>
      <form
        className="connection"
        autoComplete="off"
        onSubmit={(e) => {
          e.preventDefault()
          if (!pending && validate()) apply(access)
        }}
      >
        <p>Lino CAD 免费开源。AI 用量由你选择的服务商计费，规则绘图和导出无需密钥。</p>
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
              <strong>{providers[id].name}</strong>
              <small>{providers[id].host}</small>
            </button>
          ))}
        </div>
        <div className="field-head">
          <label htmlFor="api-key">API Key</label>
          <a href={config.url} rel="noreferrer" target="_blank">
            前往 {config.name}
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
            placeholder="粘贴此服务商的密钥"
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
            aria-label={visible ? '隐藏密钥' : '显示密钥'}
            onClick={() => reveal(!visible)}
          >
            {visible ? <EyeOff /> : <Eye />}
          </button>
        </div>
        <label className="field-head" htmlFor="api-model">
          模型 ID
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
            密钥仅在本页内存中使用，刷新即清除。{import.meta.env.MODE === 'pages' ? '浏览器直接请求' : '请求经过本站后端转发至'} {config.host}
            ，请只在信任的站点输入。检测仅查询模型列表。
          </span>
        </div>
        {result && (
          <p className="key-success" role="status">
            {result}
          </p>
        )}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <div className="buttons">
          {current && (
            <button type="button" className="forget" disabled={pending} onClick={() => apply()}>
              <Trash2 />
              清除
            </button>
          )}
          <button className="outline" type="button" disabled={pending || !key.trim()} onClick={check}>
            {pending ? '检测中…' : '检测连接'}
          </button>
          <button className="primary" type="submit" disabled={!key.trim() || pending}>
            本页使用
          </button>
        </div>
      </form>
    </Dialog>
  )
}
