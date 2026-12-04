import type { ComponentProps, ComponentType } from 'react'
import { useState } from 'react'
import { Button } from '@astryxdesign/core/Button'
import { Card } from '@astryxdesign/core/Card'
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog'
import { Grid } from '@astryxdesign/core/Grid'
import { Icon } from '@astryxdesign/core/Icon'
import { HStack, Layout, LayoutContent, VStack } from '@astryxdesign/core/Layout'
import { Selector } from '@astryxdesign/core/Selector'
import { Table, pixel, proportional, type TableColumn, type TablePlugin } from '@astryxdesign/core/Table'
import { Text } from '@astryxdesign/core/Text'

type Tone = AnaTone

const FILTERS: { key: keyof AnaFilters; placeholder: string }[] = [
  { key: 'sym', placeholder: 'All instruments' },
  { key: 'setup', placeholder: 'All setups' },
  { key: 'side', placeholder: 'Long & short' },
  { key: 'result', placeholder: 'Wins & losses' },
  { key: 'mistake', placeholder: 'Any mistake' },
]

const GROUPS: { key: keyof AnalyticsData['tables']; title: string }[] = [
  { key: 'setup', title: 'By setup' },
  { key: 'sym', title: 'By instrument' },
  { key: 'emotion', title: 'By emotion' },
  { key: 'mistake', title: 'By mistake' },
]

let savedFilters: AnaFilters = {}

function toneColor(tone: Tone): 'up' | 'down' | 'primary' {
  if (tone === 'up') return 'up'
  if (tone === 'down') return 'down'
  return 'primary'
}

function Stat({ label, value, tone }: AnaStat) {
  return (
    <VStack gap={1}>
      <Text type="supporting" color="secondary">{label}</Text>
      <Text weight="bold" hasTabularNumbers color={toneColor(tone)}>{value}</Text>
    </VStack>
  )
}

const Curve = VStack as ComponentType<ComponentProps<typeof VStack> & {
  dangerouslySetInnerHTML?: { __html: string }
}>

function HourBars({ hours }: { hours: AnaHour[] }) {
  return (
    <svg viewBox="0 0 240 88" width="100%" role="img" aria-label="Profit by hour of entry">
      <line x1="0" x2="240" y1="40" y2="40" stroke="var(--color-border)" />
      {hours.map((bar) => {
        const height = bar.pct * 32
        const x = bar.hour * 10 + 1.5
        const y = bar.up ? 40 - height : 40
        return (
          <g key={bar.hour}>
            <title>{bar.title}</title>
            {height > 0 ? (
              <rect x={x} y={y} width={7} height={height} rx={1} fill={bar.up ? 'var(--color-text-success)' : 'var(--color-text-error)'} />
            ) : null}
            {bar.label ? (
              <text x={bar.hour * 10 + 5} y={82} textAnchor="middle" fill="var(--color-text-secondary)" fontSize="9">{bar.label}</text>
            ) : null}
          </g>
        )
      })}
    </svg>
  )
}

const groupColumns: TableColumn<AnaGroupRow>[] = [
  { key: 'key', header: '', width: proportional(2, { minWidth: 120 }) },
  { key: 'n', header: 'Trades', align: 'end', width: pixel(88) },
  { key: 'win', header: 'Win', align: 'end', width: pixel(64) },
  { key: 'net', header: 'Net', align: 'end', width: pixel(96), renderCell: (row) => <Text weight="semibold" hasTabularNumbers color={toneColor(row.netTone)}>{row.net}</Text> },
  { key: 'exp', header: 'Exp.', align: 'end', width: pixel(96), renderCell: (row) => <Text weight="semibold" hasTabularNumbers color={toneColor(row.expTone)}>{row.exp}</Text> },
]

function tradeColumns(onOpenTrade: (uid: string) => void): TableColumn<AnaTradeRow>[] {
  return [
    { key: 'id', header: '#', width: pixel(48) },
    { key: 'sym', header: 'Symbol', width: pixel(96) },
    { key: 'side', header: 'Side', width: pixel(72), renderCell: (row) => <Text weight="semibold" color={toneColor(row.sideTone)}>{row.side}</Text> },
    { key: 'exit', header: 'Exit time', width: pixel(176) },
    {
      key: 'setup',
      header: 'Setup',
      width: proportional(2, { minWidth: 140 }),
      renderCell: (row) => (
        <Text>
          {row.setup}
          {row.mistakes > 0 ? ` ${row.mistakes} mistake${row.mistakes > 1 ? 's' : ''}` : ''}
        </Text>
      ),
    },
    { key: 'pnl', header: 'P&L', align: 'end', width: pixel(96), renderCell: (row) => <Text weight="semibold" hasTabularNumbers color={toneColor(row.pnlTone)}>{row.pnl}</Text> },
    { key: 'r', header: 'R', align: 'end', width: pixel(56) },
    {
      key: 'journal',
      header: '',
      width: pixel(104),
      renderCell: (row) => (
        <Button label="Journal" size="sm" variant="ghost" onClick={(event) => { event.stopPropagation(); onOpenTrade(row.uid) }} />
      ),
    },
  ]
}

export function Analytics({ onOpenTrade, onClose }: { onOpenTrade: (uid: string) => void; onClose: () => void }) {
  const [filters, setFilters] = useState(savedFilters)
  const data = window.__rt?.analyticsData(filters) ?? null
  if (!data) return null

  function setFilter(key: keyof AnaFilters, value: string | null) {
    const next: AnaFilters = { ...filters }
    if (value) next[key] = value
    else delete next[key]
    savedFilters = next
    setFilters(next)
  }

  const openRow: TablePlugin<AnaTradeRow> = {
    transformBodyRow(props, item) {
      return {
        ...props,
        htmlProps: {
          ...props.htmlProps,
          'data-uid': item.uid,
          onClick: () => onOpenTrade(item.uid),
        },
      }
    },
  }

  return (
    <Dialog
      id="anaModal"
      isOpen
      onOpenChange={(open) => { if (!open) onClose() }}
      purpose="info"
      width={1100}
      maxHeight="calc(100dvh - var(--spacing-6))"
    >
      <Layout
        header={
          <DialogHeader
            title="Analytics"
            subtitle="Every trade across all sessions. Click a trade to tag it and see its screenshots."
            endContent={<Button id="anaClose" label="Close" isIconOnly variant="ghost" icon={<Icon icon="close" />} onClick={onClose} />}
          />
        }
        content={
          <LayoutContent isScrollable>
            <VStack id="anaBody" gap={3}>
              <Grid columns={{ minWidth: 150, max: 5 }} gap={2}>
                {FILTERS.map((item) => (
                  <Selector
                    key={item.key}
                    id={`anaF-${item.key}`}
                    data-f={item.key}
                    label={item.placeholder}
                    isLabelHidden
                    hasClear
                    size="sm"
                    placeholder={item.placeholder}
                    value={filters[item.key] ?? null}
                    options={data.filters[item.key]}
                    onChange={(value) => setFilter(item.key, value)}
                  />
                ))}
              </Grid>
              <Text id="anaCount" type="supporting" color="secondary">{data.countText}</Text>
              <Card variant="muted" padding={2}>
                <Grid id="anaKpis" columns={{ minWidth: 140, max: 5 }} gap={2}>
                  {data.kpis.map((item) => <Stat key={item.label} {...item} />)}
                </Grid>
              </Card>
              <Card variant="muted" padding={2}>
                <Grid id="anaCosts" columns={{ minWidth: 120, max: 5 }} gap={2}>
                  {data.costs.map((item) => <Stat key={item.label} {...item} />)}
                </Grid>
              </Card>
              <Card variant="muted" padding={2}>
                <VStack gap={1}>
                  <HStack hAlign="between" vAlign="center" wrap="wrap" gap={2}>
                    <Text type="label" color="secondary">Equity curve</Text>
                    <Text type="supporting" color="secondary">Cumulative P&L by trade</Text>
                  </HStack>
                  <Curve width="100%" dangerouslySetInnerHTML={{ __html: data.equitySvg }} />
                </VStack>
              </Card>
              <Grid columns={{ minWidth: 280, max: 2 }} gap={3}>
                {GROUPS.map((group) => (
                  <VStack key={group.key} gap={1}>
                    <Text type="label">{group.title}</Text>
                    <Table
                      aria-label={group.title}
                      data={data.tables[group.key]}
                      columns={groupColumns}
                      idKey="key"
                      emptyState={<Text type="supporting" color="secondary">No data</Text>}
                    />
                  </VStack>
                ))}
              </Grid>
              <VStack gap={1}>
                <Text type="label">By hour of entry ({data.tz})</Text>
                {data.hasHours ? <HourBars hours={data.hours} /> : <Text type="supporting" color="secondary">No data</Text>}
              </VStack>
              <VStack gap={1}>
                <Text type="label">Trades</Text>
                <Table
                  id="anaTrades"
                  aria-label="Trades"
                  data={data.trades}
                  columns={tradeColumns(onOpenTrade)}
                  idKey="uid"
                  hasHover
                  plugins={{ openRow }}
                  emptyState={<Text type="supporting" color="secondary">No trades</Text>}
                />
              </VStack>
            </VStack>
          </LayoutContent>
        }
      />
    </Dialog>
  )
}
