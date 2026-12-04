import { useState } from 'react'
import { Button } from '@astryxdesign/core/Button'
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog'
import { DropdownMenu } from '@astryxdesign/core/DropdownMenu'
import { Field } from '@astryxdesign/core/Field'
import { useMediaQuery } from '@astryxdesign/core/hooks'
import { HStack, Layout, LayoutContent, LayoutFooter, VStack } from '@astryxdesign/core/Layout'
import { NumberInput } from '@astryxdesign/core/NumberInput'
import { SegmentedControl, SegmentedControlItem } from '@astryxdesign/core/SegmentedControl'
import { Selector } from '@astryxdesign/core/Selector'
import { SideNav, SideNavItem } from '@astryxdesign/core/SideNav'
import { Switch } from '@astryxdesign/core/Switch'
import { Tab, TabList } from '@astryxdesign/core/TabList'
import { Text } from '@astryxdesign/core/Text'

function commit(id: string, value: ChartValue, setSchema: (schema: ChartSchema) => void) {
  const next = window.TVSET?.set(id, value)
  if (next) setSchema(next)
}

function Control({ control, onCommit }: { control: ChartControl; onCommit: (id: string, value: ChartValue) => void }) {
  if (control.type === 'checkbox') {
    return (
      <Switch
        id={control.id}
        label={control.label || 'On'}
        isLabelHidden={!control.label}
        value={control.value === true}
        size="sm"
        onChange={(checked) => onCommit(control.id, checked)}
      />
    )
  }
  if (control.type === 'color') {
    return (
      <HStack gap={1} vAlign="center">
        {control.label ? <Text type="supporting" color="secondary">{control.label}</Text> : null}
        <Field label={control.label || 'Colour'} inputID={control.id} isLabelHidden width={48}>
          <input
            id={control.id}
            type="color"
            value={String(control.value)}
            aria-label={control.label || 'Colour'}
            onChange={(event) => onCommit(control.id, event.currentTarget.value)}
            style={{ width: '100%', height: 'var(--spacing-6)', padding: 0, background: 'transparent' }}
          />
        </Field>
      </HStack>
    )
  }
  if (control.type === 'number') {
    const value = typeof control.value === 'number' ? control.value : Number(control.value)
    return (
      <NumberInput
        id={control.id}
        label={control.label || 'Value'}
        isLabelHidden={!control.label}
        size="sm"
        width={control.label ? 160 : 120}
        value={Number.isFinite(value) ? value : 0}
        min={control.min}
        max={control.max}
        step={control.step}
        onChange={(next) => onCommit(control.id, next)}
      />
    )
  }
  if (control.type === 'select') {
    const selector = (
      <Selector
        id={control.id}
        label={control.label || 'Choice'}
        isLabelHidden={!control.label}
        size="sm"
        width={control.id.indexOf('cm-') === 0 ? 240 : (control.options || []).some((pair) => String(pair[1]).length > 22) ? 320 : 200}
        value={String(control.value)}
        options={(control.options || []).map(([value, label]) => ({ value, label }))}
        onChange={(value) => { if (value != null) onCommit(control.id, value) }}
      />
    )
    if (control.id.indexOf('cm-') !== 0) return selector
    return <VStack data-cm={control.id.slice(3)}>{selector}</VStack>
  }
  if (control.type === 'segmented') {
    return (
      <VStack width="100%">
        <SegmentedControl
          id={control.id}
          label={control.id === 'sprSeg' ? 'Spread' : 'Charts'}
          value={String(control.value)}
          size="sm"
          layout="fill"
          onChange={(value) => onCommit(control.id, value)}
        >
          {(control.options || []).map(([value, label]) => (
            <SegmentedControlItem key={value} value={value} label={label} data-v={value} />
          ))}
        </SegmentedControl>
      </VStack>
    )
  }
  return <Button id={control.id} label={control.label || 'Apply'} size="sm" variant="secondary" onClick={() => onCommit(control.id, true)} />
}

function SettingRow({ row, onCommit }: { row: ChartRow; onCommit: (id: string, value: ChartValue) => void }) {
  if (row.controls.length === 0) {
    const text = row.hint || row.label
    if (!text) return null
    return <Text id={row.label === 'Status' ? 'evStatus' : undefined} type="supporting" color="secondary">{text}</Text>
  }
  const wide = row.controls.some((control) => control.type === 'segmented')
  const controls = (
    <HStack gap={2} vAlign="center" wrap="wrap" width={wide ? '100%' : undefined}>
      {row.controls.map((control) => <Control key={control.id} control={control} onCommit={onCommit} />)}
    </HStack>
  )
  return (
    <VStack gap={1} width="100%">
      <HStack width="100%" hAlign="between" vAlign="center" gap={2} wrap="wrap">
        {row.label ? <Text type="body">{row.label}</Text> : null}
        {wide ? null : controls}
      </HStack>
      {wide ? controls : null}
      {row.hint ? <Text type="supporting" color="secondary">{row.hint}</Text> : null}
    </VStack>
  )
}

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
    commit(id, value, setSchema)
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

  const pane = (
    <VStack id="setPane" gap={4} width="100%">
      {view.sections.map((section) => (
        <VStack key={section.title} gap={2}>
          <Text weight="semibold">{section.title}</Text>
          {section.rows.map((row, index) => <SettingRow key={section.title + index} row={row} onCommit={onCommit} />)}
        </VStack>
      ))}
    </VStack>
  )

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
