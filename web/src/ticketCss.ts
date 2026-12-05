/**
 * Critical ticket CSS, inlined in <head> (not the 70 KB Astryx extract).
 * StyleX keeps a used rule only by repeating :not(#\#), so the rules that
 * actually match this ticket are still ~36 KB. This sheet styles the same
 * elements (including selected, hidden, hover, focus, and disabled) with
 * short selectors. It is unlayered, so it keeps winning after the lazy
 * Astryx file arrives and the ticket does not restyle.
 * Colors point at the page palette already defined in style.css. No font files.
 */
export function ticketCriticalCss(): string {
  return `#ticket-root{
  --color-error:var(--dn);--color-on-error:#fff;--color-success:var(--up);--color-on-success:#fff;
  --color-accent:var(--acc);--color-text-primary:var(--tx);--color-text-secondary:var(--mut);
  --color-text-success:var(--up);--color-text-error:var(--dn);
  display:flex;flex-direction:column;width:100%;min-width:0;padding-top:8px;
  color:var(--tx);font-family:inherit;font-size:13px;line-height:1.35}
#ticket-root,#ticket-root *{box-sizing:border-box;font-family:inherit;font-size:13px;line-height:1.35;font-weight:400}
#ticket-root [hidden]{display:none !important}
#ticket-root[data-ticket-pending]{pointer-events:none}
#ticket-root > [data-theme]{display:block;width:100%}
#ticket-root .astryx-stack{display:flex;min-width:0;margin:0}
#ticket-root [data-direction="vertical"]{flex-direction:column;align-items:stretch;width:100%}
#ticket-root [data-direction="horizontal"]{flex-direction:row;align-items:center}
#ticket-root [data-gap="0"]{gap:0}
#ticket-root [data-gap="1"]{gap:6px}
#ticket-root [data-gap="2"]{gap:8px}
#ticket-root [data-wrap="wrap"]{flex-wrap:wrap}
#ticket-root > [data-theme] > .astryx-stack{gap:10px}
#ticket-root .astryx-card{background:var(--bg2);border:1px solid var(--bd);border-radius:9px;padding:8px 10px;width:100%;margin:0}
#ticket-root .astryx-card [data-direction="horizontal"]:not([data-gap]){justify-content:space-between;width:100%}
#acct [data-gap="2"]{width:100%;border-top:1px solid var(--bd);padding-top:8px;margin-top:2px;align-items:flex-start}
#acct [data-gap="2"] > [data-direction="vertical"]{flex:1;min-width:0;gap:2px}
#ticket-root .astryx-text{margin:0;color:var(--tx);font-size:13px;font-weight:400;line-height:1.35;letter-spacing:0;text-transform:none}
#ticket-root [data-type="label"]{font-size:12px;font-weight:500;color:var(--mut)}
#ticket-root [data-type="supporting"]{font-size:10px;font-weight:600;letter-spacing:.4px;text-transform:uppercase;color:var(--mut);line-height:1.3}
#ticket-root #sEquity{font-size:21px;font-weight:700;line-height:1.15;font-variant-numeric:tabular-nums;color:var(--tx)}
#ticket-root #sBalance,#ticket-root #sPnl,#ticket-root #sSess{font-size:12.5px;font-weight:600;line-height:1.3;font-variant-numeric:tabular-nums;text-transform:none;letter-spacing:0}
:where(#ticket-root #sBalance,#ticket-root #sPnl,#ticket-root #sSess){color:var(--tx)}
#ticket-root [data-color="up"]{color:var(--up)}
#ticket-root [data-color="down"]{color:var(--dn)}
#ticket-root #unitLbl,#ticket-root #rr,#ticket-root #riskHint{text-transform:none;letter-spacing:0;font-weight:400;font-size:11.5px;line-height:1.4;color:var(--mut)}
#ticket-root button{height:auto;min-height:0;margin:0;padding:0;border:0;background:transparent;color:inherit;font-size:12.5px;font-weight:600;line-height:1.2;cursor:pointer;overflow:visible}
#ticket-root [role="radiogroup"]{display:inline-flex;align-items:center;gap:2px;height:auto;padding:2px;background:var(--bg0);border:1px solid var(--bd);border-radius:8px;flex:none}
#ticket-root #ordType{display:flex;width:100%}
#ticket-root #ordType [role="radio"]{flex:1}
#ticket-root [role="radio"]{display:flex;align-items:center;justify-content:center;height:auto;min-height:26px;padding:4px 8px;border-radius:6px;background:transparent;color:var(--mut);font-weight:600;font-size:12px;line-height:1.2}
#ticket-root [role="radio"][aria-checked="true"],#ticket-root [role="radio"][data-selected="selected"]{background:var(--bg3);color:var(--tx)}
#ticket-root [role="radio"][aria-disabled="true"]{opacity:.4}
#ticket-root #sell,#ticket-root #buy{display:flex;flex:1 1 0;flex-direction:column;align-items:center;justify-content:center;gap:1px;min-height:52px;height:auto;padding:8px 8px 10px;border-radius:9px;color:#fff;overflow:visible}
#ticket-root #sell{background:var(--dn)}
#ticket-root #buy{background:var(--up)}
#ticket-root #sell *,#ticket-root #buy *{color:#fff;height:auto;max-height:none;overflow:visible}
#ticket-root #sell [data-direction="vertical"],#ticket-root #buy [data-direction="vertical"]{align-items:center;width:auto;gap:1px}
#ticket-root #sell [data-text="sellLabel"],#ticket-root #buy [data-text="buyLabel"]{font-size:12px;font-weight:700;letter-spacing:.4px;line-height:1.25;opacity:.92;text-transform:none}
#ticket-root #bidPx,#ticket-root #askPx{display:block;font-size:16px;font-weight:700;line-height:1.25;letter-spacing:0;font-variant-numeric:tabular-nums;text-transform:none;padding-bottom:1px}
#ticket-root #sprd{flex:none;align-self:center;font-size:10px;font-weight:600;letter-spacing:0;text-transform:none;color:var(--mut);background:var(--bg0);border:1px solid var(--bd2);border-radius:999px;padding:1px 6px;line-height:1.4}
#ticket-root .astryx-field{display:flex;flex-direction:column;gap:4px;flex:1 1 0;min-width:0;margin:0}
#ticket-root .astryx-field > div{width:100%}
#ticket-root .astryx-field-label{font-size:12px;font-weight:500;color:var(--mut);line-height:1.3}
#ticket-root label[for="size"],#ticket-root label[for="riskVal"]{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
#ticket-root input{display:block;width:100%;min-height:32px;height:auto;padding:6px 8px;border:1px solid var(--bd);border-radius:6px;background:var(--bg0);color:var(--tx);font-size:13px;font-weight:400;line-height:1.35;outline:none}
#ticket-root input::placeholder{color:var(--mut);opacity:1}
#ticket-root input:focus{border-color:var(--acc)}
#ticket-root #priceField{align-items:flex-end;width:100%}
#ticket-root #lpNow{min-height:32px;padding:4px 8px;border-radius:6px;border:1px solid var(--bd);background:var(--bg3);color:var(--mut);font-size:11px;font-weight:600}
#ticket-root #presets{width:100%}
#ticket-root #presets button{min-height:0;height:auto;padding:3px 9px;border-radius:999px;border:1px solid var(--bd);background:var(--bg0);color:var(--mut);font-size:11.5px;font-weight:600}
#ticket-root #presets button[data-variant="primary"]{background:color-mix(in srgb,var(--acc) 18%,transparent);border-color:var(--acc);color:var(--acc)}
#ticket-root #flat,#ticket-root #setstops{flex:1;height:auto;min-height:34px;padding:7px 10px;border-radius:7px;border:1px solid var(--bd2);background:var(--bg3);color:var(--tx);font-size:13px;font-weight:600;line-height:1.2}
#ticket-root [role="status"]{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
@media (hover:hover){
  #ticket-root [role="radio"]:hover{color:var(--tx)}
  #ticket-root [role="radio"][aria-checked="true"]:hover{color:var(--tx)}
  #ticket-root #sell:hover,#ticket-root #buy:hover{filter:brightness(1.08)}
  #ticket-root #flat:hover,#ticket-root #setstops:hover,#ticket-root #lpNow:hover,#ticket-root #presets button:hover{border-color:var(--bd2);color:var(--tx)}
  #ticket-root #presets button[data-variant="primary"]:hover{color:var(--acc)}
}
#ticket-root #opanel{background:transparent;border:0;padding:4px 0}
#ticket-root .op-tab{flex:1 1 0;height:36px;border-radius:10px;border:1px solid var(--bd);background:var(--bg2);color:var(--mut);font-weight:700;font-size:14px}
#ticket-root .op-tab.is-on{background:var(--up);border-color:var(--up);color:#04140c}
#ticket-root #opTabClose.is-on{background:var(--bg3);border-color:var(--tx);color:var(--tx)}
#ticket-root .op-range{width:100%;accent-color:var(--up);height:20px;margin:0;cursor:pointer}
#ticket-root .op-chip{min-width:38px;height:26px;padding:0 8px;border-radius:8px;border:1px solid var(--bd);background:var(--bg0);color:var(--tx);font-size:12px;font-weight:600}
#ticket-root .op-chip.is-on{border-color:var(--up);color:var(--up)}
#ticket-root .op-stop{color:var(--mut);font-size:11px;padding:0 2px}
#ticket-root .op-check{display:flex;align-items:center;gap:8px;font-size:13px;font-weight:600;color:var(--tx);cursor:pointer}
#ticket-root .op-check input{appearance:auto;accent-color:var(--up);width:16px;height:16px;margin:0}
#ticket-root #opStats [data-type="supporting"]{text-transform:none;letter-spacing:0;font-size:12px;font-weight:500}
#ticket-root #opStats #bidPx,#ticket-root #opStats #askPx,#ticket-root #opStats #sprd{font-size:12px !important;font-weight:500 !important;display:inline !important;line-height:1.3 !important}
#ticket-root #maxLong,#ticket-root #maxShort{text-transform:none;letter-spacing:0;font-size:11.5px}
#ticket-root #opanel #buy,#ticket-root #opanel #sell{min-height:46px;border-radius:10px;justify-content:center}
#ticket-root #opanel #buy *,#ticket-root #opanel #sell *{font-size:16px;font-weight:700}
#ticket-root #levVal{font-weight:700;color:var(--up)}
#ticket-root button:focus-visible,#ticket-root input:focus-visible{outline:2px solid var(--acc);outline-offset:1px}
#ticket-root button:disabled,#ticket-root [aria-disabled="true"]{opacity:.4;cursor:not-allowed}
`.replace(/\s+/g, ' ').trim()
}
