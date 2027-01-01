window.__ModuleLoader__.load({
  id: '@local/dsh-session-manager',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useCallback, useEffect, useId, useMemo, useRef, useState } = React

    const NS = 'sessionManager'
    const PANEL_ID = 'session-manager'
    const LIST_ROUTE = 'session-manager/list'
    const DELETE_ROUTE = 'session-manager/delete'

    const zh = {
      'panel.label': '会话管理',
      'menu.delete': '删除会话…',
      'confirm.titleOne': '删除这个会话？',
      'confirm.titleMany': '删除 {n} 个会话？',
      'confirm.desc': '将永久删除已保存的对话记录及其工作区归属，且无法恢复。已加载的空闲会话会先被释放，再执行删除。',
      'confirm.close': '关闭',
      'confirm.cancel': '取消',
      'confirm.delete': '删除',
      'confirm.deleting': '正在删除…',
      'confirm.failed': '以下会话未能删除：',
      'notice.deletedOne': '已删除 1 个会话',
      'notice.deletedMany': '已删除 {n} 个会话',
      'notice.deletedWithWarningsOne': '已删除 1 个会话，但部分清理步骤未完成。',
      'notice.deletedWithWarningsMany': '已删除 {n} 个会话，但部分清理步骤未完成。',
      'errors.live': '该会话仍在当前应用中加载，请重启 DSH 后再删除。',
      'errors.active': '该会话仍有正在运行的工作或提醒，请先停止后再删除。',
      'errors.notFound': '该会话不存在或已被删除。',
      'errors.invalid': '无效的会话 ID。',
      'errors.unsupported': '当前会话存储类型不受此插件支持。',
      'errors.unsafe': '出于安全原因，已拒绝删除异常的存储路径。',
      'errors.forbidden': '只有本机所有者可以管理会话。',
      'errors.activeCheck': '无法确认会话是否空闲，已取消删除。',
      'errors.storage': '读取或删除会话存储失败。',
      'errors.subagent': '子代理会话只能随创建它的会话一起删除。',
      'errors.busy': '会话暂时无法释放，可能仍在加载或被其他进程占用；请稍后重试或重启 DSH。',
      'errors.running': '该会话正在运行中，请先停止当前回合后再删除。',
      'errors.network': '无法连接到 DeepSeek Harness。',
      'errors.listFailed': '加载会话失败：{message}',
      'errors.badRequest': '请求无效。',
      'errors.generic': '操作失败：{message}',
      'manager.title': '会话管理',
      'manager.description': '查看已保存的会话，并永久删除未加载的会话。当前已加载的会话需重启 DSH 后才能删除。',
      'manager.refresh': '刷新',
      'manager.refreshing': '正在刷新…',
      'manager.searchPlaceholder': '按标题、工作区或 ID 搜索',
      'manager.loading': '正在加载会话…',
      'manager.empty': '没有匹配的会话。',
      'manager.emptyAll': '还没有可管理的会话。',
      'manager.retry': '重试',
      'manager.count': '{n} 个会话',
      'manager.countOne': '1 个会话',
      'manager.selectAll': '全选',
      'manager.deleteSelected': '删除所选（{n}）',
      'manager.delete': '删除',
      'manager.deleteSession': '删除会话 {title}',
      'manager.selectSession': '选择会话 {title}',
      'manager.untitled': '未命名会话',
      'manager.ungrouped': '未分组',
      'manager.liveBadge': '已加载',
      'manager.runningBadge': '进行中',
      'manager.archivedBadge': '已归档',
      'manager.pinnedBadge': '已置顶',
      'manager.liveHint': '会话正在运行中，请先停止当前回合再删除。',
    }

    const en = {
      'panel.label': 'Session manager',
      'menu.delete': 'Delete session…',
      'confirm.titleOne': 'Delete this session?',
      'confirm.titleMany': 'Delete {n} sessions?',
      'confirm.desc': 'This permanently removes the stored conversation log and its workspace entry. It cannot be undone. Loaded idle sessions are released before deletion.',
      'confirm.close': 'Close',
      'confirm.cancel': 'Cancel',
      'confirm.delete': 'Delete',
      'confirm.deleting': 'Deleting…',
      'confirm.failed': 'These sessions could not be deleted:',
      'notice.deletedOne': 'Deleted 1 session',
      'notice.deletedMany': 'Deleted {n} sessions',
      'notice.deletedWithWarningsOne': 'Deleted 1 session; some cleanup steps did not complete.',
      'notice.deletedWithWarningsMany': 'Deleted {n} sessions; some cleanup steps did not complete.',
      'errors.live': 'This session is loaded in the running app. Restart DSH, then delete it.',
      'errors.active': 'This session still has running work or active reminders. Stop them first.',
      'errors.notFound': 'This session does not exist or was already deleted.',
      'errors.invalid': 'Invalid session id.',
      'errors.unsupported': 'This session store is not supported by the plugin.',
      'errors.unsafe': 'Refused to delete an unexpected storage path.',
      'errors.forbidden': 'Only the local owner can manage sessions.',
      'errors.activeCheck': 'Could not verify that the session is idle, so deletion was cancelled.',
      'errors.storage': 'Could not read or delete the session storage.',
      'errors.subagent': 'Subagent sessions can only be deleted together with the session that created them.',
      'errors.busy': 'The session could not be released yet; it may still be loading or owned by another process. Try again shortly or restart DSH.',
      'errors.running': 'This session is running. Stop its current turn before deleting.',
      'errors.network': 'Could not reach DeepSeek Harness.',
      'errors.listFailed': 'Could not load sessions: {message}',
      'errors.badRequest': 'The request was rejected as invalid.',
      'errors.generic': 'Operation failed: {message}',
      'manager.title': 'Session manager',
      'manager.description': 'Review stored conversations and permanently delete unloaded ones. Loaded sessions can be deleted after restarting DSH.',
      'manager.refresh': 'Refresh',
      'manager.refreshing': 'Refreshing…',
      'manager.searchPlaceholder': 'Search by title, workspace, or ID',
      'manager.loading': 'Loading sessions…',
      'manager.empty': 'No sessions match.',
      'manager.emptyAll': 'No sessions to manage yet.',
      'manager.retry': 'Retry',
      'manager.count': '{n} sessions',
      'manager.countOne': '1 session',
      'manager.selectAll': 'Select all',
      'manager.deleteSelected': 'Delete selected ({n})',
      'manager.delete': 'Delete',
      'manager.deleteSession': 'Delete session {title}',
      'manager.selectSession': 'Select session {title}',
      'manager.untitled': 'Untitled session',
      'manager.ungrouped': 'Ungrouped',
      'manager.liveBadge': 'Loaded',
      'manager.runningBadge': 'Running',
      'manager.archivedBadge': 'Archived',
      'manager.pinnedBadge': 'Pinned',
      'manager.liveHint': 'This session is running. Stop its current turn before deleting.',
    }

    const STYLE = `
.dsh-sm-page { height: 100%; overflow: auto; background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary); }
.dsh-sm-page *, .dsh-sm-modal-root * { box-sizing: border-box; }
.dsh-sm-page-inner { max-width: 960px; margin: 0 auto; padding: calc(28px + var(--dsh-frame-top-clearance, 0px)) clamp(24px, 4vw, 48px) 48px; display: flex; flex-direction: column; gap: 16px; }
.dsh-sm-header { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; }
.dsh-sm-title { margin: 0; font-size: 20px; line-height: 28px; font-weight: 500; }
.dsh-sm-subtitle { margin: 6px 0 0; font-size: 13px; line-height: 20px; color: var(--dsw-alias-label-secondary); max-width: 640px; }
.dsh-sm-toolbar { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
.dsh-sm-search { flex: 1 1 240px; min-width: 160px; height: 36px; padding: 0 12px; border: 1px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-md); background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary); font: inherit; font-size: 13px; }
.dsh-sm-search::placeholder { color: var(--dsw-alias-label-secondary); }
.dsh-sm-search:focus-visible { border-color: var(--dsw-alias-brand-primary); outline: 1px solid var(--dsw-alias-brand-primary); outline-offset: 0; }
.dsh-sm-toolbar-actions { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.dsh-sm-selectall { display: inline-flex; align-items: center; gap: 6px; font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-secondary); white-space: nowrap; cursor: pointer; }
.dsh-sm-btn { display: inline-flex; align-items: center; justify-content: center; gap: 6px; height: 36px; padding: 0 14px; border: none; border-radius: var(--dsw-radius-md); background: transparent; color: var(--dsw-alias-label-primary); font: inherit; font-size: 14px; line-height: 22px; white-space: nowrap; cursor: pointer; }
.dsh-sm-btn:disabled { opacity: 0.4; cursor: not-allowed; }
.dsh-sm-btn:focus-visible { outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dsw-alias-brand-primary)); outline-offset: 1px; }
.dsh-sm-btn-sm { height: 28px; padding: 0 10px; border-radius: var(--dsw-radius-sm); font-size: 12px; line-height: 18px; }
.dsh-sm-btn-outline { box-shadow: inset 0 0 0 1px var(--dsw-alias-border-l3); }
.dsh-sm-btn-outline:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover); }
.dsh-sm-btn-danger { color: var(--dsw-alias-state-error-primary); box-shadow: inset 0 0 0 1px var(--dsw-alias-state-error-primary); }
.dsh-sm-btn-danger:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover-danger); }
.dsh-sm-btn-danger-outline { color: var(--dsw-alias-state-error-primary); box-shadow: inset 0 0 0 1px var(--dsw-alias-border-l3); }
.dsh-sm-btn-danger-outline:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover-danger); }
.dsh-sm-alert { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 10px 12px; border: 1px solid var(--dsw-alias-state-error-primary); border-radius: var(--dsw-radius-md); color: var(--dsw-alias-state-error-primary); font-size: 13px; line-height: 20px; }
.dsh-sm-empty { padding: 36px 16px; border: 1px dashed var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-md); text-align: center; color: var(--dsw-alias-label-secondary); font-size: 13px; line-height: 20px; }
.dsh-sm-list { display: flex; flex-direction: column; border: 1px solid var(--dsw-alias-border-l1); border-radius: var(--dsw-radius-md); background: var(--dsw-alias-bg-layer-1); overflow: hidden; }
.dsh-sm-row { display: flex; align-items: center; gap: 12px; min-height: 56px; padding: 10px 12px; }
.dsh-sm-row + .dsh-sm-row { border-top: 1px solid var(--dsw-alias-border-l1); }
.dsh-sm-row:hover { background: var(--dsw-alias-interactive-bg-hover); }
.dsh-sm-checkbox { flex: none; width: 16px; height: 16px; margin: 0; accent-color: var(--dsw-alias-brand-primary); cursor: pointer; }
.dsh-sm-checkbox:focus-visible { outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dsw-alias-brand-primary)); outline-offset: 1px; }
.dsh-sm-checkbox:disabled { cursor: not-allowed; opacity: 0.4; }
.dsh-sm-row-main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 3px; }
.dsh-sm-row-title { display: flex; align-items: center; gap: 6px; min-width: 0; }
.dsh-sm-row-name { flex: 0 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 13px; line-height: 20px; font-weight: 500; }
.dsh-sm-badge { flex: none; padding: 1px 6px; border-radius: 999px; background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-secondary); font-size: 10px; line-height: 16px; white-space: nowrap; }
.dsh-sm-badge-live { color: var(--dsw-alias-state-success-primary); }
.dsh-sm-row-meta { display: flex; align-items: center; gap: 5px; min-width: 0; color: var(--dsw-alias-label-secondary); font-size: 11px; line-height: 16px; white-space: nowrap; overflow: hidden; }
.dsh-sm-meta-workspace, .dsh-sm-meta-id { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
.dsh-sm-meta-id { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
.dsh-sm-sep { flex: none; }
.dsh-sm-row-hint { font-size: 11px; line-height: 16px; color: var(--dsw-alias-label-secondary); }
.dsh-sm-row-delete { flex: none; }
.dsh-sm-footnote { margin: 0; font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-secondary); }
.dsh-sm-menu-item { display: flex; align-items: center; gap: 6px; width: 100%; min-height: var(--dsh-menu-row-height, 34px); padding: 6px 8px; border: none; border-radius: var(--dsw-radius-md); background: transparent; color: var(--dsw-alias-state-error-primary); font: inherit; font-size: 13px; line-height: 20px; text-align: left; cursor: pointer; }
.dsh-sm-menu-item:hover, .dsh-sm-menu-item:focus-visible { background: var(--dsw-alias-interactive-bg-hover-danger); outline: none; }
.dsh-sm-menu-item svg { flex: none; }
.dsh-sm-modal-root { pointer-events: auto; position: fixed; inset: 0; z-index: 1300; display: flex; align-items: center; justify-content: center; padding: max(24px, var(--dsh-frame-overlay-top, 24px)) 24px 24px; }
.dsh-sm-modal-mask { position: absolute; inset: 0; background: var(--dsw-alias-bg-mask-1); backdrop-filter: var(--dsw-mask-blur); }
.dsh-sm-modal-dialog { position: relative; z-index: 1; display: flex; flex-direction: column; gap: 14px; width: min(380px, 100%); max-height: 100%; overflow: auto; padding: 22px 24px 24px; border-radius: var(--dsw-radius-panel); background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); box-shadow: var(--dsw-elevation-prominent); }
.dsh-sm-modal-header { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.dsh-sm-modal-title { margin: 0; font-size: 16px; line-height: 24px; font-weight: 500; }
.dsh-sm-icon-button { flex: none; display: inline-flex; align-items: center; justify-content: center; width: 28px; height: 28px; padding: 0; border: none; border-radius: var(--dsw-radius-sm); background: transparent; color: var(--dsw-alias-label-secondary); cursor: pointer; }
.dsh-sm-icon-button:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover); }
.dsh-sm-icon-button:disabled { opacity: 0.4; cursor: not-allowed; }
.dsh-sm-modal-desc { margin: 0; font-size: 14px; line-height: 22px; color: var(--dsw-alias-label-primary); }
.dsh-sm-modal-list { margin: 0; padding: 8px 12px 8px 28px; max-height: 150px; overflow: auto; border-radius: var(--dsw-radius-md); background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 20px; }
.dsh-sm-modal-list li { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dsh-sm-dialog-error { display: flex; flex-direction: column; gap: 6px; padding: 10px 12px; border: 1px solid var(--dsw-alias-state-error-primary); border-radius: var(--dsw-radius-md); color: var(--dsw-alias-state-error-primary); font-size: 12px; line-height: 18px; }
.dsh-sm-dialog-error-title { margin: 0; font-weight: 500; }
.dsh-sm-dialog-error-list { margin: 0; padding-left: 18px; max-height: 140px; overflow: auto; }
.dsh-sm-modal-footer { display: flex; align-items: center; justify-content: flex-end; gap: 8px; }
.dsh-sm-toast { pointer-events: none; position: fixed; right: 24px; bottom: 24px; z-index: 1400; padding: 10px 14px; border-radius: var(--dsw-radius-md); background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary); box-shadow: var(--dsw-elevation-prominent); font-size: 13px; line-height: 20px; }
@media (max-width: 640px) {
  .dsh-sm-page-inner { padding: calc(20px + var(--dsh-frame-top-clearance, 0px)) 16px 40px; }
  .dsh-sm-header { flex-direction: column; }
  .dsh-sm-row { flex-wrap: wrap; }
  .dsh-sm-row-meta { flex-wrap: wrap; white-space: normal; }
}
`

    function messageOf(error) {
      return error instanceof Error ? error.message : String(error)
    }

    function errorText(t, code, message) {
      switch (code) {
        case 'live': return t('errors.live')
        case 'active': return t('errors.active')
        case 'not-found': return t('errors.notFound')
        case 'invalid': return t('errors.invalid')
        case 'unsupported': return t('errors.unsupported')
        case 'unsafe': return t('errors.unsafe')
        case 'forbidden': return t('errors.forbidden')
        case 'activity-check': return t('errors.activeCheck')
        case 'storage': return t('errors.storage')
        case 'subagent': return t('errors.subagent')
        case 'busy': return t('errors.busy')
        case 'running': return t('errors.running')
        case 'network': return t('errors.network')
        case 'bad-request': return t('errors.badRequest')
        default: return t('errors.generic', { message: message || code || 'unknown' })
      }
    }

    async function requestJson(path, init) {
      let response
      try {
        response = await fetch(path, init)
      } catch (error) {
        const wrapped = new Error(messageOf(error))
        wrapped.code = 'network'
        throw wrapped
      }
      let body = null
      try {
        body = await response.json()
      } catch {
        body = null
      }
      if (!response.ok) {
        const error = new Error(body && typeof body.message === 'string' ? body.message : `HTTP ${response.status}`)
        error.code = body && typeof body.code === 'string' ? body.code : 'http'
        error.status = response.status
        throw error
      }
      return body
    }

    class DialogStore {
      constructor() {
        this.state = { request: null, busy: false, failures: [], error: null, notice: null }
        this.listeners = new Set()
        this.noticeTimer = undefined
        this.get = this.get.bind(this)
        this.subscribe = this.subscribe.bind(this)
        this.patch = this.patch.bind(this)
        this.open = this.open.bind(this)
        this.close = this.close.bind(this)
        this.showNotice = this.showNotice.bind(this)
        this.dispose = this.dispose.bind(this)
      }
      get() { return this.state }
      subscribe(listener) {
        this.listeners.add(listener)
        return () => { this.listeners.delete(listener) }
      }
      patch(patch) {
        this.state = { ...this.state, ...patch }
        for (const listener of [...this.listeners]) listener()
      }
      open(sessions) {
        this.patch({ request: { sessions }, busy: false, failures: [], error: null })
      }
      close() {
        if (this.state.busy) return
        this.patch({ request: null, failures: [], error: null })
      }
      showNotice(text) {
        if (this.noticeTimer !== undefined) clearTimeout(this.noticeTimer)
        this.patch({ notice: text })
        this.noticeTimer = setTimeout(() => {
          this.noticeTimer = undefined
          this.patch({ notice: null })
        }, 4000)
      }
      dispose() {
        if (this.noticeTimer !== undefined) clearTimeout(this.noticeTimer)
        this.noticeTimer = undefined
        this.listeners.clear()
      }
    }

    const dialog = new DialogStore()
    const changeListeners = new Set()

    function onSessionsChanged(listener) {
      changeListeners.add(listener)
      return () => { changeListeners.delete(listener) }
    }

    function notifySessionsChanged() {
      for (const listener of [...changeListeners]) listener()
    }

    function useStore(store) {
      const [state, setState] = useState(() => store.get())
      useEffect(() => store.subscribe(() => { setState(store.get()) }), [store])
      return state
    }

    function formatWhen(ms) {
      if (typeof ms !== 'number' || !Number.isFinite(ms) || ms <= 0) return ''
      try {
        const lang = document.documentElement.lang || undefined
        return new Intl.DateTimeFormat(lang, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(ms))
      } catch {
        return ''
      }
    }

    function CloseIcon({ size = 14 }) {
      return h('svg', {
        width: size, height: size, viewBox: '0 0 16 16', fill: 'none', stroke: 'currentColor',
        strokeWidth: 1.6, strokeLinecap: 'round', 'aria-hidden': true,
      },
      h('path', { d: 'M4 4l8 8M12 4l-8 8' }))
    }

    function TrashIcon({ size = 14 }) {
      return h('svg', {
        width: size, height: size, viewBox: '0 0 16 16', fill: 'none', stroke: 'currentColor',
        strokeWidth: 1.5, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true,
      },
      h('path', { d: 'M2.8 4.6h10.4M6.2 4.6V3.2h3.6v1.4M4.6 4.6l.6 8.2h5.6l.6-8.2M6.8 7v3.6M9.2 7v3.6' }))
    }

    function SessionsPanelIcon({ size = 16 }) {
      return h('svg', {
        width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
        strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true,
      },
      h('path', { d: 'M5 6.5A2.5 2.5 0 017.5 4h9A2.5 2.5 0 0119 6.5v7a2.5 2.5 0 01-2.5 2.5H11l-3.5 3v-3H7.5A2.5 2.5 0 015 13.5v-7Z' }),
      h('path', { d: 'M8.5 8.5h7M8.5 11.5h4.5' }))
    }

    function SessionMenuItem({ sessionId, displayTitle, useMenuOpenState, t }) {
      const [, setMenuOpen] = useMenuOpenState()
      return h('button', {
        type: 'button',
        role: 'menuitem',
        className: 'dsh-sm-menu-item',
        onClick: () => {
          setMenuOpen(false)
          dialog.open([{ sessionId, title: displayTitle || t('manager.untitled') }])
        },
      },
      h(TrashIcon, { size: 14 }),
      h('span', null, t('menu.delete')))
    }

    function ConfirmOverlay({ t, useDocumentPortal }) {
      const state = useStore(dialog)
      const { request, busy, failures, error, notice } = state
      const Portal = useDocumentPortal()
      const dialogRef = useRef(null)
      const cancelRef = useRef(null)
      const previousFocus = useRef(null)
      const wasOpen = useRef(false)

      useEffect(() => {
        if (request !== null) {
          if (!wasOpen.current) {
            wasOpen.current = true
            previousFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
          }
          if (!busy && cancelRef.current !== null) cancelRef.current.focus()
          return undefined
        }
        if (wasOpen.current) {
          wasOpen.current = false
          const previous = previousFocus.current
          previousFocus.current = null
          if (previous !== null && previous.isConnected && typeof previous.focus === 'function') previous.focus()
        }
        return undefined
      }, [request, busy])

      const onKeyDownCapture = (event) => {
        if (request === null) return
        if (event.key === 'Escape') {
          event.preventDefault()
          event.stopPropagation()
          if (!busy) dialog.close()
          return
        }
        if (event.key !== 'Tab') return
        const root = dialogRef.current
        if (root === null) return
        const focusable = [...root.querySelectorAll('button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')]
          .filter(element => element.getClientRects().length > 0)
        if (focusable.length === 0) {
          event.preventDefault()
          return
        }
        const first = focusable[0]
        const last = focusable[focusable.length - 1]
        const active = document.activeElement
        if (!root.contains(active)) {
          event.preventDefault()
          first.focus()
        } else if (event.shiftKey && active === first) {
          event.preventDefault()
          last.focus()
        } else if (!event.shiftKey && active === last) {
          event.preventDefault()
          first.focus()
        }
      }

      const sessions = request === null ? [] : request.sessions
      const titleById = new Map(sessions.map(item => [item.sessionId, item.title]))

      const confirm = async () => {
        if (busy || request === null) return
        dialog.patch({ busy: true, error: null, failures: [] })
        try {
          const results = []
          const CHUNK = 200
          for (let index = 0; index < sessions.length; index += CHUNK) {
            const chunk = sessions.slice(index, index + CHUNK)
            const result = await requestJson(DELETE_ROUTE, {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({ sessionIds: chunk.map(item => item.sessionId) }),
            })
            const chunkResults = Array.isArray(result && result.results) ? result.results : []
            if (chunkResults.length !== chunk.length) {
              throw Object.assign(new Error('Unexpected response from the Host'), { code: 'internal' })
            }
            results.push(...chunkResults)
          }
          const failed = results.filter(item => !item || !item.ok)
          const succeeded = results.filter(item => item && item.ok)
          const warnings = succeeded.reduce((total, item) => total + (Array.isArray(item.warnings) ? item.warnings.length : 0), 0)
          if (succeeded.length > 0) notifySessionsChanged()
          const successNotice = () => dialog.showNotice(warnings > 0
            ? (succeeded.length === 1
                ? t('notice.deletedWithWarningsOne')
                : t('notice.deletedWithWarningsMany', { n: succeeded.length }))
            : (succeeded.length === 1
                ? t('notice.deletedOne')
                : t('notice.deletedMany', { n: succeeded.length })))
          if (failed.length === 0) {
            dialog.patch({ request: null, busy: false, failures: [], error: null })
            successNotice()
          } else {
            if (succeeded.length > 0) successNotice()
            const failedIds = new Set(failed.map(item => item.sessionId))
            dialog.patch({
              request: { sessions: sessions.filter(item => failedIds.has(item.sessionId)) },
              busy: false,
              failures: failed.map(item => ({
                sessionId: item.sessionId,
                message: errorText(t, item.code, item.message),
              })),
            })
          }
        } catch (failure) {
          dialog.patch({ busy: false, error: errorText(t, failure && failure.code, failure && failure.message ? failure.message : String(failure)) })
        }
      }

      const dialogNode = request === null ? null : h('div', { className: 'dsh-sm-modal-root' },
        h('div', { className: 'dsh-sm-modal-mask', onClick: () => { dialog.close() } }),
        h('div', {
          ref: dialogRef,
          className: 'dsh-sm-modal-dialog',
          role: 'dialog',
          'aria-modal': 'true',
          'aria-labelledby': 'dsh-sm-dialog-title',
          onClick: event => { event.stopPropagation() },
        },
        h('div', { className: 'dsh-sm-modal-header' },
          h('h2', { id: 'dsh-sm-dialog-title', className: 'dsh-sm-modal-title' },
            sessions.length === 1
              ? t('confirm.titleOne')
              : t('confirm.titleMany', { n: sessions.length })),
          h('button', {
            type: 'button',
            className: 'dsh-sm-icon-button',
            'aria-label': t('confirm.close'),
            disabled: busy,
            onClick: () => { dialog.close() },
          }, h(CloseIcon, { size: 14 }))),
        h('p', { className: 'dsh-sm-modal-desc' }, t('confirm.desc')),
        h('ul', { className: 'dsh-sm-modal-list' },
          sessions.map(item => h('li', { key: item.sessionId }, item.title || t('manager.untitled')))),
        error !== null ? h('div', { className: 'dsh-sm-dialog-error', role: 'alert' }, error) : null,
        failures.length > 0 ? h('div', { className: 'dsh-sm-dialog-error', role: 'alert' },
          h('p', { className: 'dsh-sm-dialog-error-title' }, t('confirm.failed')),
          h('ul', { className: 'dsh-sm-dialog-error-list' },
            failures.map(item => h('li', { key: item.sessionId },
              `${titleById.get(item.sessionId) || item.sessionId}: ${item.message}`)))) : null,
        h('div', { className: 'dsh-sm-modal-footer' },
          h('button', {
            type: 'button',
            ref: cancelRef,
            className: 'dsh-sm-btn dsh-sm-btn-outline',
            disabled: busy,
            onClick: () => { dialog.close() },
          }, t('confirm.cancel')),
          h('button', {
            type: 'button',
            className: 'dsh-sm-btn dsh-sm-btn-danger',
            disabled: busy,
            onClick: confirm,
          }, busy ? t('confirm.deleting') : t('confirm.delete')))))

      const noticeNode = notice === null ? null : h('div', { className: 'dsh-sm-toast', role: 'status' }, notice)
      return h(React.Fragment, null,
        dialogNode === null ? null : h(Portal, { onKeyDownCapture }, dialogNode),
        noticeNode === null ? null : h(Portal, null, noticeNode))
    }

    function SessionRow({ session, t, selected, onToggle, onDelete }) {
      const hintId = useId()
      const title = session.title || t('manager.untitled')
      const canDelete = session.canDelete === true
      const location = session.workspaceTitle || session.cwd || t('manager.ungrouped')
      const when = formatWhen(session.updatedAt)
      return h('div', { className: 'dsh-sm-row', role: 'listitem' },
        h('input', {
          type: 'checkbox',
          className: 'dsh-sm-checkbox',
          checked: selected,
          disabled: !canDelete,
          'aria-label': t('manager.selectSession', { title }),
          onChange: onToggle,
        }),
        h('div', { className: 'dsh-sm-row-main' },
          h('div', { className: 'dsh-sm-row-title' },
            h('span', { className: 'dsh-sm-row-name', title }, title),
            session.live ? h('span', { className: 'dsh-sm-badge dsh-sm-badge-live' },
              session.running ? t('manager.runningBadge') : t('manager.liveBadge')) : null,
            session.archived ? h('span', { className: 'dsh-sm-badge' }, t('manager.archivedBadge')) : null,
            session.pinned ? h('span', { className: 'dsh-sm-badge' }, t('manager.pinnedBadge')) : null),
          h('div', { className: 'dsh-sm-row-meta' },
            h('span', { className: 'dsh-sm-meta-workspace', title: location }, location),
            h('span', { className: 'dsh-sm-sep', 'aria-hidden': true }, '·'),
            h('span', { className: 'dsh-sm-meta-id', title: session.sessionId }, session.sessionId),
            when === '' ? null : h(React.Fragment, null,
              h('span', { className: 'dsh-sm-sep', 'aria-hidden': true }, '·'),
              h('span', null, when))),
          canDelete ? null : h('span', { id: hintId, className: 'dsh-sm-row-hint' }, t('manager.liveHint'))),
        h('button', {
          type: 'button',
          className: 'dsh-sm-btn dsh-sm-btn-sm dsh-sm-btn-danger-outline dsh-sm-row-delete',
          disabled: !canDelete,
          title: canDelete ? t('manager.delete') : t('manager.liveHint'),
          'aria-label': t('manager.deleteSession', { title }),
          'aria-describedby': canDelete ? undefined : hintId,
          onClick: onDelete,
        }, t('manager.delete')))
    }

    function SessionManagerPage({ t }) {
      const [state, setState] = useState({ status: 'loading', sessions: [], error: null })
      const [query, setQuery] = useState('')
      const [selected, setSelected] = useState(() => new Set())
      const loadSeq = useRef(0)
      const selectAllRef = useRef(null)

      const load = useCallback(() => {
        const seq = ++loadSeq.current
        setState(previous => ({
          status: previous.sessions.length === 0 ? 'loading' : 'refreshing',
          sessions: previous.sessions,
          error: null,
        }))
        requestJson(LIST_ROUTE, { method: 'GET', headers: { accept: 'application/json' } }).then((data) => {
          if (seq !== loadSeq.current) return
          const sessions = Array.isArray(data && data.sessions) ? data.sessions : []
          setState({ status: 'ready', sessions, error: null })
          setSelected(previous => {
            const next = new Set()
            for (const id of previous) {
              const found = sessions.find(session => session.sessionId === id)
              if (found && found.canDelete === true) next.add(id)
            }
            return next
          })
        }).catch((failure) => {
          if (seq !== loadSeq.current) return
          const message = failure && failure.code === 'forbidden'
            ? errorText(t, 'forbidden')
            : failure && failure.code === 'network'
              ? errorText(t, 'network')
              : t('errors.listFailed', { message: failure && failure.message ? failure.message : String(failure) })
          setState(previous => ({
            status: 'error',
            sessions: previous.sessions,
            error: message,
          }))
        })
      }, [t])

      useEffect(() => {
        load()
        return () => { loadSeq.current += 1 }
      }, [load])

      useEffect(() => onSessionsChanged(() => { load() }), [load])

      const filtered = useMemo(() => {
        const needle = query.trim().toLowerCase()
        if (needle === '') return state.sessions
        return state.sessions.filter((session) => {
          const haystack = [session.title, session.workspaceTitle, session.cwd, session.sessionId]
            .filter(value => typeof value === 'string')
            .join('\n')
            .toLowerCase()
          return haystack.includes(needle)
        })
      }, [state.sessions, query])

      const deletable = filtered.filter(session => session.canDelete === true)
      const allSelected = deletable.length > 0 && deletable.every(session => selected.has(session.sessionId))
      const someSelected = deletable.some(session => selected.has(session.sessionId))

      useEffect(() => {
        if (selectAllRef.current !== null) selectAllRef.current.indeterminate = someSelected && !allSelected
      }, [someSelected, allSelected])

      const toggle = (sessionId) => {
        setSelected(previous => {
          const next = new Set(previous)
          if (next.has(sessionId)) next.delete(sessionId)
          else next.add(sessionId)
          return next
        })
      }

      const toggleAll = () => {
        setSelected(previous => {
          const next = new Set(previous)
          if (allSelected) {
            for (const session of deletable) next.delete(session.sessionId)
          } else {
            for (const session of deletable) next.add(session.sessionId)
          }
          return next
        })
      }

      const deleteSelected = () => {
        const chosen = state.sessions.filter(session => selected.has(session.sessionId)
          && session.canDelete === true)
        if (chosen.length === 0) return
        dialog.open(chosen.map(session => ({
          sessionId: session.sessionId,
          title: session.title || t('manager.untitled'),
        })))
      }

      const deleteOne = (session) => {
        dialog.open([{ sessionId: session.sessionId, title: session.title || t('manager.untitled') }])
      }

      const busy = state.status === 'loading' || state.status === 'refreshing'

      let body = null
      if (state.status === 'loading' && state.sessions.length === 0) {
        body = h('div', { className: 'dsh-sm-empty', role: 'status' }, t('manager.loading'))
      } else if (filtered.length === 0) {
        if (state.sessions.length > 0) {
          body = h('div', { className: 'dsh-sm-empty', role: 'status' }, t('manager.empty'))
        } else if (state.status !== 'error') {
          body = h('div', { className: 'dsh-sm-empty', role: 'status' }, t('manager.emptyAll'))
        }
      } else {
        body = h('div', { className: 'dsh-sm-list', role: 'list' },
          filtered.map(session => h(SessionRow, {
            key: session.sessionId,
            session,
            t,
            selected: selected.has(session.sessionId),
            onToggle: () => { toggle(session.sessionId) },
            onDelete: () => { deleteOne(session) },
          })))
      }

      return h('div', { className: 'dsh-sm-page' },
        h('div', { className: 'dsh-sm-page-inner' },
          h('header', { className: 'dsh-sm-header' },
            h('div', null,
              h('h1', { className: 'dsh-sm-title' }, t('manager.title')),
              h('p', { className: 'dsh-sm-subtitle' }, t('manager.description'))),
            h('button', {
              type: 'button',
              className: 'dsh-sm-btn dsh-sm-btn-sm dsh-sm-btn-outline',
              disabled: busy,
              onClick: load,
            }, busy ? t('manager.refreshing') : t('manager.refresh'))),
          h('div', { className: 'dsh-sm-toolbar' },
            h('input', {
              className: 'dsh-sm-search',
              type: 'search',
              value: query,
              placeholder: t('manager.searchPlaceholder'),
              'aria-label': t('manager.searchPlaceholder'),
              onChange: event => {
                setQuery(event.target.value)
                setSelected(new Set())
              },
            }),
            h('div', { className: 'dsh-sm-toolbar-actions' },
              h('label', { className: 'dsh-sm-selectall' },
                h('input', {
                  ref: selectAllRef,
                  className: 'dsh-sm-checkbox',
                  type: 'checkbox',
                  checked: allSelected,
                  disabled: deletable.length === 0,
                  onChange: toggleAll,
                }),
                h('span', null, t('manager.selectAll'))),
              h('button', {
                type: 'button',
                className: 'dsh-sm-btn dsh-sm-btn-sm dsh-sm-btn-danger-outline',
                disabled: selected.size === 0,
                onClick: deleteSelected,
              }, t('manager.deleteSelected', { n: selected.size })))),
          state.error === null ? null : h('div', { className: 'dsh-sm-alert', role: 'alert' },
            h('span', null, state.error),
            h('button', {
              type: 'button',
              className: 'dsh-sm-btn dsh-sm-btn-sm dsh-sm-btn-outline',
              onClick: load,
            }, t('manager.retry'))),
          body,
          state.status === 'ready' && filtered.length > 0
            ? h('p', { className: 'dsh-sm-footnote' },
                filtered.length === 1 ? t('manager.countOne') : t('manager.count', { n: filtered.length }))
            : null))
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'session-manager: dictionaries')
        ctx.effect(() => {
          const style = document.createElement('style')
          style.setAttribute('data-session-manager', '')
          style.textContent = STYLE
          document.head.appendChild(style)
          return () => { style.remove() }
        }, 'session-manager: styles')
        ctx.effect(() => () => { dialog.dispose() }, 'session-manager: dialog')
        const t = ctx.locale.bind(NS)

        ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
          name: 'sidebar.panellist',
          id: PANEL_ID,
          order: 10,
          label: () => t('panel.label'),
          locale: NS,
        }, SessionsPanelIcon))

        ctx.slots.inject('main', () => ctx.slots.register({
          name: 'main',
          key: PANEL_ID,
          locale: NS,
        }, SessionManagerPage))

        ctx.slots.inject('shell.overlay', () => ctx.slots.register({
          name: 'shell.overlay',
          id: 'session-manager.confirm',
          locale: NS,
        }, ConfirmOverlay))

        ctx.slots.inject('sidebar.workspaces.session.menu.item', () => ctx.slots.register({
          name: 'sidebar.workspaces.session.menu.item',
          id: 'session-manager.delete',
          order: 500,
          locale: NS,
        }, SessionMenuItem))
      },
    }
  },
})
