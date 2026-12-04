import { useState } from 'react'
import { Button } from '@astryxdesign/core/Button'
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog'
import { useMediaQuery } from '@astryxdesign/core/hooks'
import { HStack, Layout, LayoutContent, LayoutFooter, VStack } from '@astryxdesign/core/Layout'
import { Tab, TabList } from '@astryxdesign/core/TabList'
import { SchemaPane } from './SchemaForm'

function ObjectDialog({
  dialogId,
  rootId,
  tabAttr,
  doneId,
  title,
  subtitle,
  tabId,
  tabs,
  sections,
  onPick,
  onCommit,
  onClose,
}: {
  dialogId: string
  rootId: string
  tabAttr: 'data-itab' | 'data-dtab'
  doneId: string
  title: string
  subtitle?: string
  tabId: string
  tabs: { id: string; name: string }[]
  sections: ChartSchema['sections']
  onPick: (tab: string) => void
  onCommit: (id: string, value: ChartValue) => void
  onClose: () => void
}) {
  const narrow = useMediaQuery('(max-width: 640px)')
  return (
    <Dialog
      id={dialogId}
      isOpen
      onOpenChange={(open) => { if (!open) onClose() }}
      purpose="form"
      width={narrow ? '100%' : 460}
      maxHeight="calc(100dvh - var(--spacing-4))"
    >
      <Layout
        header={<DialogHeader title={title} subtitle={subtitle} onOpenChange={() => onClose()} />}
        content={
          <LayoutContent isScrollable>
            <VStack id={rootId} gap={3} width="100%">
              <TabList role="tablist" value={tabId} onChange={onPick} size="sm" hasDivider overflow="scroll">
                {tabs.map((item) => (
                  <Tab
                    key={item.id}
                    value={item.id}
                    label={item.name}
                    panelId={`${rootId}Pane`}
                    {...{ [tabAttr]: item.id }}
                  />
                ))}
              </TabList>
              <SchemaPane sections={sections} onCommit={onCommit} paneId={`${rootId}Pane`} />
            </VStack>
          </LayoutContent>
        }
        footer={
          <LayoutFooter hasDivider>
            <HStack width="100%" hAlign="end">
              <Button id={doneId} label="Done" variant="primary" width={narrow ? '100%' : undefined} onClick={onClose} />
            </HStack>
          </LayoutFooter>
        }
      />
    </Dialog>
  )
}

export function IndicatorSettings({ indKey, tab, onClose }: { indKey: string; tab: string; onClose: () => void }) {
  const [tabId, setTabId] = useState(tab)
  const [schema, setSchema] = useState<ChartSchema | null>(() => window.TVSET?.indSchema(indKey, tab) ?? null)
  const view = schema ?? window.TVSET?.indSchema(indKey, tabId) ?? null

  function pick(next: string) {
    setTabId(next)
    const fresh = window.TVSET?.indSchema(indKey, next)
    if (fresh) setSchema(fresh)
  }

  function onCommit(id: string, value: ChartValue) {
    const next = window.TVSET?.indSet(indKey, id, value)
    if (next) setSchema(next)
  }

  if (!view) return null
  return (
    <ObjectDialog
      dialogId="indicatorSettings"
      rootId="indSet"
      tabAttr="data-itab"
      doneId="indDone"
      title={view.title || 'Indicator'}
      subtitle={view.subtitle}
      tabId={view.tab || tabId}
      tabs={view.tabs}
      sections={view.sections}
      onPick={pick}
      onCommit={onCommit}
      onClose={onClose}
    />
  )
}

export function DrawingSettings({ drawKey, index, tab, onClose }: { drawKey: string; index: number; tab: string; onClose: () => void }) {
  const [tabId, setTabId] = useState(tab)
  const [schema, setSchema] = useState<ChartSchema | null>(() => window.TVSET?.drawSchema(drawKey, index, tab) ?? null)
  const view = schema ?? window.TVSET?.drawSchema(drawKey, index, tabId) ?? null

  function pick(next: string) {
    setTabId(next)
    const fresh = window.TVSET?.drawSchema(drawKey, index, next)
    if (fresh) setSchema(fresh)
  }

  function onCommit(id: string, value: ChartValue) {
    const next = window.TVSET?.drawSet(drawKey, index, id, value)
    if (next) setSchema(next)
  }

  if (!view) return null
  return (
    <ObjectDialog
      dialogId="drawingSettings"
      rootId="drawSet"
      tabAttr="data-dtab"
      doneId="drawDone"
      title={view.title || 'Drawing'}
      subtitle={view.subtitle}
      tabId={view.tab || tabId}
      tabs={view.tabs}
      sections={view.sections}
      onPick={pick}
      onCommit={onCommit}
      onClose={onClose}
    />
  )
}
