import { useEffect, useRef, useState, type ComponentProps } from 'react'
import { Button } from '@astryxdesign/core/Button'
import { CheckboxInput } from '@astryxdesign/core/CheckboxInput'
import { DateInput } from '@astryxdesign/core/DateInput'
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog'
import { Grid } from '@astryxdesign/core/Grid'
import { Icon } from '@astryxdesign/core/Icon'
import { HStack, Layout, LayoutContent, LayoutFooter, VStack } from '@astryxdesign/core/Layout'
import { Link } from '@astryxdesign/core/Link'
import { Selector } from '@astryxdesign/core/Selector'
import { Text } from '@astryxdesign/core/Text'
import { TextInput } from '@astryxdesign/core/TextInput'
import { TimeInput } from '@astryxdesign/core/TimeInput'
import { ToggleButton } from '@astryxdesign/core/ToggleButton'

type IsoDay = NonNullable<ComponentProps<typeof DateInput>['value']>
type IsoClock = NonNullable<ComponentProps<typeof TimeInput>['value']>

function isoDay(value: string): IsoDay | undefined {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? value as IsoDay : undefined
}

function isoClock(value: string): IsoClock | undefined {
  return /^\d{2}:\d{2}$/.test(value) ? value as IsoClock : undefined
}

function readData(): StartModalData | null {
  return window.__rt?.startModalData?.() ?? null
}

export function Start({ force, onClose }: { force: boolean; onClose: () => void }) {
  const [data, setData] = useState<StartModalData | null>(readData)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const closeRef = useRef(onClose)
  closeRef.current = onClose
  const mounted = useRef(true)

  useEffect(() => {
    mounted.current = true
    const pull = () => {
      const next = readData()
      if (next) setData(next)
    }
    pull()
    const onReady = () => pull()
    const onLegacyClose = () => closeRef.current()
    window.addEventListener('rt:ready', onReady)
    window.addEventListener('rt:start-close', onLegacyClose)
    const timer = window.setInterval(() => { if (!readData()) return; pull(); window.clearInterval(timer) }, 50)
    return () => {
      mounted.current = false
      window.removeEventListener('rt:ready', onReady)
      window.removeEventListener('rt:start-close', onLegacyClose)
      window.clearInterval(timer)
    }
  }, [])

  useEffect(() => {
    if (data && data.session.running && !force) closeRef.current()
  }, [data, force])

  if (!data || (data.session.running && !force)) return <VStack id="startModal" hidden />

  const view = data

  function apply(partial: StartPickPatch) {
    const next = window.__rt?.setPick(partial)
    if (next && mounted.current) setData(next)
  }

  async function go() {
    setError('')
    setBusy(true)
    try {
      await window.__rt?.start()
      closeRef.current()
    } catch (err) {
      const failed = err as { cancel?: boolean; message?: string }
      if (!failed.cancel && mounted.current) setError(failed.message || 'Could not start session')
    } finally {
      if (mounted.current) setBusy(false)
    }
  }

  const yearFrom = [{ value: 'earliest', label: 'Earliest' }, ...view.years.map((year) => ({ value: year, label: year }))]
  const yearTo = [{ value: 'latest', label: 'Latest' }, ...view.years.map((year) => ({ value: year, label: year }))]

  return (
    <Dialog
      id="startModal"
      isOpen
      onOpenChange={(open) => { if (!open) onClose() }}
      purpose="info"
      width={760}
      maxHeight="calc(100dvh - var(--spacing-6))"
    >
      <Layout
        header={
          <DialogHeader
            title="New practice session"
            subtitle="A random past weekday, played at real speed. Don't peek at the market."
            endContent={<Button id="startClose" label="Close" isIconOnly variant="ghost" icon={<Icon icon="close" />} onClick={onClose} />}
          />
        }
        content={
          <LayoutContent id="startBody" isScrollable>
            <VStack gap={3}>
              <Grid id="marketCards" columns={{ minWidth: 150, max: 4 }} gap={2}>
                {view.markets.map((market) => (
                  <VStack key={market.id} gap={1}>
                    <ToggleButton
                      label={market.label}
                      data-m={market.id}
                      size="sm"
                      isPressed={view.pick.market === market.id}
                      onPressedChange={() => apply({ market: market.id })}
                    >
                      {market.label}
                    </ToggleButton>
                    <Text type="supporting" color="secondary">{market.detail}</Text>
                  </VStack>
                ))}
              </Grid>
              {view.showInstruments ? (
                <VStack gap={1}>
                  <Text id="instLabel" type="label" color="secondary">Instrument</Text>
                  <HStack id="instChips" gap={1} wrap="wrap">
                    <ToggleButton label="Any" data-s="" size="sm" isPressed={view.pick.sym === ''} onPressedChange={() => apply({ sym: '' })}>Any</ToggleButton>
                    {view.instruments.map((item) => (
                      <ToggleButton
                        key={item.sym}
                        label={item.short}
                        data-s={item.sym}
                        size="sm"
                        isPressed={view.pick.sym === item.sym}
                        onPressedChange={() => apply({ sym: item.sym })}
                      >
                        {item.short}
                      </ToggleButton>
                    ))}
                  </HStack>
                </VStack>
              ) : null}
              <HStack id="modeSeg" gap={1} wrap="wrap">
                <ToggleButton label="Random day" data-v="random" size="sm" isPressed={view.pick.mode !== 'date'} onPressedChange={() => apply({ mode: 'random' })}>Random day</ToggleButton>
                <ToggleButton label="Pick a date" data-v="date" size="sm" isPressed={view.pick.mode === 'date'} onPressedChange={() => apply({ mode: 'date' })}>Pick a date</ToggleButton>
              </HStack>
              {view.date.on ? (
                <VStack id="datePick" gap={2}>
                  <HStack gap={2} wrap="wrap" vAlign="end">
                    <DateInput
                      id="pickDay"
                      label="Day"
                      presentation="native"
                      value={isoDay(view.date.day)}
                      min={isoDay(view.date.min)}
                      max={isoDay(view.date.max)}
                      onChange={(value) => apply({ day: value || '' })}
                    />
                    <Selector
                      id="pickTime"
                      label="Start time"
                      size="sm"
                      value={view.pick.time}
                      options={view.times}
                      onChange={(value) => apply({ time: value })}
                    />
                    {view.date.showClock ? (
                      <TimeInput id="pickClock" label="Clock" value={isoClock(view.pick.clock)} onChange={(value) => apply({ clock: value || '' })} />
                    ) : null}
                  </HStack>
                  <Text id="pickInfo" type="supporting" color="secondary">{view.date.info}</Text>
                </VStack>
              ) : null}
              <VStack id="rangeRow" gap={2}>
                <Text type="label" color="secondary">History depth</Text>
                <HStack gap={2} wrap="wrap" vAlign="end">
                  <Selector
                    id="rangeFrom"
                    label="From"
                    size="sm"
                    value={view.pick.range.from || 'earliest'}
                    options={yearFrom}
                    onChange={(value) => apply({ range: { from: value === 'earliest' ? '' : value } })}
                  />
                  <Selector
                    id="rangeTo"
                    label="To"
                    size="sm"
                    value={view.pick.range.to || 'latest'}
                    options={yearTo}
                    onChange={(value) => apply({ range: { to: value === 'latest' ? '' : value } })}
                  />
                </HStack>
                <CheckboxInput
                  id="proxyFill"
                  label="Fill older futures days from the CFD (approximate)"
                  value={view.pick.proxyFill}
                  onChange={(checked) => apply({ proxyFill: checked })}
                />
                <Text id="rangeInfo" type="supporting" color="secondary">{view.rangeInfo}</Text>
                <HStack id="depthList" gap={1} wrap="wrap">
                  {view.depth.map((item) => (
                    <Text key={item.sym} type="supporting" color="secondary">{item.short} {item.years}y</Text>
                  ))}
                  <Text type="supporting" color="secondary">{view.depthSummary}</Text>
                </HStack>
              </VStack>
              <VStack id="chalBox" gap={2}>
                <CheckboxInput
                  id="chalOn"
                  label="Prop firm challenge"
                  value={view.pick.chalOn}
                  onChange={(checked) => apply({ chalOn: checked })}
                />
                {view.pick.chalOn ? (
                  <VStack gap={2}>
                    <HStack gap={2} wrap="wrap" vAlign="end">
                      <Selector
                        id="chalPreset"
                        label="Firm"
                        size="sm"
                        value={view.pick.chalPreset}
                        options={view.challenge.presets.map((preset) => ({ value: preset.id, label: preset.label }))}
                        onChange={(value) => apply({ chalPreset: value })}
                      />
                      <Selector
                        id="chalSize"
                        label="Account"
                        size="sm"
                        value={view.challenge.size}
                        options={view.challenge.sizes}
                        onChange={(value) => apply({ chalSize: value })}
                      />
                    </HStack>
                    {view.challenge.custom ? (
                      <HStack id="chalCustom" gap={2} wrap="wrap" vAlign="end">
                        <TextInput id="chalTarget" label="Profit target %" value={view.pick.custom.target} inputMode="decimal" onChange={(value) => apply({ custom: { target: value } })} />
                        <TextInput id="chalDaily" label="Daily loss limit %" value={view.pick.custom.daily} inputMode="decimal" onChange={(value) => apply({ custom: { daily: value } })} />
                        <TextInput id="chalDD" label="Max drawdown %" value={view.pick.custom.dd} inputMode="decimal" onChange={(value) => apply({ custom: { dd: value } })} />
                        <Selector id="chalDDType" label="Drawdown" size="sm" value={view.pick.custom.ddType} options={view.challenge.ddTypes} onChange={(value) => apply({ custom: { ddType: value } })} />
                        <TextInput id="chalCons" label="Consistency %" value={view.pick.custom.cons} inputMode="decimal" placeholder="off" onChange={(value) => apply({ custom: { cons: value } })} />
                      </HStack>
                    ) : null}
                    <Text id="chalInfo" type="supporting" color="secondary">
                      {view.challenge.warn ? <Text weight="bold">{view.challenge.warn} </Text> : null}
                      {view.challenge.text}
                      {view.challenge.src ? <> <Link href={view.challenge.src} isExternalLink>Rules</Link></> : null}
                      {' '}Starting it resets your account.
                    </Text>
                  </VStack>
                ) : null}
              </VStack>
              <HStack gap={3} wrap="wrap" vAlign="end">
                <VStack gap={1}>
                  <TextInput
                    id="startBal"
                    label="Starting balance ($)"
                    value={view.pick.balance}
                    inputMode="decimal"
                    onChange={(value) => apply({ balance: value })}
                  />
                  <Text id="balHint" type="supporting" color="secondary">{view.balHint}</Text>
                </VStack>
                <VStack gap={0} hAlign="center">
                  <Text id="playedCount" weight="bold" size="xl" hasTabularNumbers>{String(view.played)}</Text>
                  <Text type="supporting" color="secondary">sessions played</Text>
                </VStack>
              </HStack>
              {error ? <Text id="startError" weight="semibold">{error}</Text> : null}
            </VStack>
          </LayoutContent>
        }
        footer={
          <LayoutFooter hasDivider>
            <HStack gap={2} vAlign="center" wrap="wrap">
              <VStack gap={0}>
                <Text id="startNote" type="supporting" color="secondary">{view.startNote}</Text>
                <Text id="rt-build" type="supporting" color="secondary">Build {window.RT_BUILD || 'dev'}</Text>
              </VStack>
              <HStack gap={2}>
                {view.session.resumable ? <Button id="resumeBtn" label="Resume current" variant="secondary" onClick={onClose} /> : null}
                <Button id="startGo" label={busy ? 'Picking a session…' : 'Start session'} variant="primary" isDisabled={busy} onClick={() => { void go() }} />
              </HStack>
            </HStack>
          </LayoutFooter>
        }
      />
    </Dialog>
  )
}
