import { useEffect, useMemo, useRef, useState } from 'react'
import { Button } from '@astryxdesign/core/Button'
import { Collapsible } from '@astryxdesign/core/Collapsible'
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog'
import { HStack, Layout, LayoutContent, LayoutFooter, VStack } from '@astryxdesign/core/Layout'
import { Text } from '@astryxdesign/core/Text'
import { TextArea } from '@astryxdesign/core/TextArea'
import { ToggleButton } from '@astryxdesign/core/ToggleButton'

const STARS = [1, 2, 3, 4, 5] as const

function destLabel(kind: string): string {
  if (kind === 'discord') return 'Sends to Discord'
  if (kind === 'telegram') return 'Sends to Telegram'
  if (kind === 'json') return 'Sends to the feedback webhook'
  return 'No webhook set: saves a JSON file'
}

function notify(kind: string, title: string, msg?: string) {
  window.__rt?.toast(kind, title, msg)
}

export function Feedback({ onClose }: { onClose: () => void }) {
  const api = window.Feedback
  const [category, setCategory] = useState('Bug')
  const [message, setMessage] = useState('')
  const [rating, setRating] = useState<number | null>(null)
  const [sending, setSending] = useState(false)
  const msgRef = useRef<HTMLTextAreaElement>(null)
  const mounted = useRef(true)

  useEffect(() => {
    mounted.current = true
    const focus = window.setTimeout(() => msgRef.current?.focus(), 50)
    return () => {
      mounted.current = false
      window.clearTimeout(focus)
    }
  }, [])

  const preview = useMemo(() => {
    if (!api || !window.__rt) return ''
    return JSON.stringify(api.report({ category, message, rating }, window.__rt.fbContext()), null, 1)
  }, [api, category, message, rating])

  if (!api) return null
  const feedback = api

  const kind = feedback.kindOf(window.RT_FEEDBACK?.FEEDBACK_WEBHOOK_URL)

  function close() {
    if (!sending) onClose()
  }

  async function send() {
    if (!window.__rt) return
    if (!message.trim() && category !== 'Feature Request' && rating == null) {
      notify('warn', 'Feedback', 'Add a short message first.')
      return
    }
    setSending(true)
    const how = await feedback.send(feedback.report({ category, message, rating }, window.__rt.fbContext()), window.RT_FEEDBACK || {})
    if (!mounted.current) {
      notify('info', how === 'sent' ? 'Thanks, sent' : 'Saved as a JSON file (no webhook set)')
      return
    }
    setSending(false)
    notify('info', how === 'sent' ? 'Thanks, sent' : 'Saved as a JSON file (no webhook set)')
    onClose()
  }

  return (
    <Dialog isOpen onOpenChange={(open) => { if (!open) close() }} purpose="form" width={560} maxHeight="calc(100dvh - var(--spacing-6))">
      <Layout
        header={
          <DialogHeader
            title="Report bug / feedback"
            subtitle="Goes to the beta channel with app version, symbol, timeframe, screen size and the last console errors. The session date is never sent."
            onOpenChange={() => close()}
          />
        }
        content={
          <LayoutContent isScrollable>
            <VStack gap={3}>
              <HStack id="fbCat" gap={1} wrap="wrap" role="group" aria-label="Category">
                {feedback.CATEGORIES.map((name) => (
                  <ToggleButton
                    key={name}
                    label={name}
                    data-v={name}
                    size="sm"
                    isPressed={category === name}
                    onPressedChange={() => setCategory(name)}
                  />
                ))}
              </HStack>
              <TextArea
                ref={msgRef}
                id="fbMsg"
                label="Message"
                value={message}
                onChange={setMessage}
                placeholder="What happened? What did you expect?"
                rows={5}
                maxLength={1500}
                htmlMaxLength={1500}
              />
              <HStack id="fbRate" gap={2} vAlign="center" wrap="wrap">
                <Text type="supporting" color="secondary">Rating (optional)</Text>
                {STARS.map((n) => (
                  <ToggleButton
                    key={n}
                    label={`${n} of 5`}
                    data-r={String(n)}
                    size="md"
                    isPressed={rating != null && n <= rating}
                    onPressedChange={() => setRating(rating === n ? null : n)}
                  >
                    ★
                  </ToggleButton>
                ))}
              </HStack>
              <Collapsible trigger="What gets sent" defaultIsOpen={false} data-testid="fbSee">
                <Text id="fbPreview" type="code" display="block">{preview}</Text>
              </Collapsible>
            </VStack>
          </LayoutContent>
        }
        footer={
          <LayoutFooter>
            <HStack gap={2} vAlign="center" wrap="wrap" hAlign="between">
              <VStack gap={0}>
                <Text id="fbDest" type="supporting" color="secondary">{destLabel(kind)}</Text>
                <Text id="rt-build-fb" type="supporting" color="secondary">Build {window.RT_BUILD || 'dev'}</Text>
              </VStack>
              <HStack gap={2}>
                <Button id="fbCancel" label="Cancel" variant="secondary" isDisabled={sending} onClick={close} />
                <Button id="fbSend" label="Send" variant="primary" isDisabled={sending} isLoading={sending} onClick={() => { void send() }} />
              </HStack>
            </HStack>
          </LayoutFooter>
        }
      />
    </Dialog>
  )
}
