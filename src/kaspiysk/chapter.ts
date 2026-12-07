import * as T from 'three'
import { car } from '../art'
import { bindStick, cap, driveControls, driveMotion, norm } from '../driving'
import { icon } from '../icons'
import { comicScene, district, lane, lot, marker, marketGate, pastry, racer, rig, start, towTruck } from './art'
import './chapter.css'

type Stage = 'intro' | 'chase' | 'return' | 'ending' | 'complete'
type Pose = { x: number; z: number; angle: number }
type ChapterSave = { stage: Stage; lostChudu: boolean }
const saveKey = 'kaspiysk-99-v1'
const fresh = (): ChapterSave => ({ stage: 'intro', lostChudu: false })
const chapterTitle = 'Каспийск-99: Угнали гараж!'
const dedLine = '— Первый раз в жизни ты её вовремя не убрал.'
const radioLine = 'Внимание, гонщики! Воскресная гонка начнётся в десять утра.'
const towStart = { x: 22.0, z: 23, angle: Math.PI / 2 }
const returnStart = { x: 22, z: -24, angle: Math.PI / 2 }
const towPath = [
  { x: 30, z: 23 }, { x: 30, z: -24 }, { x: 10, z: -24 },
  { x: 10, z: -30 }, { x: 25, z: -30 }, { x: 30, z: -24 },
]
const distance = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z)
const back = (pose: Pose, length: number): Pose => ({ x: pose.x - Math.sin(pose.angle) * length, z: pose.z - Math.cos(pose.angle) * length, angle: pose.angle })

export function loadChapter(): ChapterSave {
  try {
    const value = JSON.parse(localStorage.getItem(saveKey) ?? 'null')
    if (value && ['intro', 'chase', 'return', 'ending', 'complete'].includes(value.stage)) {
      return { stage: value.stage, lostChudu: value.lostChudu === true }
    }
  } catch { /* Progress remains available for the current session. */ }
  return fresh()
}

const pages = [
  {
    kicker: 'ЛЕТО 1999 · УТРО НА РЫНКЕ',
    title: 'Два горячих чуду',
    body: '<p>Скоба нёс с рынка два горячих чуду. До воскресной гонки оставалось два дня. Красную машину они с дедом собрали в гараже № 7 почти до винтика.</p><p>Осталась мелочь: на резком левом повороте открывался багажник. Скоба задумался и машинально потянул за свой погнутый бок.</p>',
  },
  {
    kicker: 'ГАРАЖНЫЙ КООПЕРАТИВ',
    title: 'На месте гаража — пыль',
    body: '<p>Скоба свернул во двор. На месте гаража остался пыльный прямоугольник.</p><p>За углом мелькнул жёлтый эвакуатор. На прицепе стоял целый гараж, а на крыше лежал дедов бордовый ковёр.</p>',
  },
  {
    kicker: 'ТАКСОФОН ЗА УГЛОМ',
    title: 'Звонок деду',
    body: '<div class="comic-dialogue"><p>— Дед, у нас гараж украли.</p><p>— А машину?</p><p>— Вчера на улице оставил.</p></div>',
  },
  {
    kicker: 'ГАРАЖ № 7 · ГЛАВА 1',
    title: 'Успели к воскресенью',
    body: `<p>Скоба протягивает деду оставшееся чуду.</p><div class="comic-dialogue"><p>— А второе где?</p></div><p>Скоба оглядывается на багажник. Из гаража доносится радио.</p><p class="radio-line">${radioLine}</p>`,
  },
]

export class Chapter {
  private save = loadChapter()
  private city = district()
  private models = { ride: racer(), tow: towTruck(), trailer: rig(), food: pastry() }
  private comic?: ReturnType<typeof comicScene>
  private comicCamera = new T.PerspectiveCamera(35, 1, .1, 80)
  private camera = new T.OrthographicCamera(-22, 22, 17, -17, .1, 120)
  private abort = new AbortController()
  private observer = new ResizeObserver(() => this.resize())
  private canvasHost?: HTMLElement
  private page = 0
  private keys = new Set<string>()
  private stick = { x: 0, y: 0 }
  private carPose = { ...start }
  private towPose = { ...towStart }
  private trailer = back(towStart, 5.75)
  private food = { x: 0, z: 0, vx: 0, vz: 0, duration: -1 }
  private speed = 0
  private waypoint = 0
  private gate = 0
  private trunk = -1
  private clock = 0
  private time = 0
  private blocked = 0
  private pause = false
  private updateTimer = 0
  private note = ''
  private noteSpeaker = ''
  private noteTime = 0
  private pin = marker('#ffd467')
  private homePin = marker('#edb687')
  private drawScale = 1
  private audio?: AudioContext
  private traffic = [
    { model: car('#8cbabb').group, phase: 3, x: 32.75, speed: 3.2 },
    { model: car('#cab58c').group, phase: 26, x: 27.1, speed: -2.5 },
    { model: car('#ada3bc').group, phase: 4, x: 19, speed: 0 },
    { model: car('#d89791').group, phase: 2, x: -26, speed: 0 },
  ]

  constructor(private mount: HTMLElement, private renderer: T.WebGLRenderer, private exit: () => void) {
    const gl = renderer.getContext()
    const info = gl.getExtension('WEBGL_debug_renderer_info')
    if (info && /swiftshader|llvmpipe/i.test(gl.getParameter(info.UNMASKED_RENDERER_WEBGL))) this.drawScale = .83
    this.camera.up.set(0, 0, -1)
    this.pin.scale.setScalar(5.05)
    this.homePin.scale.setScalar(5.7)
    this.city.scene.add(this.pin, this.homePin, this.models.ride.group, this.models.tow, this.models.trailer, this.models.food)
    for (const { model } of this.traffic) this.city.scene.add(model)
    for (const object of [...Object.values(this.models).map(m => 'group' in m ? m.group : m), ...this.traffic.map(t => t.model)]) {
      object.traverse(child => { child.castShadow = false })
    }
    const { signal } = this.abort
    mount.addEventListener('click', event => this.action(event), { signal })
    window.addEventListener('keydown', event => this.keyDown(event), { signal })
    window.addEventListener('keyup', event => this.keys.delete(event.code), { signal })
    window.addEventListener('blur', () => this.clearInput(), { signal })
    if (this.save.stage === 'intro') this.showComic(0)
    else if (this.save.stage === 'ending' || this.save.stage === 'complete') this.showComic(3)
    else this.stage(this.save.stage)
    renderer.setAnimationLoop(ms => this.frame(ms))
  }

  private persist() {
    try { localStorage.setItem(saveKey, JSON.stringify(this.save)) }
    catch { /* This chapter can be completed without writable storage. */ }
  }

  stop() {
    this.abort.abort()
    this.observer.disconnect()
    this.renderer.setAnimationLoop(null)
    this.audio?.close().catch(() => {})
    window.speechSynthesis?.cancel()
    this.clearComic()
    this.city.scene.traverse(object => {
      // Ground decals own their textures. Clay materials and geometry are shared with the island.
      if (object instanceof T.Mesh && object.material instanceof T.MeshBasicMaterial) {
        object.material.map?.dispose()
        object.material.dispose()
        object.geometry.dispose()
      }
      if (object instanceof T.InstancedMesh) object.dispose()
      if (object instanceof T.DirectionalLight) object.shadow.dispose()
    })
  }

  private clearComic() {
    this.comic?.scene.traverse(object => {
      if (object instanceof T.DirectionalLight) object.shadow.dispose()
    })
    this.comic = undefined
  }

  private audioReady() {
    try {
      this.audio ??= new AudioContext()
      if (this.audio.state === 'suspended') void this.audio.resume().catch(() => {})
    } catch { /* The captions carry all story dialogue. */ }
  }

  private sound(kind: 'trunk' | 'couple' | 'radio') {
    if (!this.audio || this.audio.state !== 'running') return
    const ctx = this.audio
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    const now = ctx.currentTime
    const length = kind === 'radio' ? .42 : .13
    osc.type = kind === 'radio' ? 'sine' : 'triangle'
    osc.frequency.setValueAtTime(kind === 'trunk' ? 120 : 460, now)
    osc.frequency.exponentialRampToValueAtTime(kind === 'radio' ? 610 : 49, now + length)
    gain.gain.setValueAtTime(.09, now)
    gain.gain.exponentialRampToValueAtTime(.001, now + length)
    osc.connect(gain).connect(ctx.destination)
    osc.start(now)
    osc.stop(now + length)
  }

  private playRadio() {
    this.audioReady()
    this.sound('radio')
    if ('speechSynthesis' in window) {
      speechSynthesis.cancel()
      const spoken = new SpeechSynthesisUtterance(radioLine)
      spoken.lang = 'ru-RU'
      spoken.rate = .91
      speechSynthesis.speak(spoken)
    }
  }

  private bindCanvas(selector: string) {
    if (this.canvasHost) this.observer.unobserve(this.canvasHost)
    this.canvasHost = this.mount.querySelector<HTMLElement>(selector)!
    this.canvasHost.append(this.renderer.domElement)
    this.observer.observe(this.canvasHost)
    this.renderer.shadowMap.needsUpdate = true
    this.resize()
  }

  private resize() {
    if (!this.canvasHost) return
    const { clientWidth: w, clientHeight: h } = this.canvasHost
    if (!w || !h) return
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 1.45) * this.drawScale)
    this.renderer.setSize(w, h, false)
    this.comicCamera.aspect = w / h
    this.comicCamera.fov = w / h < 1.15 ? 43 : 35
    this.comicCamera.updateProjectionMatrix()
    this.follow(1)
  }

  private showComic(page: number) {
    this.clearInput()
    this.clearComic()
    this.page = page
    this.comic = comicScene(page)
    const { kicker, title, body } = pages[page]
    const finished = page === 3
    this.comicCamera.position.set(page === 1 ? 6.1 : 3.7, page === 1 ? 5.8 : 3.6, page === 1 ? 10.6 : 7.40)
    this.comicCamera.lookAt(page === 1 ? 1.5 : .45, page === 1 ? 1.1 : 1.03, .1)
    this.mount.innerHTML = `
      <main class="chapter-comic">
        <header class="chapter-comic-top"><button class="chapter-soft" data-chapter="exit">${icon('back', 18)} В меню</button><span>КАСПИЙСК / 1999</span></header>
        <article class="comic-sheet">
          <div class="comic-art" aria-label="Пластилиновая иллюстрация" id="comic-art"></div>
          <section class="comic-prose">
            <span class="comic-kicker">${kicker}</span>
            <h1>${title}</h1>${body}
            <div class="comic-actions">
              ${finished
                ? `<button class="chapter-soft" data-chapter="radio">Радио</button><button class="chapter-main" data-chapter="done">В меню ${icon('arrow', 17)}</button><button class="chapter-soft" data-chapter="replay">Сыграть снова</button>`
                : `<button class="chapter-soft" data-chapter="skip">Пропустить</button><button class="chapter-main" data-chapter="next">${page === 2 ? 'За руль' : 'Дальше'} ${icon('arrow', 18)}</button>`}
            </div>
            ${finished ? '<span class="comic-index">КОНЕЦ ПЕРВОЙ ГЛАВЫ</span>' : `<span class="comic-index" aria-label="Страница ${page + 1} из 3">0${page + 1} / 03</span>`}
          </section>
        </article>
      </main>`
    this.bindCanvas('#comic-art')
  }

  private stage(value: 'chase' | 'return', phone = false) {
    this.save.stage = value
    this.persist()
    this.clearComic()
    this.carPose = { ...(value === 'chase' ? start : returnStart) }
    this.towPose = { ...towStart }
    this.trailer = value === 'chase' ? back(towStart, 5.75) : back(returnStart, 5.25)
    this.food.duration = -1
    this.trunk = -1
    this.speed = 0
    this.time = 0
    this.gate = value === 'return' ? 1 : 0
    this.waypoint = 0
    this.blocked = 0
    this.noteTime = 0
    this.pause = false
    this.clearInput()
    this.mount.innerHTML = `
      <main class="kaspiysk" aria-label="${chapterTitle}">
        <div class="kaspiysk-canvas" id="kaspiysk-canvas"></div>
        <div class="kaspiysk-edge"></div>
        <header class="kaspiysk-top"><button class="chapter-soft chapter-back" data-chapter="pause">${icon('back', 18)} <span>Меню</span></button><span class="chapter-location">КАСПИЙСК<span></span>ЛЕТО 1999</span><button class="chapter-soft chapter-reset" data-chapter="reset" title="Перезапустить этап">${icon('rotate', 18)} <span>Заново</span></button></header>
        <aside class="kaspiysk-task" id="chapter-task"></aside>
        <aside class="kaspiysk-map"><div><span>РАЙОН</span><b>↑ С</b></div><canvas id="chapter-map" width="208" height="184" aria-label="Схема района"></canvas><small><i></i> Твоя машина <i></i> <span id="map-target">Гараж</span></small></aside>
        <div class="chapter-message" id="chapter-message" role="status" hidden><strong></strong><span></span></div>
        <div class="steering chapter-steering" id="chapter-stick" aria-label="Джойстик вождения"><span></span></div>
        <button class="chapter-main chapter-couple" data-chapter="couple" id="chapter-couple" hidden>${icon('car', 21)} Перецепить <kbd>E</kbd></button>
        <button class="chapter-soft chapter-brake" data-chapter="brake" aria-label="Тормоз">Тормоз</button>
        <div class="chapter-keys"><kbd>W / ↑</kbd> Газ <kbd>A / D</kbd> Руль <kbd>S / ↓</kbd> Назад <kbd>Пробел</kbd> Тормоз</div>
        <div class="chapter-speed"><strong id="chapter-speed">00</strong><span>КМ/Ч</span></div>
        <div class="chapter-pause" id="chapter-pause" hidden>
          <section class="chapter-pause-card" role="dialog" aria-modal="true" aria-label="Пауза">
            <h2>Пауза</h2><button class="chapter-main" data-chapter="resume">Продолжить</button>
            <button class="chapter-soft" data-chapter="reset">Перезапустить этап</button>
            <button class="chapter-soft" data-chapter="exit">В главное меню</button>
          </section>
        </div>
      </main>`
    this.bindCanvas('#kaspiysk-canvas')
    bindStick(this.mount.querySelector('#chapter-stick')!, (x, y) => {
      if (!this.pause) this.stick = { x, y }
    })
    const brake = this.mount.querySelector<HTMLButtonElement>('.chapter-brake')!
    brake.addEventListener('pointerdown', event => {
      brake.setPointerCapture(event.pointerId)
      this.keys.add('Space')
    })
    for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) brake.addEventListener(event, () => this.keys.delete('Space'))
    if (phone) this.say('Дед · таксофон', dedLine, 6.8)
    this.updateHUD()
  }

  private clearInput() {
    this.keys.clear()
    this.stick = { x: 0, y: 0 }
  }

  private setPause(value: boolean) {
    this.pause = value
    this.clearInput()
    const panel = this.mount.querySelector<HTMLElement>('#chapter-pause')
    if (panel) panel.hidden = !value
    if (value) panel?.querySelector('button')?.focus()
  }

  private keyDown(event: KeyboardEvent) {
    if (this.comic) {
      if (event.code === 'ArrowRight' && this.page < 3) this.next()
      return
    }
    if (event.code === 'Escape') {
      this.setPause(!this.pause)
      return
    }
    if (this.pause || !/^(Key[WASDER]|Arrow(?:Left|Right|Up|Down)|Space)$/.test(event.code)) return
    event.preventDefault()
    this.keys.add(event.code)
    if (event.repeat) return
    if (event.code === 'KeyE') this.couple()
    if (event.code === 'KeyR') this.restart()
  }

  private next() {
    this.audioReady()
    if (this.page < 2) this.showComic(this.page + 1)
    else if (this.page === 2) this.stage('chase', true)
  }

  private restart() {
    if (this.save.stage === 'chase' || this.save.stage === 'return') this.stage(this.save.stage)
  }

  private action(event: MouseEvent) {
    const action = (event.target as Element).closest<HTMLElement>('[data-chapter]')?.dataset.chapter
    if (!action) return
    this.audioReady()
    switch (action) {
      case 'exit': this.exit(); break
      case 'next': this.next(); break
      case 'skip': this.stage('chase', true); break
      case 'pause': this.setPause(true); break
      case 'resume': this.setPause(false); break
      case 'reset': this.restart(); break
      case 'couple': this.couple(); break
      case 'radio': this.playRadio(); break
      case 'done':
        this.save.stage = 'complete'
        this.persist()
        this.exit()
        break
      case 'replay':
        this.save = fresh()
        this.persist()
        this.showComic(0)
        break
    }
  }

  private say(speaker: string, text: string, seconds = 4.3) {
    this.note = text
    this.noteSpeaker = speaker
    this.noteTime = seconds
    this.updateHUD()
  }

  private get canCouple() {
    return this.save.stage === 'chase' && distance(this.carPose, this.trailer) < 5.4
  }

  private couple() {
    if (this.pause || !this.canCouple) return
    // Move the red car into the yellow cab's hitch position. The garage stays on the same trailer.
    this.carPose = {
      x: this.trailer.x + Math.sin(this.trailer.angle) * 5.25,
      z: this.trailer.z + Math.cos(this.trailer.angle) * 5.25,
      angle: this.trailer.angle,
    }
    this.speed = 0
    this.blocked = 0
    this.save.stage = 'return'
    this.persist()
    this.sound('couple')
    this.say('Гараж на крюке', 'Верни его во двор. В поворотах бери шире.')
  }

  private finish() {
    this.save.stage = 'ending'
    this.persist()
    this.showComic(3)
    this.playRadio()
  }

  private swingTrailer(old: Pose, tow: Pose, hook = 1.72): Pose {
    const hitch = back(tow, hook)
    const length = 3.53
    const angle = Math.atan2(hitch.x - old.x, hitch.z - old.z)
    return { x: hitch.x - Math.sin(angle) * length, z: hitch.z - Math.cos(angle) * length, angle }
  }

  private chase(dt: number) {
    const target = towPath[this.waypoint]
    const gap = distance(target, this.towPose)
    const speed = this.waypoint < 3 && this.time < 30 ? 5.8 : 4.35
    if (gap < speed * dt) {
      this.towPose.x = target.x
      this.towPose.z = target.z
      this.waypoint = this.waypoint === towPath.length - 1 ? 2 : this.waypoint + 1
      return
    }
    const angle = Math.atan2(target.x - this.towPose.x, target.z - this.towPose.z)
    this.towPose.angle = norm(this.towPose.angle + cap(norm(angle - this.towPose.angle), -dt * 1.98, dt * 1.98))
    this.towPose.x += (target.x - this.towPose.x) * speed * dt / gap
    this.towPose.z += (target.z - this.towPose.z) * speed * dt / gap
    this.trailer = this.swingTrailer(this.trailer, this.towPose, 2.22)
  }

  private blockedAt(pose: Pose, towing: boolean) {
    const width = towing ? 1.8 : 1.05
    const half = towing ? 2.23 : 1.62
    const sx = Math.sin(pose.angle)
    const sz = Math.cos(pose.angle)
    for (const lon of [-half, 0, half]) for (const side of [-width, 0, width]) {
      const x = pose.x + sx * lon + sz * side
      const z = pose.z + sz * lon - sx * side
      if (x < -34.8 || x > 37.1 || z < -36.5 || z > 37.5) return true
      if (this.gate < .56 && Math.abs(z - marketGate.z) < .30 && Math.abs(x - marketGate.x) < 2.76) return true
      if (this.city.obstacles.some(b => Math.abs(x - b.x) < b.w / 2 && Math.abs(z - b.z) < b.d / 2)) return true
    }
    return false
  }

  private simulate(dt: number) {
    const ctrl = driveControls(this.keys, this.stick)
    const returning = this.save.stage === 'return'
    if (this.save.stage === 'chase') this.chase(dt)
    if ((this.gate > 0 || distance(this.carPose, marketGate) < 9.2) && this.gate < 1) {
      if (this.gate === 0) this.say('Продавщица', 'Сюда, успеешь!', 4.6)
      this.gate = Math.min(1, this.gate + dt * 2.65)
      if (this.gate === 1) this.renderer.shadowMap.needsUpdate = true
    }
    const motion = driveMotion(this.speed, this.carPose.angle, ctrl, dt, returning ? 11.8 : 16.3, returning ? 1.59 : 1.96)
    this.speed = motion.speed
    const next = {
      angle: motion.angle,
      x: this.carPose.x + Math.sin(motion.angle) * this.speed * dt,
      z: this.carPose.z + Math.cos(motion.angle) * this.speed * dt,
    }
    const pulled = returning ? this.swingTrailer(this.trailer, next) : this.trailer
    const jackknifed = returning && this.speed < 0 && Math.abs(norm(next.angle - pulled.angle)) > 1.88
    if (this.blockedAt(next, false) || returning && this.blockedAt(pulled, true) || jackknifed) {
      this.speed *= .21
      this.blocked += dt
      if (this.blocked > .6 && this.noteTime <= 0) {
        this.say('Проезд тесный', 'Сдай назад, выровняй машину или нажми «Заново».')
      }
    } else {
      if (!this.save.lostChudu && this.speed > 3.6 && ctrl.x < -.56 && norm(next.angle - this.carPose.angle) > dt * .86) {
        this.save.lostChudu = true
        this.persist()
        this.trunk = 0
        const rear = back(next, 1.84)
        this.food = { ...this.food, x: rear.x, z: rear.z, vx: -Math.sin(next.angle) * 3.1, vz: -Math.cos(next.angle) * 3.1, duration: 0 }
        this.sound('trunk')
        this.say('ХЛОП!', 'Одно чуду вылетело из багажника!')
      }
      this.carPose = next
      this.trailer = pulled
      this.blocked = 0
    }
    if (this.trunk >= 0) this.trunk += dt
    if (this.food.duration >= 0 && this.food.duration < .82) {
      this.food.duration += dt
      this.food.x += this.food.vx * dt
      this.food.z += this.food.vz * dt
    }
    this.noteTime = Math.max(0, this.noteTime - dt)
    if (returning && this.speed < 1.55 && this.speed > -1.55 && distance(this.trailer, lot) < 2.05 &&
        Math.abs(Math.cos(this.trailer.angle)) < .56) this.finish()
  }

  private follow(blend: number) {
    if (!this.canvasHost) return
    const aspect = this.canvasHost.clientWidth / Math.max(1, this.canvasHost.clientHeight)
    const ahead = Math.max(0, this.speed) * .37 + 2.5
    const x = this.carPose.x + Math.sin(this.carPose.angle) * ahead
    const z = this.carPose.z + Math.cos(this.carPose.angle) * ahead - 2.5
    const half = Math.max(17.2, 21 / aspect) + Math.abs(this.speed) * .28
    this.camera.left = -half * aspect
    this.camera.right = half * aspect
    this.camera.top = half
    this.camera.bottom = -half
    this.camera.position.x = T.MathUtils.lerp(this.camera.position.x, x, blend)
    this.camera.position.z = T.MathUtils.lerp(this.camera.position.z, z, blend)
    this.camera.position.y = 66
    this.camera.lookAt(this.camera.position.x, 0, this.camera.position.z)
    this.camera.updateProjectionMatrix()
  }

  private updateHUD() {
    if (this.comic) return
    const returning = this.save.stage === 'return'
    const target = returning ? lot : this.trailer
    const meters = Math.round(distance(returning ? this.trailer : this.carPose, target))
    const close = returning && meters < 8
    const title = returning ? close ? 'Припаркуй гараж № 7' : 'Верни гараж во двор' : 'Догони эвакуатор'
    const hint = returning
      ? close ? 'Протяни прицеп на пыльный прямоугольник и остановись.' : 'Прицеп срезает угол. На поворотах бери шире.'
      : this.canCouple ? 'Подъехал! Перецепи гараж к своей машине.' : 'Ищи бордовый ковёр. По проспекту или через рынок.'
    const task = this.mount.querySelector('#chapter-task')
    const contents = `<span class="chapter-task-icon">${icon(returning ? 'flag' : 'target', 22)}</span><div><span class="task-line">${returning ? 'ВОЗВРАЩЕНИЕ' : 'ПОГОНЯ'} <b>${meters} м</b></span><strong>${title}</strong><small>${hint}</small></div>`
    if (task && task.innerHTML !== contents) task.innerHTML = contents
    const button = this.mount.querySelector<HTMLButtonElement>('#chapter-couple')
    if (button) button.hidden = !this.canCouple
    const speed = this.mount.querySelector('#chapter-speed')
    if (speed) speed.textContent = String(Math.round(Math.abs(this.speed) * 5)).padStart(2, '0')
    const message = this.mount.querySelector<HTMLElement>('#chapter-message')
    if (message) {
      message.hidden = this.noteTime <= 0
      if (!message.hidden) {
        if (message.children[0].textContent !== this.noteSpeaker) message.children[0].textContent = this.noteSpeaker
        if (message.children[1].textContent !== this.note) message.children[1].textContent = this.note
      }
    }
    const map = this.mount.querySelector<HTMLCanvasElement>('#chapter-map')
    if (map) this.miniMap(map, target)
  }

  private miniMap(canvas: HTMLCanvasElement, target: { x: number; z: number }) {
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const mapX = (x: number) => (x + 35) * 2.37
    const mapZ = (z: number) => (z + 35) * 2.45
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    ctx.fillStyle = '#397679'
    ctx.fillRect(mapX(36), 0, 50, canvas.height)
    const line = (points: number[][], color: string, width: number) => {
      ctx.beginPath()
      points.forEach(([x, z], i) => i ? ctx.lineTo(mapX(x), mapZ(z)) : ctx.moveTo(mapX(x), mapZ(z)))
      ctx.lineWidth = width
      ctx.lineJoin = ctx.lineCap = 'round'
      ctx.strokeStyle = color
      ctx.stroke()
    }
    line([[-26, lane.south], [lane.east, lane.south], [lane.east, lane.north], [lane.market, lane.north]], '#aa8b87', 10)
    line([[lane.market, lane.north], [lane.market, lane.south]], '#c49e6b', 7)
    const dot = (x: number, z: number, color: string, r: number) => {
      ctx.beginPath()
      ctx.arc(mapX(x), mapZ(z), r, 0, Math.PI * 2)
      ctx.fillStyle = color
      ctx.fill()
    }
    dot(target.x, target.z, '#f3d074', 6.6)
    dot(this.carPose.x, this.carPose.z, '#ff747d', 5.6)
  }

  private frame(ms: number) {
    const dt = Math.min(.18, Math.max(0, (ms - (this.clock || ms)) / 1000))
    this.clock = ms
    if (this.comic) {
      if (this.page === 0) {
        this.comic.hero.arms[1].rotation.x = -2.08 + Math.sin(ms / 540) * .17
        this.comic.hero.arms[1].rotation.z = -.90
      }
      this.renderer.render(this.comic.scene, this.comicCamera)
      return
    }
    if (!this.pause) {
      this.time += dt
      const steps = Math.ceil(dt / .028)
      for (let i = 0; i < steps && !this.comic; i++) this.simulate(dt / steps)
      if (this.comic) return
      this.updateTimer += dt
      if (this.updateTimer > .087) {
        this.updateTimer = 0
        this.updateHUD()
      }
    }
    this.follow(Math.min(1, dt * 6))
    const place = (g: T.Object3D, p: Pose, y = .1) => {
      g.position.set(p.x, y, p.z)
      g.rotation.y = p.angle
    }
    place(this.models.ride.group, this.carPose)
    place(this.models.tow, this.towPose)
    place(this.models.trailer, this.trailer)
    this.models.tow.visible = this.save.stage === 'chase'
    this.models.ride.lid.rotation.x = this.trunk < 0 || this.trunk >= .78 ? 0 : Math.sin(this.trunk / .78 * Math.PI) * 1.16
    for (const wheel of this.models.ride.wheels) wheel.rotation.x += this.speed * dt * 2.4
    this.models.food.visible = this.food.duration >= 0
    this.models.food.rotation.y = this.food.duration * 10
    this.models.food.position.set(this.food.x, .10 + Math.max(0, Math.sin(this.food.duration * Math.PI / .83)) * 1.33, this.food.z)
    this.city.gate.children.forEach((door, i) => { door.rotation.y = (i ? 1 : -1) * this.gate * 1.49 })
    this.city.vendor.arms[0].rotation.x = this.gate > 0 ? -.95 + Math.sin(ms / 155) * .27 : 0
    this.pin.visible = this.save.stage === 'chase'
    this.pin.position.set(this.trailer.x, .19, this.trailer.z)
    this.homePin.visible = this.save.stage === 'return'
    this.homePin.position.set(lot.x, .23, lot.z)
    for (const { model, phase, x, speed } of this.traffic) {
      const z = speed ? ((this.time * speed + phase) % 50 + 50) % 50 - 26 : phase - 22
      place(model, { x, z, angle: speed < 0 ? Math.PI : 0 })
    }
    this.renderer.render(this.city.scene, this.camera)
  }
}
