import { useSyncExternalStore } from 'react'
import { Badge } from '@astryxdesign/core/Badge'
import { Button } from '@astryxdesign/core/Button'
import { Card } from '@astryxdesign/core/Card'
import { HStack, VStack } from '@astryxdesign/core/Layout'
import { ProgressBar } from '@astryxdesign/core/ProgressBar'
import { SegmentedControl, SegmentedControlItem } from '@astryxdesign/core/SegmentedControl'
import { Text } from '@astryxdesign/core/Text'
import { TextInput } from '@astryxdesign/core/TextInput'

const EMPTY: TicketState = {
  equity: '-', balance: '-', pnl: '-', pnlTone: 'flat', sess: '-', sessTone: 'flat',
  bid: '-', ask: '-', spread: '-', sellLabel: 'SELL', buyLabel: 'BUY',
  type: 'market', limit: '', sizeMode: 'size', size: '1', sizeUnit: '', unitLbl: '',
  presets: [], riskVal: '1', riskMode: 'pct', riskHint: '', stopMode: 'price',
  ptsLabel: 'Pts', usdDisabled: false, sl: '', tp: '', stopPlaceholder: 'price',
  rr: 'Set SL / TP to see risk and R:R', chal: null,
  popped: false, side: false, flatEnabled: false,
}

function subscribe(onStoreChange: () => void): () => void {
  const off = window.__rt?.onTicket?.(onStoreChange)
  return typeof off === 'function' ? off : () => {}
}

function snapshot(): TicketState {
  return window.__rt?.ticketState?.() ?? EMPTY
}

function act(name: string, payload?: Record<string, unknown>) {
  window.__rt?.ticketAction?.(name, payload)
}

function toneColor(tone: TicketTone): 'up' | 'down' | 'primary' {
  if (tone === 'up') return 'up'
  if (tone === 'down') return 'down'
  return 'primary'
}

function statusVariant(status: string): 'info' | 'success' | 'error' | 'neutral' {
  if (status === 'PASSED') return 'success'
  if (status === 'FAILED') return 'error'
  if (status === 'ACTIVE') return 'info'
  return 'neutral'
}

export function Ticket() {
  const view = useSyncExternalStore(subscribe, snapshot, snapshot)
  const chal = view.chal

  return (
    <VStack gap={1} width="100%">
      <Card id="acct" padding={2}>
        <VStack gap={1}>
          <HStack hAlign="between" vAlign="center">
            <Text type="label" color="secondary">Equity</Text>
            <Text id="sEquity" size="lg" weight="bold" hasTabularNumbers>{view.equity}</Text>
          </HStack>
          <HStack gap={2} hAlign="between">
            <VStack gap={0}>
              <Text type="supporting" color="secondary">Balance</Text>
              <Text id="sBalance" weight="semibold" hasTabularNumbers>{view.balance}</Text>
            </VStack>
            <VStack gap={0}>
              <Text type="supporting" color="secondary">Open P&L</Text>
              <Text id="sPnl" weight="semibold" hasTabularNumbers color={toneColor(view.pnlTone)}>{view.pnl}</Text>
            </VStack>
            <VStack gap={0}>
              <Text type="supporting" color="secondary">Session P&L</Text>
              <Text id="sSess" weight="semibold" hasTabularNumbers color={toneColor(view.sessTone)}>{view.sess}</Text>
            </VStack>
          </HStack>
        </VStack>
      </Card>

      {chal ? (
        <Card id="chalCard" padding={2}>
          <VStack gap={1}>
            <HStack hAlign="between" vAlign="center">
              <Text weight="bold">{chal.name}</Text>
              <Badge label={chal.status} variant={statusVariant(chal.status)} />
            </HStack>
            <Text type="supporting" color="secondary">Profit target</Text>
            <Text weight="semibold" hasTabularNumbers color={chal.pnlUp ? 'up' : chal.pnlDown ? 'down' : 'primary'}>{chal.pnlText}</Text>
            <ProgressBar label="Profit target" isLabelHidden value={chal.targetPct} variant="success" />
            {chal.daily ? (
              <VStack gap={1}>
                <HStack hAlign="between">
                  <Text type="supporting" color="secondary">{chal.daily.label}</Text>
                  <Text weight="semibold" hasTabularNumbers>{chal.daily.text}</Text>
                </HStack>
                <ProgressBar label={chal.daily.label} isLabelHidden value={chal.daily.pct} variant={chal.daily.hot ? 'error' : 'warning'} />
              </VStack>
            ) : (
              <HStack hAlign="between">
                <Text type="supporting" color="secondary">Daily loss</Text>
                <Text type="supporting" color="secondary">none</Text>
              </HStack>
            )}
            <HStack hAlign="between">
              <Text type="supporting" color="secondary">Max drawdown {chal.ddLabel}</Text>
              <Text weight="semibold" hasTabularNumbers>{chal.floorText}</Text>
            </HStack>
            <ProgressBar label="Max drawdown" isLabelHidden value={chal.ddPct} variant={chal.ddHot ? 'error' : 'warning'} />
            {chal.consistency ? <Text type="supporting" color="secondary">{chal.consistency}</Text> : null}
            <HStack hAlign="between">
              <Text type="supporting" color="secondary">Trading days</Text>
              <Text weight="semibold" hasTabularNumbers>{chal.days}</Text>
            </HStack>
            {chal.block ? <Text type="supporting" color="secondary">{chal.block}</Text> : null}
            {chal.reason ? <Text type="supporting" color="secondary">{chal.reason}</Text> : null}
            {chal.canClose ? <Button id="chalEnd" label="Close challenge" variant="secondary" width="100%" onClick={() => act('chalEnd')} /> : null}
          </VStack>
        </Card>
      ) : (
        <VStack id="chalCard" hidden />
      )}

      <Card padding={2}>
        <VStack gap={1}>
          <Text id="unitLbl" type="supporting" color="secondary" hidden={!view.unitLbl}>{view.unitLbl || ' '}</Text>
          <SegmentedControl id="ordType" label="Order type" size="sm" layout="fill" value={view.type} onChange={(value) => act('type', { type: value })}>
            <SegmentedControlItem label="Market" value="market" data-ot="market" />
            <SegmentedControlItem label="Limit" value="limit" data-ot="limit" />
            <SegmentedControlItem label="Stop" value="stop" data-ot="stop" />
          </SegmentedControl>
          <HStack gap={1} vAlign="center" width="100%">
            <Button
              id="sell"
              label={view.sellLabel}
              variant="destructive"
              width="100%"
              style={{ flex: '1 1 0', background: 'var(--color-error)', color: 'var(--color-on-error)' }}
              onClick={() => act('order', { side: 'short' })}
            >
              <VStack gap={0}>
                <Text weight="bold">{view.sellLabel}</Text>
                <Text id="bidPx" weight="bold" hasTabularNumbers>{view.bid}</Text>
              </VStack>
            </Button>
            <Text id="sprd" type="supporting" color="secondary" hasTabularNumbers>{view.spread}</Text>
            <Button
              id="buy"
              label={view.buyLabel}
              variant="primary"
              width="100%"
              style={{ flex: '1 1 0', background: 'var(--color-success)', color: 'var(--color-on-success)' }}
              onClick={() => act('order', { side: 'long' })}
            >
              <VStack gap={0}>
                <Text weight="bold">{view.buyLabel}</Text>
                <Text id="askPx" weight="bold" hasTabularNumbers>{view.ask}</Text>
              </VStack>
            </Button>
          </HStack>
          <HStack id="priceField" gap={1} vAlign="end" hidden={view.type === 'market'}>
            <TextInput id="limitPrice" label="Order price" size="sm" width="100%" inputMode="decimal" value={view.limit} onChange={(value) => act('limit', { value })} />
            <Button id="lpNow" label="now" size="sm" variant="secondary" tooltip="Use current price" onClick={() => act('limitNow')} />
          </HStack>
          <HStack hAlign="between" vAlign="center">
            <Text type="label" color="secondary">Size <Text id="sizeUnit" type="inherit" color="inherit">{view.sizeUnit}</Text></Text>
            <SegmentedControl id="sizeMode" label="Size mode" size="sm" value={view.sizeMode} onChange={(value) => act('sizeMode', { mode: value })}>
              <SegmentedControlItem label="Size" value="size" data-sm="size" />
              <SegmentedControlItem label="Risk" value="risk" data-sm="risk" />
            </SegmentedControl>
          </HStack>
          <VStack id="sizeBox" gap={1} hidden={view.sizeMode === 'risk'}>
            <TextInput id="size" label="Size" isLabelHidden size="sm" inputMode="decimal" value={view.size} onChange={(value) => act('size', { value })} />
            <HStack id="presets" gap={1} wrap="wrap">
              {view.presets.map((preset) => (
                <Button key={preset.value} label={preset.value} size="sm" data-v={preset.value} variant={preset.on ? 'primary' : 'secondary'} onClick={() => act('preset', { value: preset.value })} />
              ))}
            </HStack>
          </VStack>
          <VStack id="riskBox" gap={1} hidden={view.sizeMode !== 'risk'}>
            <HStack gap={1} vAlign="end">
              <TextInput id="riskVal" label="Risk" isLabelHidden size="sm" width="100%" inputMode="decimal" value={view.riskVal} onChange={(value) => act('risk', { value })} />
              <SegmentedControl id="riskMode" label="Risk unit" size="sm" value={view.riskMode} onChange={(value) => act('riskMode', { mode: value })}>
                <SegmentedControlItem label="%" value="pct" data-rm="pct" />
                <SegmentedControlItem label="$" value="usd" data-rm="usd" />
              </SegmentedControl>
            </HStack>
            <Text id="riskHint" type="supporting" color="secondary">{view.riskHint}</Text>
          </VStack>
          <HStack hAlign="between" vAlign="center">
            <Text type="label" color="secondary">Stops</Text>
            <SegmentedControl id="stopMode" label="Stop mode" size="sm" value={view.stopMode} onChange={(value) => act('stopMode', { mode: value })}>
              <SegmentedControlItem label="Price" value="price" data-st="price" />
              <SegmentedControlItem id="ptsBtn" label={view.ptsLabel} value="pts" data-st="pts" />
              <SegmentedControlItem label="$" value="usd" data-st="usd" isDisabled={view.usdDisabled} />
            </SegmentedControl>
          </HStack>
          <HStack gap={2}>
            <TextInput id="sl" label="SL" size="sm" width="100%" inputMode="decimal" placeholder={view.stopPlaceholder} value={view.sl} onChange={(value) => act('sl', { value })} />
            <TextInput id="tp" label="TP" size="sm" width="100%" inputMode="decimal" placeholder={view.stopPlaceholder} value={view.tp} onChange={(value) => act('tp', { value })} />
          </HStack>
          <Text id="rr" type="supporting" color="secondary">{view.rr}</Text>
          <HStack gap={2}>
            <Button id="flat" label="Flatten (F)" variant="secondary" width="100%" onClick={() => act('flat')} />
            <Button id="setstops" label="Update SL/TP" variant="secondary" width="100%" onClick={() => act('stops')} />
          </HStack>
        </VStack>
      </Card>
    </VStack>
  )
}
