/** @jsxImportSource preact */
import { useLayoutEffect, useState } from 'preact/hooks'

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

function field(name: string) {
  return (e: Event) => {
    const el = e.currentTarget
    if (el instanceof HTMLInputElement) act(name, { value: el.value })
  }
}

function toneClass(tone: TicketTone): string | undefined {
  if (tone === 'up') return 'tk-up'
  if (tone === 'down') return 'tk-dn'
  return undefined
}

function Seg(props: {
  id: string
  label: string
  attr: string
  value: string
  tiny?: boolean
  items: { value: string; label: string; id?: string; disabled?: boolean }[]
  onPick: (value: string) => void
}) {
  return (
    <div className={props.tiny ? 'seg tiny' : 'seg'} id={props.id} role="group" aria-label={props.label}>
      {props.items.map((item) => (
        <button
          key={item.value}
          type="button"
          id={item.id}
          {...{ [props.attr]: item.value }}
          className={props.value === item.value ? 'on' : undefined}
          disabled={item.disabled}
          onClick={() => props.onPick(item.value)}
        >{item.label}</button>
      ))}
    </div>
  )
}

export function Ticket() {
  const [view, setView] = useState(snapshot())
  const chal = view.chal
  useLayoutEffect(() => {
    setView(snapshot())
    document.getElementById('ticket-root')?.removeAttribute('data-ticket-pending')
    return subscribe(() => setView(snapshot()))
  }, [])

  return (
    <>
      <section className="tk-card" id="acct">
        <div className="tk-row">
          <span className="tk-k">Equity</span>
          <b className="tk-v" id="sEquity">{view.equity}</b>
        </div>
        <div className="tk-grid">
          <div><div className="tk-k">Balance</div><b className="tk-v" id="sBalance">{view.balance}</b></div>
          <div><div className="tk-k">Open P&L</div><b className={'tk-v ' + (toneClass(view.pnlTone) || '')} id="sPnl">{view.pnl}</b></div>
          <div><div className="tk-k">Session P&L</div><b className={'tk-v ' + (toneClass(view.sessTone) || '')} id="sSess">{view.sess}</b></div>
        </div>
      </section>

      {chal ? (
        <section className="tk-card" id="chalCard">
          <div className="tk-row">
            <b>{chal.name}</b>
            <span className={'badge' + (chal.status === 'PASSED' ? ' ok' : chal.status === 'FAILED' ? ' bad' : '')}>{chal.status}</span>
          </div>
          <div className="tk-k">Profit target</div>
          <b className={'tk-v ' + (chal.pnlUp ? 'tk-up' : chal.pnlDown ? 'tk-dn' : '')}>{chal.pnlText}</b>
          <div className="bar" role="progressbar" aria-label="Profit target" aria-valuenow={Math.round(chal.targetPct)} aria-valuemin={0} aria-valuemax={100}><span style={{ width: chal.targetPct + '%' }} /></div>
          {chal.daily ? (
            <>
              <div className="tk-row"><span className="tk-k">{chal.daily.label}</span><b className="tk-v">{chal.daily.text}</b></div>
              <div className={'bar' + (chal.daily.hot ? ' hot' : ' warn')} role="progressbar" aria-label={chal.daily.label} aria-valuenow={Math.round(chal.daily.pct)} aria-valuemin={0} aria-valuemax={100}><span style={{ width: chal.daily.pct + '%' }} /></div>
            </>
          ) : (
            <div className="tk-row"><span className="tk-k">Daily loss</span><span className="tk-k">none</span></div>
          )}
          <div className="tk-row"><span className="tk-k">Max drawdown {chal.ddLabel}</span><b className="tk-v">{chal.floorText}</b></div>
          <div className={'bar' + (chal.ddHot ? ' hot' : ' warn')} role="progressbar" aria-label="Max drawdown" aria-valuenow={Math.round(chal.ddPct)} aria-valuemin={0} aria-valuemax={100}><span style={{ width: chal.ddPct + '%' }} /></div>
          {chal.consistency ? <div className="hint">{chal.consistency}</div> : null}
          <div className="tk-row"><span className="tk-k">Trading days</span><b className="tk-v">{chal.days}</b></div>
          {chal.block ? <div className="hint">{chal.block}</div> : null}
          {chal.reason ? <div className="hint">{chal.reason}</div> : null}
          {chal.canClose ? <button type="button" className="btn" id="chalEnd" onClick={() => act('chalEnd')}>Close challenge</button> : null}
        </section>
      ) : (
        <section id="chalCard" hidden />
      )}

      <section className="tk-card">
        <div className="hint" id="unitLbl" hidden={!view.unitLbl}>{view.unitLbl || ' '}</div>
        <Seg id="ordType" label="Order type" attr="data-ot" value={view.type} onPick={(type) => act('type', { type })} items={[
          { value: 'market', label: 'Market' },
          { value: 'limit', label: 'Limit' },
          { value: 'stop', label: 'Stop' },
        ]} />
        <div className="bsrow">
          <button type="button" className="bs sell" id="sell" onClick={() => act('order', { side: 'short' })}>
            <span>{view.sellLabel}</span><span className="px" id="bidPx">{view.bid}</span>
          </button>
          <div className="spr" id="sprd">{view.spread}</div>
          <button type="button" className="bs buy" id="buy" onClick={() => act('order', { side: 'long' })}>
            <span>{view.buyLabel}</span><span className="px" id="askPx">{view.ask}</span>
          </button>
        </div>
        <div className="field" id="priceField" hidden={view.type === 'market'}>
          <label htmlFor="limitPrice">Order price</label>
          <div className="inp">
            <input id="limitPrice" inputMode="decimal" value={view.limit} onInput={field('limit')} />
            <button type="button" className="mini" id="lpNow" title="Use current price" onClick={() => act('limitNow')}>now</button>
          </div>
        </div>
        <div className="tk-row">
          <span className="tk-lab">Size <span id="sizeUnit">{view.sizeUnit}</span></span>
          <Seg id="sizeMode" label="Size mode" attr="data-sm" tiny value={view.sizeMode} onPick={(mode) => act('sizeMode', { mode })} items={[
            { value: 'size', label: 'Size' },
            { value: 'risk', label: 'Risk' },
          ]} />
        </div>
        <div className="field" id="sizeBox" hidden={view.sizeMode === 'risk'}>
          <input id="size" aria-label="Size" inputMode="decimal" value={view.size} onInput={field('size')} />
          <div className="chips" id="presets">
            {view.presets.map((preset) => (
              <button key={preset.value} type="button" className={'mini' + (preset.on ? ' on' : '')} data-v={preset.value} onClick={() => act('preset', { value: preset.value })}>{preset.value}</button>
            ))}
          </div>
        </div>
        <div className="field" id="riskBox" hidden={view.sizeMode !== 'risk'}>
          <div className="inp">
            <input id="riskVal" aria-label="Risk" inputMode="decimal" value={view.riskVal} onInput={field('risk')} />
            <Seg id="riskMode" label="Risk unit" attr="data-rm" tiny value={view.riskMode} onPick={(mode) => act('riskMode', { mode })} items={[
              { value: 'pct', label: '%' },
              { value: 'usd', label: '$' },
            ]} />
          </div>
          <div className="hint" id="riskHint">{view.riskHint}</div>
        </div>
        <div className="tk-row">
          <span className="tk-lab">Stops</span>
          <Seg id="stopMode" label="Stop mode" attr="data-st" tiny value={view.stopMode} onPick={(mode) => act('stopMode', { mode })} items={[
            { value: 'price', label: 'Price' },
            { value: 'pts', label: view.ptsLabel, id: 'ptsBtn' },
            { value: 'usd', label: '$', disabled: view.usdDisabled },
          ]} />
        </div>
        <div className="two">
          <div className="field">
            <label htmlFor="sl">SL</label>
            <input id="sl" inputMode="decimal" placeholder={view.stopPlaceholder} value={view.sl} onInput={field('sl')} />
          </div>
          <div className="field">
            <label htmlFor="tp">TP</label>
            <input id="tp" inputMode="decimal" placeholder={view.stopPlaceholder} value={view.tp} onInput={field('tp')} />
          </div>
        </div>
        <div className="hint" id="rr">{view.rr}</div>
        <div className="two">
          <button type="button" className="btn" id="flat" onClick={() => act('flat')}>Flatten (F)</button>
          <button type="button" className="btn" id="setstops" onClick={() => act('stops')}>Update SL/TP</button>
        </div>
      </section>
    </>
  )
}
