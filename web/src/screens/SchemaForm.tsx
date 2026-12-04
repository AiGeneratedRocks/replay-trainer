import { Button } from '@astryxdesign/core/Button'
import { Field } from '@astryxdesign/core/Field'
import { HStack, VStack } from '@astryxdesign/core/Layout'
import { NumberInput } from '@astryxdesign/core/NumberInput'
import { SegmentedControl, SegmentedControlItem } from '@astryxdesign/core/SegmentedControl'
import { Selector } from '@astryxdesign/core/Selector'
import { Switch } from '@astryxdesign/core/Switch'
import { Text } from '@astryxdesign/core/Text'
import { TextInput } from '@astryxdesign/core/TextInput'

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
        statusVariant="tooltip"
        onChange={(next) => onCommit(control.id, next)}
      />
    )
  }
  if (control.type === 'text') {
    return (
      <TextInput
        id={control.id}
        label={control.label || 'Text'}
        isLabelHidden
        size="sm"
        width="100%"
        value={String(control.value ?? '')}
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
  const wide = row.controls.some((control) => control.type === 'segmented' || control.type === 'text')
  const controls = (
    <HStack gap={2} vAlign="center" wrap="wrap" width={wide ? '100%' : undefined}>
      {row.controls.map((control) => <Control key={control.id} control={control} onCommit={onCommit} />)}
    </HStack>
  )
  return (
    <VStack id={row.id ? `row-${row.id}` : undefined} data-lvl={row.id} gap={1} width="100%">
      <HStack width="100%" hAlign="between" vAlign="center" gap={2} wrap="wrap">
        {row.label ? <Text type="body">{row.label}</Text> : null}
        {wide ? null : controls}
      </HStack>
      {wide ? controls : null}
      {row.hint ? <Text type="supporting" color="secondary">{row.hint}</Text> : null}
    </VStack>
  )
}

export function SchemaPane({
  sections,
  onCommit,
  paneId = 'setPane',
}: {
  sections: ChartSchema['sections']
  onCommit: (id: string, value: ChartValue) => void
  paneId?: string
}) {
  return (
    <VStack id={paneId} gap={4} width="100%">
      {sections.map((section, index) => (
        <VStack key={section.id || section.title || String(index)} id={section.id} gap={2} width="100%">
          {section.title ? <Text weight="semibold">{section.title}</Text> : null}
          {section.rows.map((row, rowIndex) => (
            <SettingRow key={(section.id || section.title) + String(rowIndex)} row={row} onCommit={onCommit} />
          ))}
        </VStack>
      ))}
    </VStack>
  )
}
