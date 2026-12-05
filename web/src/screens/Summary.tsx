import type { ComponentProps, ComponentType } from 'react'
import { flushSync } from 'react-dom'
import { Button } from '@astryxdesign/core/Button'
import { Card } from '@astryxdesign/core/Card'
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog'
import { Grid } from '@astryxdesign/core/Grid'
import { Icon } from '@astryxdesign/core/Icon'
import { HStack, Layout, LayoutContent, LayoutFooter, VStack } from '@astryxdesign/core/Layout'
import { Text } from '@astryxdesign/core/Text'

type Tone = 'up' | 'down' | 'flat'

function toneColor(tone: Tone): 'up' | 'down' | 'primary' {
  if (tone === 'up') return 'up'
  if (tone === 'down') return 'down'
  return 'primary'
}

function Stat({ label, value, tone, big }: { label: string; value: string; tone: Tone; big?: boolean }) {
  return (
    <VStack gap={1}>
      <Text type="supporting" color="secondary">{label}</Text>
      <Text weight="bold" size={big ? '3xl' : 'lg'} hasTabularNumbers color={toneColor(tone)}>{value}</Text>
    </VStack>
  )
}

/** VStack's public props omit raw HTML. The curve markup comes from legacy equitySVG. */
const Curve = VStack as ComponentType<ComponentProps<typeof VStack> & {
  dangerouslySetInnerHTML?: { __html: string }
}>

function EquityCurve({ svg }: { svg: string }) {
  return <Curve id="sumBody" width="100%" dangerouslySetInnerHTML={{ __html: svg }} />
}

export function Summary({ auto, onClose }: { auto: boolean; onClose: () => void }) {
  const data = window.__rt?.summaryData(auto) ?? null
  if (!data) return null

  function again() {
    flushSync(() => onClose())
    const rt = window.__rt
    if (!rt) return
    const p = rt.startModalData().pick
    void rt.start({ pick: { market: p.market, sym: p.sym, session: p.session, gameMode: p.gameMode, mode: 'random', chalOn: p.gameMode === 'challenge' } })
  }

  function menu() {
    flushSync(() => onClose())
    window.__rt?.openStartModal()
  }

  return (
    <Dialog
      id="sumModal"
      isOpen
      onOpenChange={(open) => { if (!open) onClose() }}
      purpose="info"
      width={960}
      maxHeight="calc(100dvh - var(--spacing-6))"
    >
      <Layout
        header={
          <DialogHeader
            title={data.title}
            subtitle={<Text id="sumSub" type="inherit" color="inherit">{data.subtitle}</Text>}
            endContent={<Button id="sumClose" label="Close" isIconOnly variant="ghost" icon={<Icon icon="close" />} onClick={onClose} />}
          />
        }
        content={
          <LayoutContent isScrollable>
            <VStack gap={3}>
              <VStack gap={1}>
                <Text size="lg" weight="bold" color="secondary">Results</Text>
                <Text id="sumPnl" size="4xl" weight="bold" hasTabularNumbers color={toneColor(data.pnlTone)}>{data.pnlText}</Text>
              </VStack>
              <Grid id="sumTiles" columns={{ minWidth: 140, max: 4 }} gap={2}>
                {(data.tiles || data.kpis.slice(0, 4)).map((item) => (
                  <Card key={item.label} variant="muted" padding={3}>
                    <Stat big label={item.label} value={item.value} tone={item.tone} />
                  </Card>
                ))}
              </Grid>
              <Card variant="muted" padding={2}>
                <VStack gap={1}>
                  <Text type="label" color="secondary">Equity curve</Text>
                  <EquityCurve svg={data.equitySvg} />
                </VStack>
              </Card>
              <Card variant="muted" padding={2}>
                <Grid id="costRow" columns={{ minWidth: 120, max: 5 }} gap={2}>
                  {data.costs.map((item) => (
                    <Stat key={item.label} label={item.label} value={item.value} tone={item.tone} />
                  ))}
                </Grid>
              </Card>
              {data.openPosition ? (
                <Text type="supporting" color="secondary">You still have an open position (marked to market in equity).</Text>
              ) : null}
            </VStack>
          </LayoutContent>
        }
        footer={
          <LayoutFooter>
            <HStack gap={2} wrap="wrap" hAlign="between" vAlign="center">
              <HStack gap={2} wrap="wrap">
                <Button id="sumCsv" label="Export CSV" variant="secondary" onClick={() => window.__rt?.exportCsv()} />
                {data.ended ? (
                  <Button id="sumRecap" label="Export Recap Card (9:16)" variant="secondary" onClick={() => window.__rt?.exportRecap()} />
                ) : null}
              </HStack>
              <HStack gap={2} wrap="wrap">
                <Button id="sumKeep" label="Keep playing" variant="ghost" onClick={onClose} />
                <Button id="sumMenu" label="Main menu" variant="secondary" onClick={menu} />
                <Button id="sumAgain" label="Play again" variant="primary" onClick={again} />
              </HStack>
            </HStack>
          </LayoutFooter>
        }
      />
    </Dialog>
  )
}
