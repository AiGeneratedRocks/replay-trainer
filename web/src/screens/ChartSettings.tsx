import { useState } from 'react'
import { Button } from '@astryxdesign/core/Button'
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog'
import { DropdownMenu } from '@astryxdesign/core/DropdownMenu'
import { useMediaQuery } from '@astryxdesign/core/hooks'
import { HStack, Layout, LayoutContent, LayoutFooter, VStack } from '@astryxdesign/core/Layout'
import { SideNav, SideNavItem } from '@astryxdesign/core/SideNav'
import { Tab, TabList } from '@astryxdesign/core/TabList'
import { SchemaPane } from './SchemaForm'

export function ChartSettings({ tab, onClose }: { tab: string; onClose: () => void }) {
  const narrow = useMediaQuery('(max-width: 640px)')
  const [tabId, setTabId] = useState(tab)
  const [schema, setSchema] = useState<ChartSchema | null>(() => window.TVSET?.schema(tab) ?? null)
  const [templates, setTemplates] = useState<ChartTemplate[]>(() => window.TVSET?.templates() ?? [])
  const view = schema ?? window.TVSET?.schema(tabId) ?? null

  function pick(next: string) {
    setTabId(next)
    const fresh = window.TVSET?.schema(next)
    if (fresh) setSchema(fresh)
  }

  function onCommit(id: string, value: ChartValue) {
    const next = window.TVSET?.set(id, value)
    if (next) setSchema(next)
  }

  function saveAs() {
    const name = window.prompt('Template name', 'My chart')
    if (!name || !name.trim()) return
    setTemplates(window.TVSET?.saveTemplate(name.trim()) ?? [])
  }

  function applyTpl(name: string) {
    const next = window.TVSET?.applyTemplate(name)
    if (next) setSchema(next)
    setTemplates(window.TVSET?.templates() ?? [])
  }

  if (!view) return null

  const items = [
    { id: 'save', label: 'Save as…', onClick: saveAs },
    { id: 'defaults', label: 'Apply defaults', onClick: () => applyTpl('defaults') },
    { type: 'divider' as const },
    ...(templates.length
      ? templates.map((tpl, index) => ({ id: `apply-${index}`, label: tpl.name, onClick: () => applyTpl(tpl.name) }))
      : [{ id: 'none', label: 'No saved templates yet', isDisabled: true, onClick: () => {} }]),
    ...(templates.length
      ? [{ type: 'divider' as const }, ...templates.map((tpl, index) => ({ id: `del-${index}`, label: `Delete ${tpl.name}`, onClick: () => setTemplates(window.TVSET?.deleteTemplate(tpl.name) ?? []) }))]
      : []),
  ]

  const tabs = narrow
    ? (
      <TabList id="setTabs" role="tablist" value={tabId} onChange={pick} size="sm" hasDivider overflow="scroll">
        {view.tabs.map((item) => <Tab key={item.id} value={item.id} label={item.name} data-tab={item.id} panelId="setPane" />)}
      </TabList>
    )
    : (
      <SideNav id="setTabs" aria-label="Chart settings sections">
        {view.tabs.map((item) => (
          <SideNavItem key={item.id} label={item.name} data-tab={item.id} isSelected={item.id === tabId} onClick={() => pick(item.id)} />
        ))}
      </SideNav>
    )

  const pane = <SchemaPane sections={view.sections} onCommit={onCommit} />

  return (
    <Dialog
      id="chartSettings"
      isOpen
      onOpenChange={(open) => { if (!open) onClose() }}
      purpose="form"
      width={760}
      maxHeight="calc(100dvh - var(--spacing-6))"
    >
      <Layout
        header={
          <DialogHeader
            title="Chart settings"
            subtitle="Same tabs as TradingView Supercharts. Changes apply immediately and sync to your other devices."
            onOpenChange={() => onClose()}
          />
        }
        content={
          <LayoutContent isScrollable>
            <VStack id="chartSet" gap={3} width="100%">
              {narrow ? <VStack gap={3}>{tabs}{pane}</VStack> : <HStack gap={4} vAlign="stretch" width="100%">{tabs}{pane}</HStack>}
            </VStack>
          </LayoutContent>
        }
        footer={
          <LayoutFooter hasDivider>
            <HStack width="100%" hAlign="between" vAlign="center" gap={2} wrap="wrap">
              <DropdownMenu
                presentation="adaptive"
                button={{ id: 'setTpl', label: 'Template', variant: 'secondary', size: 'sm' }}
                items={items}
              />
              <Button id="chartSetDone" label="Done" variant="primary" onClick={onClose} />
            </HStack>
          </LayoutFooter>
        }
      />
    </Dialog>
  )
}
