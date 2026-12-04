import { useEffect, useState } from 'react'
import { Button } from '@astryxdesign/core/Button'
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog'
import { Grid } from '@astryxdesign/core/Grid'
import { Icon } from '@astryxdesign/core/Icon'
import { HStack, Layout, LayoutContent, LayoutFooter, VStack } from '@astryxdesign/core/Layout'
import { Text } from '@astryxdesign/core/Text'
import { TextArea } from '@astryxdesign/core/TextArea'
import { TextInput } from '@astryxdesign/core/TextInput'
import { ToggleButton } from '@astryxdesign/core/ToggleButton'

function toneColor(tone: AnaTone): 'up' | 'down' | 'primary' {
  if (tone === 'up') return 'up'
  if (tone === 'down') return 'down'
  return 'primary'
}

function viewShot(src: string) {
  const popup = window.open()
  if (popup) popup.document.write(`<img src="${src}" style="max-width:100%">`)
}

function Shot({ id, src, alt }: { id: string; src: string | null; alt: string }) {
  if (!src) return <Text id={id} type="supporting" color="secondary">no screenshot</Text>
  return (
    <VStack id={id} width="100%">
      <img
        src={src}
        alt={alt}
        role="button"
        tabIndex={0}
        onClick={() => viewShot(src)}
        onKeyDown={(event) => { if (event.key === 'Enter') viewShot(src) }}
        style={{ width: '100%', height: 'auto', display: 'block', cursor: 'zoom-in' }}
      />
    </VStack>
  )
}

export function Trade({ uid, onClose }: { uid: string; onClose: () => void }) {
  const data = window.__rt?.tradeData(uid) ?? null
  const [tag, setTag] = useState<TradeTag | null>(data?.tag ?? null)
  const [setups, setSetups] = useState<string[]>(data?.setups ?? [])
  const [draft, setDraft] = useState('')
  const [shots, setShots] = useState<TradeShots>({ entry: null, exit: null })

  useEffect(() => {
    let live = true
    void window.__rt?.tradeShots(uid).then((next) => { if (live) setShots(next) })
    return () => { live = false }
  }, [uid])

  if (!data || !tag) return null
  const current = tag

  function save(next: TradeTag) {
    setTag(next)
    window.__rt?.setTradeTag(uid, next)
  }

  function add(name: string) {
    const saved = window.__rt?.addSetup(name) || ''
    if (!saved) return
    setSetups((list) => list.includes(saved) ? list : list.concat(saved))
    save({ ...current, setup: saved })
    setDraft('')
  }

  return (
    <Dialog
      id="tradeModal"
      isOpen
      onOpenChange={(open) => { if (!open) onClose() }}
      purpose="form"
      width={760}
      maxHeight="calc(100dvh - var(--spacing-6))"
    >
      <Layout
        header={
          <DialogHeader
            title={data.title}
            subtitle={<Text id="trSub" type="inherit" color="inherit">{data.subtitle}</Text>}
            endContent={<Button id="trClose" label="Close" isIconOnly variant="ghost" icon={<Icon icon="close" />} onClick={onClose} />}
          />
        }
        content={
          <LayoutContent isScrollable>
            <VStack gap={3}>
              <Grid id="trBody" columns={{ minWidth: 110, max: 6 }} gap={2}>
                {data.facts.map((item) => (
                  <VStack key={item.label} gap={1}>
                    <Text type="supporting" color="secondary">{item.label}</Text>
                    <Text weight="bold" hasTabularNumbers color={toneColor(item.tone)}>{item.value}</Text>
                  </VStack>
                ))}
              </Grid>
              <Grid columns={{ minWidth: 220, max: 2 }} gap={2}>
                <VStack gap={1}>
                  <Text type="supporting" color="secondary">At entry</Text>
                  <Shot id="shotE" src={shots.entry} alt="chart at entry" />
                </VStack>
                <VStack gap={1}>
                  <Text type="supporting" color="secondary">At exit</Text>
                  <Shot id="shotX" src={shots.exit} alt="chart at exit" />
                </VStack>
              </Grid>
              <VStack gap={1}>
                <Text type="label" color="secondary">Setup</Text>
                <HStack id="tSetup" gap={1} wrap="wrap" vAlign="center">
                  {setups.map((name) => (
                    <ToggleButton key={name} label={name} data-v={name} size="sm" isPressed={current.setup === name} onPressedChange={(pressed) => save({ ...current, setup: pressed ? name : '' })} />
                  ))}
                  <TextInput
                    id="tSetupNew"
                    label="New setup"
                    isLabelHidden
                    value={draft}
                    onChange={setDraft}
                    placeholder="+ new setup"
                    onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); add(draft) } }}
                  />
                </HStack>
              </VStack>
              <VStack gap={1}>
                <Text type="label" color="secondary">Emotion</Text>
                <HStack id="tEmo" gap={1} wrap="wrap">
                  {data.emotions.map((name) => (
                    <ToggleButton key={name} label={name} data-v={name} size="sm" isPressed={current.emotion === name} onPressedChange={(pressed) => save({ ...current, emotion: pressed ? name : '' })} />
                  ))}
                </HStack>
              </VStack>
              <VStack gap={1}>
                <Text type="label" color="secondary">Mistakes</Text>
                <HStack id="tMis" gap={1} wrap="wrap">
                  {data.mistakes.map((name) => (
                    <ToggleButton
                      key={name}
                      label={name}
                      data-v={name}
                      size="sm"
                      isPressed={current.mistakes.includes(name)}
                      onPressedChange={(pressed) => save({ ...current, mistakes: pressed ? current.mistakes.concat(name) : current.mistakes.filter((item) => item !== name) })}
                    />
                  ))}
                </HStack>
              </VStack>
              <TextArea
                id="tNote"
                label="Notes"
                value={current.note}
                onChange={(note) => save({ ...current, note })}
                placeholder="Why did you take it? What did you see?"
                rows={4}
              />
            </VStack>
          </LayoutContent>
        }
        footer={
          <LayoutFooter>
            <HStack gap={2} wrap="wrap" hAlign="between" vAlign="center">
              <Text type="supporting" color="secondary">Tags sync with your other devices. Screenshots stay on the device that took them.</Text>
              <Button id="trDone" label="Done" variant="primary" onClick={onClose} />
            </HStack>
          </LayoutFooter>
        }
      />
    </Dialog>
  )
}
