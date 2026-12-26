import { useEffect, useEffectEvent, useLayoutEffect, useRef } from 'react'

const controlsSelector = 'button, summary, select, input, textarea, a[href]'
const directions = {
  arrowleft: [-1, 0], a: [-1, 0],
  arrowright: [1, 0], d: [1, 0],
  arrowup: [0, -1], w: [0, -1],
  arrowdown: [0, 1], s: [0, 1],
} as const

function menuControls(root: HTMLElement) {
  return Array.from(root.querySelectorAll<HTMLElement>(controlsSelector)).filter((control) => {
    if (control.matches(':disabled, [aria-disabled="true"], [tabindex="-1"]')) return false
    if (control.closest('[hidden], [inert], dialog:not([open])')) return false
    const details = control.closest('details:not([open])')
    return !details || control === details.querySelector(':scope > summary')
  })
}

export function focusMenuChoice(root: HTMLElement, selector: string) {
  const choices = menuControls(root).filter((control) => control.matches(selector))
  const selected = choices.find((control) => control.matches('[aria-pressed="true"], [data-selected="true"]'))
  const choice = selected ?? choices[0]
  choice?.focus()
}

function directionalControl(controls: HTMLElement[], current: HTMLElement, [x, y]: readonly [number, number]) {
  const origin = current.getBoundingClientRect()
  // DOM order is available even in environments without layout.
  if (!origin.width && !origin.height) return controls[controls.indexOf(current) + x + y]

  let nearest: HTMLElement | undefined
  let bestDistance = Infinity
  let bestAligned = false
  for (const control of controls) {
    if (!control.getClientRects().length) continue
    const rect = control.getBoundingClientRect()
    const dx = (rect.left + rect.right - origin.left - origin.right) / 2
    const dy = (rect.top + rect.bottom - origin.top - origin.bottom) / 2
    const forward = dx * x + dy * y
    if (forward <= 1) continue
    const sideways = x ? Math.max(0, rect.top - origin.bottom, origin.top - rect.bottom)
      : Math.max(0, rect.left - origin.right, origin.left - rect.right)
    const distance = forward + 3 * sideways + 0.1 * Math.abs(x ? dy : dx)
    const aligned = sideways === 0
    if ((aligned && !bestAligned) || (aligned === bestAligned && distance < bestDistance)) {
      nearest = control
      bestDistance = distance
      bestAligned = aligned
    }
  }
  return nearest
}

type MenuNavigationOptions = {
  onRanking?: () => void
  onEscape?: () => void
  defaultEnter?: boolean
  initial: string
  onBack?: (control: HTMLElement | null, root: HTMLElement) => void
  afterConfirm?: (control: HTMLElement, root: HTMLElement) => void
  enabled?: boolean
}

export function useMenuNavigation({
  initial, onRanking, onEscape, defaultEnter, onBack, afterConfirm, enabled = true,
}: MenuNavigationOptions) {
  const ref = useRef<HTMLElement>(null)

  useLayoutEffect(() => {
    if (enabled && ref.current) focusMenuChoice(ref.current, initial)
  }, [enabled, initial])

  const handleKey = useEffectEvent((event: KeyboardEvent) => {
    const root = ref.current
    if (!root || root.closest('[hidden]') || event.defaultPrevented || event.isComposing || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return

    const key = event.key.toLowerCase()
    const active = document.activeElement
    if (active && active !== document.body && !root.contains(active)) return
    const editable = 'input:not([type="range"]), textarea, [contenteditable]:not([contenteditable="false"])'
    const target = event.target instanceof Element ? event.target : active
    if (target?.closest(editable) || active?.closest(editable)) return

    const dialog = root.querySelector<HTMLDialogElement>('dialog[open]')
    const controls = menuControls(dialog ?? root)
    const current = controls.find((control) => control === active)

    if (!dialog && onRanking && (key === 'r' || key === 'escape')) {
      if (current?.matches('select, input')) return
      event.preventDefault()
      if (!event.repeat) {
        if (key === 'r') onRanking()
        else if (onEscape) onEscape()
        else onBack?.(current ?? null, root)
      }
      return
    }
    if (key === 'backspace') {
      event.preventDefault()
      if (event.repeat) return
      if (dialog) dialog.close()
      else onBack?.(current ?? null, root)
      return
    }
    if (key === 'enter') {
      if (current?.matches('select, input')) return
      event.preventDefault()
      if (event.repeat) return
      if (!current) {
        if (!dialog && defaultEnter) {
          root.querySelector<HTMLElement>(initial)?.click()
          return
        }
        focusMenuChoice(dialog ?? root, dialog ? 'button' : initial)
        return
      }
      current.click()
      if (!dialog) afterConfirm?.(current, root)
      return
    }

    const direction = directions[key as keyof typeof directions]
    if (!direction) return
    // Keep the native arrows that change a select or volume slider.
    if (key.startsWith('arrow') && active?.matches('[role="region"][tabindex]')) return
    if (key.startsWith('arrow') && current?.matches('select') && direction[1]) return
    if (key.startsWith('arrow') && current?.matches('input[type="range"]') && direction[0]) return
    event.preventDefault()
    if (current) directionalControl(controls, current, direction)?.focus()
    else focusMenuChoice(dialog ?? root, dialog ? 'button' : initial)
  })

  useEffect(() => {
    if (!enabled) return
    // Handle menu keys before any gameplay listener on window.
    const onKeyDown = (event: KeyboardEvent) => handleKey(event)
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [enabled])

  return ref
}
