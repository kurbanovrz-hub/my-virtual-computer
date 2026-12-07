export const cap = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))
export const norm = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle))

export function driveControls(keys: Set<string>, joystick: { x: number; y: number }) {
  const on = (...codes: string[]) => codes.some(code => keys.has(code)) ? 1 : 0
  return {
    x: cap(on('ArrowRight', 'KeyD') - on('ArrowLeft', 'KeyA') + joystick.x, -1, 1),
    y: cap(on('ArrowUp', 'KeyW') - on('ArrowDown', 'KeyS') - joystick.y, -1, 1),
    brake: keys.has('Space'),
  }
}

export function driveMotion(speed: number, angle: number, ctrl: ReturnType<typeof driveControls>, dt: number, topSpeed = 13.5, turnRate = 1.69) {
  const opposite = ctrl.y !== 0 && speed * ctrl.y < -.7
  const want = ctrl.brake ? 0 : ctrl.y * (ctrl.y > 0 ? topSpeed : 5.8)
  const acceleration = ctrl.brake || opposite ? 25 : ctrl.y === 0 ? 6.5 : 9.4
  const nextSpeed = speed + cap(want - speed, -acceleration * dt, acceleration * dt)
  const steering = -ctrl.x * Math.min(1, Math.abs(nextSpeed) / 2) * dt * turnRate * (nextSpeed >= 0 ? 1 : -1)
  return { speed: nextSpeed, angle: norm(angle + steering) }
}

export function bindStick(stick: HTMLElement, input: (x: number, y: number) => void) {
  let pointer: number | undefined
  const move = (event: PointerEvent) => {
    if (pointer !== event.pointerId) return
    const bounds = stick.getBoundingClientRect()
    const x = event.clientX - bounds.x - bounds.width / 2
    const y = event.clientY - bounds.y - bounds.height / 2
    const size = Math.max(27, Math.hypot(x, y))
    input(x / size, y / size)
    stick.style.setProperty('--jx', `${x / size * 27}px`)
    stick.style.setProperty('--jy', `${y / size * 27}px`)
  }
  stick.addEventListener('pointerdown', event => {
    if (pointer !== undefined) return
    pointer = event.pointerId
    stick.setPointerCapture(event.pointerId)
    move(event)
  })
  stick.addEventListener('pointermove', move)
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
    stick.addEventListener(name, event => {
      if (pointer !== event.pointerId) return
      pointer = undefined
      input(0, 0)
      stick.style.setProperty('--jx', '0px')
      stick.style.setProperty('--jy', '0px')
    })
  }
}
