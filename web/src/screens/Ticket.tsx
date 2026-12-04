import { useSyncExternalStore } from 'react'
import { Badge } from '@astryxdesign/core/Badge'
import { Button } from '@astryxdesign/core/Button'
import { Card } from '@astryxdesign/core/Card'
import { HStack, VStack } from '@astryxdesign/core/Layout'
import { ProgressBar } from '@astryxdesign/core/ProgressBar'
import { SegmentedControl, SegmentedControlItem } from '@astryxdesign/core/SegmentedControl'
import { Text } from '@astryxdesign/core/Text'
import { TextInput } from '@astryxdesign/core/TextInput'

// Matches ticketState() on a fresh profile (no session): $10,000 and the
// "start a session" line. The prerender and ticketPre skip the first paint
// when the live state still equals this, so opening Buy does not relayout.
const EMPTY: TicketState = {
  equity: '$10,000.00', balance: '$10,000.00', pnl: '$0.00', pnlTone: 'flat', sess: '$0.00', sessTone: 'flat',
  bid: '-', ask: '-', spread: '-', sellLabel: 'SELL', buyLabel: 'BUY',
  type: 'market', limit: '', sizeMode: 'size', size: '1', sizeUnit: '', unitLbl: '',
  presets: [], riskVal: '1', riskMode: 'pct', riskHint: '', stopMode: 'price',
  ptsLabel: 'Pts', usdDisabled: false, sl: '', tp: '', stopPlaceholder: 'price',
  rr: 'Start a session to trade.', chal: null,
  popped: false, side: false, flatEnabled: false,
}

function subscribe(onStoreChange: () => void): () => void {
  const off = window.__rt?.onTicket?.(onStoreChange)
  return typeof off === 'function' ? off : () => {}
}

function snapshot(): TicketState {
  if (typeof window === 'undefined') return EMPTY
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
            <Text id="sEquity" data-text="equity" size="lg" weight="bold" hasTabularNumbers>{view.equity}</Text>
          </HStack>
          <HStack gap={2} hAlign="between">
            <VStack gap={0}>
              <Text type="supporting" color="secondary">Balance</Text>
              <Text id="sBalance" data-text="balance" weight="semibold" hasTabularNumbers>{view.balance}</Text>
            </VStack>
            <VStack gap={0}>
              <Text type="supporting" color="secondary">Open P&L</Text>
              <Text id="sPnl" data-text="pnl" data-tone="pnlTone" weight="semibold" hasTabularNumbers color={toneColor(view.pnlTone)}>{view.pnl}</Text>
            </VStack>
            <VStack gap={0}>
              <Text type="supporting" color="secondary">Session P&L</Text>
              <Text id="sSess" data-text="sess" data-tone="sessTone" weight="semibold" hasTabularNumbers color={toneColor(view.sessTone)}>{view.sess}</Text>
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
            {chal.canClose ? <Button id="chalEnd" label="Close challenge" variant="secondary" width="100%" data-act="chalEnd" onClick={() => act('chalEnd')} /> : null}
          </VStack>
        </Card>
      ) : (
        <VStack id="chalCard" data-hide="!chal" hidden />
      )}

      <Card padding={2}>
        <VStack gap={1}>
          <Text id="unitLbl" data-text="unitLbl" data-hide="!unitLbl" type="supporting" color="secondary" hidden={!view.unitLbl}>{view.unitLbl || ' '}</Text>
          <SegmentedControl id="ordType" data-seg="type" label="Order type" size="sm" layout="fill" value={view.type} onChange={(value) => act('type', { type: value })}>
            <SegmentedControlItem label="Market" value="market" data-act="type" data-arg="type" data-ot="market" />
            <SegmentedControlItem label="Limit" value="limit" data-act="type" data-arg="type" data-ot="limit" />
            <SegmentedControlItem label="Stop" value="stop" data-act="type" data-arg="type" data-ot="stop" />
          </SegmentedControl>
          <HStack gap={1} vAlign="center" width="100%">
            <Button
              id="sell"
              label={view.sellLabel}
              data-act="order"
              data-arg="side"
              data-argval="short"
              data-aria="sellLabel"
              variant="destructive"
              width="100%"
              style={{ flex: '1 1 0', height: 'auto', background: 'var(--color-error)', color: 'var(--color-on-error)' }}
              onClick={() => act('order', { side: 'short' })}
            >
              <VStack gap={0}>
                <Text data-text="sellLabel" size="sm" weight="bold" color="inherit">{view.sellLabel}</Text>
                <Text id="bidPx" data-text="bid" size="lg" weight="bold" color="inherit" hasTabularNumbers>{view.bid}</Text>
              </VStack>
            </Button>
            <Text id="sprd" data-text="spread" type="supporting" color="secondary" hasTabularNumbers>{view.spread}</Text>
            <Button
              id="buy"
              label={view.buyLabel}
              data-act="order"
              data-arg="side"
              data-argval="long"
              data-aria="buyLabel"
              variant="primary"
              width="100%"
              style={{ flex: '1 1 0', height: 'auto', background: 'var(--color-success)', color: 'var(--color-on-success)' }}
              onClick={() => act('order', { side: 'long' })}
            >
              <VStack gap={0}>
                <Text data-text="buyLabel" size="sm" weight="bold" color="inherit">{view.buyLabel}</Text>
                <Text id="askPx" data-text="ask" size="lg" weight="bold" color="inherit" hasTabularNumbers>{view.ask}</Text>
              </VStack>
            </Button>
          </HStack>
          <HStack id="priceField" data-hide="type=market" gap={1} vAlign="end" hidden={view.type === 'market'}>
            <TextInput id="limitPrice" data-act="limit" data-arg="value" data-val="limit" label="Order price" size="sm" width="100%" inputMode="decimal" value={view.limit} onChange={(value) => act('limit', { value })} />
            <Button id="lpNow" label="now" size="sm" variant="secondary" tooltip="Use current price" data-act="limitNow" onClick={() => act('limitNow')} />
          </HStack>
          <HStack hAlign="between" vAlign="center">
            <Text type="label" color="secondary">Size <Text id="sizeUnit" data-text="sizeUnit" type="inherit" color="inherit">{view.sizeUnit}</Text></Text>
            <SegmentedControl id="sizeMode" data-seg="sizeMode" label="Size mode" size="sm" value={view.sizeMode} onChange={(value) => act('sizeMode', { mode: value })}>
              <SegmentedControlItem label="Size" value="size" data-act="sizeMode" data-arg="mode" data-sm="size" />
              <SegmentedControlItem label="Risk" value="risk" data-act="sizeMode" data-arg="mode" data-sm="risk" />
            </SegmentedControl>
          </HStack>
          <VStack id="sizeBox" data-hide="sizeMode=risk" gap={1} hidden={view.sizeMode === 'risk'}>
            <TextInput id="size" data-act="size" data-arg="value" data-val="size" label="Size" isLabelHidden size="sm" inputMode="decimal" value={view.size} onChange={(value) => act('size', { value })} />
            <HStack id="presets" gap={1} wrap="wrap">
              {view.presets.map((preset) => (
                <Button key={preset.value} label={preset.value} size="sm" data-act="preset" data-arg="value" data-argval={preset.value} data-v={preset.value} variant={preset.on ? 'primary' : 'secondary'} onClick={() => act('preset', { value: preset.value })} />
              ))}
              <Button id="presetTpl" hidden label="1" size="sm" data-act="preset" data-arg="value" data-argval="" data-v="" />
              <Button id="presetTplOn" hidden label="1" size="sm" variant="primary" data-act="preset" data-arg="value" data-argval="" data-v="" />
            </HStack>
          </VStack>
          <VStack id="riskBox" data-hide="sizeMode!=risk" gap={1} hidden={view.sizeMode !== 'risk'}>
            <HStack gap={1} vAlign="end">
              <TextInput id="riskVal" data-act="risk" data-arg="value" data-val="riskVal" label="Risk" isLabelHidden size="sm" width="100%" inputMode="decimal" value={view.riskVal} onChange={(value) => act('risk', { value })} />
              <SegmentedControl id="riskMode" data-seg="riskMode" label="Risk unit" size="sm" value={view.riskMode} onChange={(value) => act('riskMode', { mode: value })}>
                <SegmentedControlItem label="%" value="pct" data-act="riskMode" data-arg="mode" data-rm="pct" />
                <SegmentedControlItem label="$" value="usd" data-act="riskMode" data-arg="mode" data-rm="usd" />
              </SegmentedControl>
            </HStack>
            <Text id="riskHint" data-text="riskHint" type="supporting" color="secondary">{view.riskHint}</Text>
          </VStack>
          <HStack hAlign="between" vAlign="center">
            <Text type="label" color="secondary">Stops</Text>
            <SegmentedControl id="stopMode" data-seg="stopMode" label="Stop mode" size="sm" value={view.stopMode} onChange={(value) => act('stopMode', { mode: value })}>
              <SegmentedControlItem label="Price" value="price" data-act="stopMode" data-arg="mode" data-st="price" />
              <SegmentedControlItem id="ptsBtn" label={view.ptsLabel} value="pts" data-act="stopMode" data-arg="mode" data-st="pts" />
              <SegmentedControlItem label="$" value="usd" data-act="stopMode" data-arg="mode" data-st="usd" data-dis="usdDisabled" isDisabled={view.usdDisabled} />
            </SegmentedControl>
          </HStack>
          <HStack gap={2}>
            <TextInput id="sl" data-act="sl" data-arg="value" data-val="sl" data-ph="stopPlaceholder" label="SL" size="sm" width="100%" inputMode="decimal" placeholder={view.stopPlaceholder} value={view.sl} onChange={(value) => act('sl', { value })} />
            <TextInput id="tp" data-act="tp" data-arg="value" data-val="tp" data-ph="stopPlaceholder" label="TP" size="sm" width="100%" inputMode="decimal" placeholder={view.stopPlaceholder} value={view.tp} onChange={(value) => act('tp', { value })} />
          </HStack>
          <Text id="rr" data-text="rr" type="supporting" color="secondary">{view.rr}</Text>
          <HStack gap={2}>
            <Button id="flat" label="Flatten (F)" variant="secondary" width="100%" data-act="flat" onClick={() => act('flat')} />
            <Button id="setstops" label="Update SL/TP" variant="secondary" width="100%" data-act="stops" onClick={() => act('stops')} />
          </HStack>
        </VStack>
      </Card>
    </VStack>
  )
}
