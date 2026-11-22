import { useState } from 'react'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { BrowserRouter, createMemoryRouter, Link, Outlet, RouterProvider, useLocation } from 'react-router-dom'
import { LS_KEYS } from '../../../../utils/localStorageKeys'
import { SettingsDraftBoundary } from '../../components/SettingsDraftBoundary'
import { SettingsTabBar } from '../../components/SettingsTabBar'
import { useSettingsDraftRegistration } from '../../context/SettingsDraftContext'
import { SettingsTabId, useSettingsTab } from '../useSettingsTab'

function Harness() {
  const { activeTab, selectTab } = useSettingsTab()
  return (
    <>
      <output data-testid="active">{activeTab}</output>
      {(['workflows', 'prompt', 'dialogue', 'translation', 'system'] as SettingsTabId[]).map((tab) => (
        <button key={tab} onClick={() => selectTab(tab)}>{tab}</button>
      ))}
    </>
  )
}

function mountAt(hash = '', search = '') {
  window.history.replaceState({}, '', `/settings${search}${hash}`)
  return render(<BrowserRouter><Harness /></BrowserRouter>)
}

afterEach(() => {
  window.localStorage.clear()
  vi.restoreAllMocks()
})

describe('useSettingsTab', () => {
  it.each(['workflows', 'prompt', 'dialogue', 'translation', 'system'] as const)(
    'uses a valid initial hash: #%s', async (tab) => {
      mountAt(`#${tab}`, '?mode=advanced')
      await waitFor(() => expect(screen.getByTestId('active').textContent).toBe(tab))
      expect(window.location.hash).toBe(`#${tab}`)
      expect(window.location.search).toBe('?mode=advanced')
      expect(window.localStorage.getItem(LS_KEYS.SETTINGS_ACTIVE_TAB)).toBe(tab)
    },
  )

  it('prefers the hash over saved state and normalizes an invalid hash', async () => {
    window.localStorage.setItem(LS_KEYS.SETTINGS_ACTIVE_TAB, 'prompt')
    mountAt('#unknown', '?keep=1')
    await waitFor(() => expect(window.location.hash).toBe('#prompt'))
    expect(window.location.search).toBe('?keep=1')
    expect(screen.getByTestId('active').textContent).toBe('prompt')
  })

  it('uses saved state for an empty initial hash', async () => {
    window.localStorage.setItem(LS_KEYS.SETTINGS_ACTIVE_TAB, 'system')
    mountAt()
    await waitFor(() => expect(window.location.hash).toBe('#system'))
    expect(screen.getByTestId('active').textContent).toBe('system')
  })

  it('defaults to workflows when the initial hash and saved value are invalid', async () => {
    window.localStorage.setItem(LS_KEYS.SETTINGS_ACTIVE_TAB, 'not-a-tab')
    mountAt()
    await waitFor(() => expect(window.location.hash).toBe('#workflows'))
    expect(screen.getByTestId('active').textContent).toBe('workflows')
  })

  it('pushes different selections, avoids duplicate selection, and retains search', async () => {
    mountAt('#workflows', '?x=1')
    await waitFor(() => expect(screen.getByTestId('active').textContent).toBe('workflows'))
    const initialLength = window.history.length
    fireEvent.click(screen.getByRole('button', { name: 'workflows' }))
    expect(window.history.length).toBe(initialLength)
    fireEvent.click(screen.getByRole('button', { name: 'prompt' }))
    await waitFor(() => expect(window.location.hash).toBe('#prompt'))
    expect(window.location.search).toBe('?x=1')
    window.history.back()
    await waitFor(() => expect(window.location.hash).toBe('#workflows'))
    expect(window.localStorage.getItem(LS_KEYS.SETTINGS_ACTIVE_TAB)).toBe('workflows')
  })

  it('keeps URL behavior working when localStorage throws', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new DOMException('blocked', 'SecurityError') })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new DOMException('blocked', 'SecurityError') })
    mountAt('#dialogue')
    await waitFor(() => expect(screen.getByTestId('active').textContent).toBe('dialogue'))
    fireEvent.click(screen.getByRole('button', { name: 'translation' }))
    await waitFor(() => expect(window.location.hash).toBe('#translation'))
  })

  it('[REQ-365/AC-10] persists the active tab to prompt-surgeon-settings-active-tab on every selection', async () => {
    expect(LS_KEYS.SETTINGS_ACTIVE_TAB).toBe('prompt-surgeon-settings-active-tab')
    mountAt('#workflows')
    await waitFor(() => expect(screen.getByTestId('active').textContent).toBe('workflows'))
    for (const tab of ['prompt', 'dialogue', 'translation', 'system'] as const) {
      fireEvent.click(screen.getByRole('button', { name: tab }))
      await waitFor(() => expect(screen.getByTestId('active').textContent).toBe(tab))
      expect(window.localStorage.getItem('prompt-surgeon-settings-active-tab')).toBe(tab)
    }
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('quota') })
    fireEvent.click(screen.getByRole('button', { name: 'prompt' }))
    await waitFor(() => expect(screen.getByTestId('active').textContent).toBe('prompt'))
  })

  it('replaces an empty hash after initial navigation with workflows', async () => {
    mountAt('#system')
    await waitFor(() => expect(screen.getByTestId('active').textContent).toBe('system'))
    act(() => {
      window.history.replaceState({}, '', '/settings?keep=2')
      window.dispatchEvent(new PopStateEvent('popstate'))
    })
    await waitFor(() => expect(window.location.hash).toBe('#workflows'))
    expect(window.location.search).toBe('?keep=2')
  })

  it('[REQ-381/AC-12] 768/1024/1280px: desktop layout, Settings hash history and History navigation work', async () => {
    function LayoutShell() {
      const location = useLocation()
      return (
        <div>
          <nav aria-label="Primary navigation">
            <Link to="/settings" aria-current={location.pathname === '/settings' ? 'page' : undefined}>Settings</Link>
            <Link to="/history" aria-current={location.pathname === '/history' ? 'page' : undefined}>History</Link>
          </nav>
          <Outlet />
        </div>
      )
    }

    function DesktopSettingsView() {
      const { activeTab, selectTab } = useSettingsTab()
      const reg = useSettingsDraftRegistration('prompt-draft', { cancelQueued: () => {}, discardLocal: () => {} })
      const [draft, setDraft] = useState('')
      return (
        <>
          <SettingsTabBar activeTab={activeTab} onSelect={selectTab} />
          <div id="settings-panel-prompt" hidden={activeTab !== 'prompt'}>
            <input
              aria-label="prompt draft"
              value={draft}
              onChange={(e) => {
                setDraft(e.target.value)
                reg.update({ dirty: true, invalid: false, failed: false, queued: false, inFlight: false })
              }}
            />
          </div>
          <div id="settings-panel-translation" hidden={activeTab !== 'translation'}>translation</div>
        </>
      )
    }

    const router = createMemoryRouter([
      {
        element: <LayoutShell />,
        children: [
          { path: '/settings', element: <SettingsDraftBoundary><DesktopSettingsView /></SettingsDraftBoundary> },
          { path: '/history', element: <div>History Page</div> },
        ],
      },
    ], { initialEntries: ['/settings#workflows'] })
    render(<RouterProvider router={router} />)

    const tabs = screen.getByRole('tablist', { name: '設定カテゴリー' })
    expect(tabs).toHaveClass('md:grid', 'md:grid-cols-5')
    expect(within(tabs).getByRole('tab', { name: 'ワークフロー・モデル' })).toBeInTheDocument()

    fireEvent.click(within(tabs).getByRole('tab', { name: 'プロンプト支援' }))
    await waitFor(() => expect(router.state.location.hash).toBe('#prompt'))
    fireEvent.click(within(tabs).getByRole('tab', { name: '翻訳' }))
    await waitFor(() => expect(router.state.location.hash).toBe('#translation'))

    await act(async () => { await router.navigate(-1) })
    await waitFor(() => expect(document.getElementById('settings-panel-prompt')).not.toHaveAttribute('hidden'))
    await act(async () => { await router.navigate(1) })
    await waitFor(() => expect(document.getElementById('settings-panel-translation')).not.toHaveAttribute('hidden'))

    const nav = screen.getByRole('navigation', { name: 'Primary navigation' })
    fireEvent.click(within(nav).getByRole('link', { name: 'History' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/history'))
    expect(within(nav).getByRole('link', { name: 'History' })).toHaveAttribute('aria-current', 'page')

    fireEvent.click(within(nav).getByRole('link', { name: 'Settings' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/settings'))
    fireEvent.click(within(screen.getByRole('tablist', { name: '設定カテゴリー' })).getByRole('tab', { name: 'プロンプト支援' }))
    const draftInput = screen.getByLabelText('prompt draft')
    fireEvent.change(draftInput, { target: { value: '離脱確認draft' } })

    fireEvent.click(within(nav).getByRole('link', { name: 'History' }))
    const guard = await screen.findByRole('dialog', { name: '未保存の設定' })
    fireEvent.click(within(guard).getByRole('button', { name: 'キャンセル' }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: '未保存の設定' })).toBeNull())
    expect(draftInput).toHaveValue('離脱確認draft')

    fireEvent.click(within(nav).getByRole('link', { name: 'History' }))
    const leaveGuard = await screen.findByRole('dialog', { name: '未保存の設定' })
    fireEvent.click(within(leaveGuard).getByRole('button', { name: '変更を破棄して移動' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/history'))
  })
})
