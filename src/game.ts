import * as T from 'three'
import { car, character, diorama, lighting, pieceMesh, world, ball } from './art'
import { baseHeight, carStart, egg, flags, inArena, onIsland, parts, pieceTop, plot, spawn, type Piece, type Player, type Pose, type Save } from './data'

const cap = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v))
const gap = (a: {x: number; z: number}, b: {x: number; z: number}) => Math.hypot(a.x - b.x, a.z - b.z)
const norm = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
const steer = (from: number, to: number, amount: number) => from + norm(to - from) * amount

type Events = {
  update: () => void; save: () => void; message: (text: string) => void;
  put: (p: Piece) => void; take: (id: string) => void; shot: (angle: number) => void;
  pose: (pose: Pose & { driving: boolean }) => void
}

export class Game {
  renderer: T.WebGLRenderer
  previews: string[] = []
  private menu = diorama()
  private menuCamera = new T.OrthographicCamera()
  private stage = world()
  private camera = new T.PerspectiveCamera(52, 1, .1, 140)
  private playerModel = character(0)
  private ride = car()
  private playerShadow = this.shadowBlob(.68, .53)
  private carShadow = this.shadowBlob(1.11, 1.48)
  private roomPlayers = new Map<string, { model: ReturnType<typeof character>; ride: ReturnType<typeof car>; pose: Player }>()
  private models = new Map<string, T.Group>()
  private tracer: { m: T.Mesh; p: Player; dx: number; dz: number; life: number; distance: number }[] = []
  private hits: { group: T.Group; life: number }[] = []
  private ghost?: T.Group
  private candidate?: Piece
  private pointer?: T.Vector2
  private ray = new T.Raycaster()
  private plane = new T.Plane(new T.Vector3(0, 1, 0), 0)
  private vertical = 0
  private grounded = true
  private lastSafe = { ...spawn }
  private speed = 0
  private clock = 0
  private poseDelay = 0
  private uiDelay = 0
  private shotDelay = 0
  private storeDelay = 0
  private cameraYaw = 0
  private carRoll = 0
  private rollVelocity = 0
  private upsideDown = false
  private gameActive = false
  private pause = false
  private network = false
  private player: Pose = { ...spawn }
  private vehicle: Pose = { ...carStart }
  private pieces: Piece[] = []
  private state?: Save
  private mount?: HTMLElement
  private size = { w: 0, h: 0 }
  private softwareRendering = false
  private keys = new Set<string>()
  private helpBridge = false
  private map = new Map<string, Piece>()
  private observer = new ResizeObserver(() => this.resize())

  driving = false
  building = false
  selected = 1
  turn = 0
  joystick = { x: 0, y: 0 }
  id = ''
  onlineScore = 0

  constructor(private events: Events) {
    this.renderer = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: false })
    const gl = this.renderer.getContext()
    const rendererInfo = gl.getExtension('WEBGL_debug_renderer_info')
    if (rendererInfo) {
      this.softwareRendering = /swiftshader|llvmpipe/i.test(gl.getParameter(rendererInfo.UNMASKED_RENDERER_WEBGL))
    }
    this.renderer.outputColorSpace = T.SRGBColorSpace
    this.renderer.toneMapping = T.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.25
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = T.PCFSoftShadowMap
    this.renderer.shadowMap.autoUpdate = false
    this.renderer.domElement.setAttribute('aria-label', 'Трёхмерный пластилиновый мир')
    this.renderer.domElement.setAttribute('role', 'img')
    this.previews = [0, 1, 2].map(i => this.portrait(i))
    this.stage.scene.add(this.playerModel.group, this.ride.group, this.stage.marker, this.playerShadow, this.carShadow)
    const cv = this.renderer.domElement
    cv.addEventListener('pointermove', e => {
      if (e.pointerType === 'mouse' && this.gameActive && this.building) this.target(e)
    })
    cv.addEventListener('pointerdown', e => {
      if (e.button === 2 && this.building) this.take()
      if (e.button !== 0 || !this.gameActive || this.pause) return
      if (this.building) {
        if (e.pointerType === 'mouse') {
          if (!(this.helpBridge && !this.pointer)) this.target(e)
          this.place()
        } else {
          this.target(e)
        }
      } else if (this.canShoot) this.shoot()
    })
    cv.addEventListener('contextmenu', e => e.preventDefault())
    window.addEventListener('keydown', e => this.key(e))
    window.addEventListener('keyup', e => this.keys.delete(e.code))
    window.addEventListener('blur', () => this.clearInput())
    this.renderer.setAnimationLoop(ms => this.frame(ms))
  }

  private portrait(id: number) {
    const scene = new T.Scene()
    const model = character(id)
    model.group.rotation.y = -.22
    scene.add(model.group)
    lighting(scene)
    const camera = new T.OrthographicCamera(-.94, .94, 1.13, -1.13, .1, 50)
    camera.position.set(1.8, 2.1, 7)
    camera.lookAt(0, 1.05, 0)
    this.renderer.setSize(188, 226, false)
    this.renderer.shadowMap.needsUpdate = true
    this.renderer.render(scene, camera)
    return this.renderer.domElement.toDataURL('image/png')
  }

  private shadowBlob(x: number, z: number) {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 64
    const ctx = canvas.getContext('2d')!
    const gradient = ctx.createRadialGradient(32, 32, 5, 32, 32, 32)
    gradient.addColorStop(0, 'rgba(47,30,66,.41)')
    gradient.addColorStop(1, 'rgba(47,30,66,0)')
    ctx.fillStyle = gradient
    ctx.fillRect(0, 0, 64, 64)
    const blob = new T.Mesh(new T.PlaneGeometry(x * 2, z * 2), new T.MeshBasicMaterial({
      map: new T.CanvasTexture(canvas), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1,
    }))
    blob.rotation.order = 'YXZ'
    blob.rotation.x = -Math.PI / 2
    return blob
  }

  private withoutCastShadow(object: T.Object3D) {
    object.traverse(child => { child.castShadow = false })
  }

  attach(mount: HTMLElement, active: boolean) {
    if (this.mount) this.observer.unobserve(this.mount)
    this.mount = mount
    this.gameActive = active
    this.renderer.shadowMap.needsUpdate = true
    this.pause = false
    this.clearInput()
    mount.append(this.renderer.domElement)
    this.observer.observe(mount)
    this.resize()
  }

  resize() {
    if (!this.mount) return
    const w = this.mount.clientWidth
    const h = this.mount.clientHeight
    if (!w || !h) return
    this.size = { w, h }
    const scale = this.gameActive && this.softwareRendering ? .7 : 1
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, this.gameActive ? 1.45 : 1.7) * scale)
    this.renderer.setSize(w, h, false)
    this.camera.aspect = w / h
    this.camera.fov = w < 650 ? 68 : 52
    this.camera.updateProjectionMatrix()
    const size = Math.max(16.2, (h / w) * 22.1)
    this.menuCamera.left = -size / 2 * w / h
    this.menuCamera.right = size / 2 * w / h
    this.menuCamera.top = size / 2
    this.menuCamera.bottom = -size / 2
    this.menuCamera.near = .1
    this.menuCamera.far = 100
    this.menuCamera.updateProjectionMatrix()
  }

  start(state: Save, network = false, pieces: Piece[] = []) {
    this.state = state
    this.network = network
    this.player = !network && state.stage === 2 ? { ...plot, y: 0, angle: 0 } :
      !network && state.stage === 1 ? { ...state.car, x: state.car.x - 2 } : { ...spawn }
    if (baseHeight(this.player.x, this.player.z) < 0) this.player = { ...spawn }
    this.lastSafe = { ...this.player }
    this.vertical = 0
    this.grounded = true
    this.vehicle = { ...(network ? carStart : state.car) }
    this.driving = this.building = this.upsideDown = false
    this.speed = this.carRoll = this.rollVelocity = this.cameraYaw = this.onlineScore = 0
    this.pointer = undefined
    this.helpBridge = false
    this.selected = 1
    this.turn = 0
    this.removeGhost()
    this.stage.scene.remove(this.playerModel.group, this.ride.group)
    this.playerModel = character(state.hero, state.paints.hero)
    this.ride = car(state.paints.car || undefined)
    this.withoutCastShadow(this.playerModel.group)
    this.withoutCastShadow(this.ride.group)
    this.stage.scene.add(this.playerModel.group, this.ride.group)
    this.renderer.shadowMap.needsUpdate = true
    for (const value of this.roomPlayers.values()) this.stage.scene.remove(value.model.group, value.ride.group)
    this.roomPlayers.clear()
    for (const impact of this.hits) this.stage.scene.remove(impact.group)
    this.hits = []
    for (const tracer of this.tracer) this.stage.scene.remove(tracer.m)
    this.tracer = []
    this.replacePieces(network ? pieces.slice() : state.pieces)
    this.follow(1)
  }

  setPaused(value: boolean) {
    this.pause = value
    this.clearInput()
  }

  private clearInput() {
    this.keys.clear()
    this.joystick = { x: 0, y: 0 }
  }

  private key(e: KeyboardEvent) {
    if (!this.gameActive || this.pause || e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return
    const code = e.code
    if (/^(Arrow|Key[WASD]|Space|Key[BERQFX]|Digit[1-4])/.test(code)) e.preventDefault()
    this.keys.add(code)
    if (e.repeat) return
    if (code === 'Space') this.jump()
    if (code === 'KeyE') this.interact()
    if (code === 'KeyB') this.toggleBuild()
    if (code === 'KeyR') this.driving ? this.rightCar() : this.rotate()
    if (code === 'KeyQ') this.take()
    if (code === 'KeyF') this.building ? this.place() : this.shoot()
    if (/^Digit[1-4]$/.test(code) && !this.driving) this.choose(Number(code.slice(-1)) - 1)
  }

  private target(e: PointerEvent) {
    const r = this.renderer.domElement.getBoundingClientRect()
    this.pointer = new T.Vector2((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2)
    this.helpBridge = false
  }

  get canEnter() {
    return !this.driving && gap(this.player, this.vehicle) < 2.8 && Math.abs(this.player.y - this.vehicle.y) < 1.4
  }

  get canShoot() {
    return this.network && !this.driving && !this.building && inArena(this.player.x, this.player.z)
  }

  get isFlipped() { return this.upsideDown }
  get isNearBridge() { return this.player.x < 0 && gap(this.player, { x: 0, z: 4 }) < 13 }

  interact() {
    if (this.driving) {
      this.driving = false
      const angle = this.vehicle.angle
      const options = [1, -1].map(side => ({
        x: this.vehicle.x + Math.cos(angle) * 1.75 * side,
        z: this.vehicle.z - Math.sin(angle) * 1.75 * side,
      }))
      const spot = options.find(p => this.surface(p.x, p.z, this.vehicle.y + .5) > -1) ?? options[0]
      this.player = { ...spot, y: this.vehicle.y, angle }
      if (this.surface(spot.x, spot.z, this.vehicle.y + .5) <= -1) this.player = { ...this.vehicle }
      this.speed = 0
      this.vertical = 0
      this.cameraYaw = 0
      this.storeCar()
    } else if (this.canEnter) {
      this.driving = true
      this.building = false
      this.removeGhost()
      this.cameraYaw = norm(this.vehicle.angle + Math.PI)
    } else return
    this.events.update()
  }

  rightCar() {
    if (!this.driving) return
    this.upsideDown = false
    this.carRoll = this.rollVelocity = 0
    this.speed = 0
    this.events.message('Машина снова на колёсах')
    this.events.update()
  }

  jump() {
    if (this.building && !this.grounded) return
    if (this.driving || !this.grounded) return
    this.vertical = 7.25
    this.grounded = false
    this.player.y += .035
  }

  toggleBuild() {
    if (this.driving) return
    this.building = !this.building
    this.pointer = undefined
    this.helpBridge = this.isNearBridge && !this.bridgeBuilt
    if (!this.building) this.removeGhost()
    this.events.update()
  }

  choose(index: number) {
    if (this.driving || !parts[index]) return
    if (!this.building) this.toggleBuild()
    this.selected = index
    this.turn = 0
    this.events.update()
  }

  rotate() {
    if (!this.building) return
    this.turn = (this.turn + 1) % 4
    this.events.update()
  }

  private pointerPosition() {
    if (!this.pointer) return undefined
    this.ray.setFromCamera(this.pointer, this.camera)
    return this.ray.ray.intersectPlane(this.plane, new T.Vector3()) ?? undefined
  }

  private placement(): Piece | undefined {
    const hit = this.pointerPosition()
    const assisted = this.helpBridge && this.selected === 1 && !hit
    let x = hit?.x ?? (assisted ? 0 : this.player.x + Math.sin(this.player.angle) * 3.3)
    let z = hit?.z ?? (assisted ? 4 : this.player.z + Math.cos(this.player.angle) * 3.3)
    x = Math.round(x * 2) / 2
    z = Math.round(z * 2) / 2
    if (!onIsland(x, z) || gap(this.player, { x, z }) > 13) return
    let y = Math.max(0, baseHeight(x, z))
    const obj = this.pointer && this.ray.intersectObjects([...this.models.values()], true)[0]?.object
    const support = obj ? this.map.get(obj.parent!.name) : undefined
    if (obj && support && support.type !== 2) {
      const intersection = this.ray.intersectObject(obj, false)[0]
      if (intersection?.face && intersection.face.normal.y > .6) {
        x = Math.round(intersection.point.x * 2) / 2
        z = Math.round(intersection.point.z * 2) / 2
        y = support.y + parts[support.type].h
      }
    }
    if (!onIsland(x, z) || gap(this.player, { x, z }) > 13 || y > 17) return
    if (this.selected === 1 && !support && baseHeight(x, z) < 0) y = 0
    if (this.selected !== 1 && baseHeight(x, z) < 0 && y === 0) y = -.35
    if (this.pieces.some(p => p.x === x && p.z === z && Math.abs(p.y - y) < .08)) return
    if (Math.abs(this.player.y - y) < .42 && pieceTop({ id: '', type: this.selected, x, y, z, turn: this.turn }, this.player.x, this.player.z, .1) > -Infinity) return
    return { id: this.candidate?.id ?? '', type: this.selected, x, y, z, turn: this.turn }
  }

  place() {
    if (!this.building) return
    const candidate = this.placement()
    if (!candidate) return this.events.message('Подойди ближе или выбери свободное место')
    if (this.pieces.length >= 240) return this.events.message('Деталей на карте уже 240')
    this.events.put({ ...candidate, id: globalThis.crypto?.randomUUID?.() ?? `p-${Date.now()}-${Math.random().toString(36).slice(2)}` })
    this.helpBridge = false
  }

  take() {
    if (!this.building) return
    this.pointerPosition()
    const hit = this.pointer ? this.ray.intersectObjects([...this.models.values()], true)[0]?.object : undefined
    let p = hit ? this.map.get(hit.parent!.name) : undefined
    if (!p) {
      const x = this.player.x + Math.sin(this.player.angle) * 3.3
      const z = this.player.z + Math.cos(this.player.angle) * 3.3
      p = this.pieces.filter(item => gap(item, { x, z }) < 3.8).sort((a, b) => gap(a, { x, z }) - gap(b, { x, z }))[0]
    }
    if (!p || gap(this.player, p) > 13) return this.events.message('Наведи рюкзак на деталь поближе')
    this.selected = p.type
    this.turn = p.turn
    this.events.take(p.id)
    this.events.update()
  }

  private replacePieces(pieces: Piece[]) {
    for (const model of this.models.values()) this.stage.scene.remove(model)
    this.models.clear()
    this.map.clear()
    this.pieces = pieces
    for (const p of pieces) this.addModel(p)
  }

  private addModel(piece: Piece) {
    this.map.set(piece.id, piece)
    const model = pieceMesh(piece)
    model.name = piece.id
    this.models.set(piece.id, model)
    this.stage.scene.add(model)
    this.renderer.shadowMap.needsUpdate = true
  }

  addPiece(piece: Piece) {
    if (this.map.has(piece.id)) return
    this.pieces.push(piece)
    this.addModel(piece)
    this.events.update()
  }

  removePiece(id: string) {
    const model = this.models.get(id)
    if (!model) return
    const idx = this.pieces.findIndex(p => p.id === id)
    this.pieces.splice(idx, 1)
    this.stage.scene.remove(model)
    this.renderer.shadowMap.needsUpdate = true
    this.models.delete(id)
    this.map.delete(id)
    this.events.update()
  }

  get pieceCount() { return this.pieces.length }
  get bridgeBuilt() { return this.pieces.some(p => p.type === 1 && p.turn % 2 === 0 && Math.abs(p.x) <= 1.5 && Math.abs(p.z - 4) < 1.5) }

  private removeGhost() {
    if (this.ghost) {
      this.stage.scene.remove(this.ghost)
      const mesh = this.ghost.children[0] as T.Mesh<T.BufferGeometry, T.Material>
      mesh.material.dispose()
    }
    this.ghost = undefined
    this.candidate = undefined
  }

  private updateGhost() {
    if (!this.building) return
    const p = this.placement()
    if (!p) return this.removeGhost()
    if (!this.ghost || this.candidate?.type !== p.type) {
      this.removeGhost()
      this.ghost = pieceMesh(p, true)
      this.stage.scene.add(this.ghost)
    }
    this.candidate = p
    this.ghost.position.set(p.x, p.y, p.z)
    this.ghost.rotation.y = p.turn * Math.PI / 2
  }

  remoteList(players: Player[]) {
    const others = players.filter(p => p.id !== this.id)
    for (const [id, remote] of this.roomPlayers) {
      if (others.some(p => p.id === id)) continue
      this.stage.scene.remove(remote.model.group, remote.ride.group)
      this.roomPlayers.delete(id)
    }
    others.forEach(p => this.remotePose(p))
  }

  remotePose(pose: Player) {
    if (pose.id === this.id) {
      this.onlineScore = pose.score
      this.events.update()
      return
    }
    const existing = this.roomPlayers.get(pose.id)
    if (existing) {
      existing.pose = pose
      return
    }
    const model = character(pose.hero)
    const ride = car(['#f6ab6e', '#ed97b9', '#a99aee'][pose.hero])
    this.withoutCastShadow(model.group)
    this.withoutCastShadow(ride.group)
    model.group.position.set(pose.x, pose.y, pose.z)
    ride.group.position.copy(model.group.position)
    this.stage.scene.add(model.group, ride.group)
    this.roomPlayers.set(pose.id, { model, ride, pose })
  }

  shoot() {
    if (!this.canShoot || this.shotDelay > 0) return
    this.shotDelay = .44
    this.events.shot(this.player.angle)
  }

  showShot(p: Player, angle: number, distance: number, hit: string | null) {
    const m = ball(.145, .145, .145, ['#bcec5a', '#f294ae', '#b2a4ff'][p.hero], p.x, p.y + .85, p.z)
    this.stage.scene.add(m)
    this.tracer.push({ m, p, dx: Math.sin(angle), dz: Math.cos(angle), life: 0, distance })
    if (p.id === this.id && hit) this.events.message('Попадание! +1 к счёту')
    if (hit === this.id) this.events.message('В тебя попал шарик краски!')
    if (hit) {
      const group = new T.Group()
      group.position.set(p.x + Math.sin(angle) * distance, p.y + .85, p.z + Math.cos(angle) * distance)
      for (let i = 0; i < 7; i++) {
        const a = i * Math.PI * 2 / 7
        group.add(ball(.11, .085, .09, ['#bcec5a', '#f294ae', '#b2a4ff'][p.hero], Math.cos(a) * .26, Math.sin(a) * .26, .03))
      }
      group.visible = false
      this.stage.scene.add(group)
      this.hits.push({ group, life: -.1 })
    }
    this.remotePose(p)
    this.events.update()
  }

  private surface(x: number, z: number, max: number, padding = 0) {
    let top = baseHeight(x, z)
    for (const p of this.pieces) {
      const y = pieceTop(p, x, z, padding)
      if (y <= max) top = Math.max(top, y)
    }
    return top
  }

  private wall(x: number, z: number, y: number, step: number, pad: number) {
    return this.pieces.some(p => p.y < y + .45 && pieceTop(p, x, z, pad) > y + step)
  }

  private controls() {
    const on = (...codes: string[]) => codes.some(code => this.keys.has(code)) ? 1 : 0
    return {
      x: cap(on('ArrowRight', 'KeyD') - on('ArrowLeft', 'KeyA') + this.joystick.x, -1, 1),
      y: cap(on('ArrowUp', 'KeyW') - on('ArrowDown', 'KeyS') - this.joystick.y, -1, 1),
      brake: this.keys.has('Space'),
    }
  }

  private walk(dt: number) {
    const { x, y } = this.controls()
    const moving = Math.hypot(x, y)
    const p = this.player
    const factor = dt * 6.8 / Math.max(1, moving)
    if (moving > .06) {
      p.angle = steer(p.angle, Math.atan2(x, -y), Math.min(1, dt * 21))
      const nx = p.x + x * factor
      const nz = p.z - y * factor
      if (!this.wall(nx, p.z, p.y, .62, .12)) p.x = nx
      if (!this.wall(p.x, nz, p.y, .62, .12)) p.z = nz
    }
    const top = this.surface(p.x, p.z, p.y + (this.vertical <= 0 ? .64 : .14), .06)
    if (this.vertical <= 0 && p.y <= top + .12) {
      p.y = top
      this.vertical = 0
      this.grounded = true
    } else {
      this.vertical -= dt * 10.3
      p.y += this.vertical * dt
      this.grounded = false
      if (this.vertical <= 0 && p.y <= top) {
        p.y = top
        this.vertical = 0
        this.grounded = true
      }
    }
    if (this.grounded && baseHeight(p.x, p.z) >= 0 && Math.abs(p.x) >= 4.2) this.lastSafe = { ...p, y: 0 }
    if (p.y < -.70) {
      this.player = { ...this.lastSafe }
      this.vertical = 0
      this.grounded = true
      this.events.message('Плюх! Ты снова на берегу')
    }
    const swing = Math.sin(this.clock * .016) * Math.min(1, moving) * .54
    for (let i = 0; i < 2; i++) {
      this.playerModel.legs[i].rotation.x = swing * (i ? 1 : -1)
      this.playerModel.arms[i].rotation.x = swing * (i ? -1 : 1)
    }
    this.playerModel.body.position.y = this.grounded ? Math.abs(swing) * .065 : 0
  }

  private drive(dt: number) {
    const p = this.vehicle
    const ctrl = this.controls()
    if (!this.upsideDown) {
      const opposite = ctrl.y !== 0 && this.speed * ctrl.y < -.7
      const want = ctrl.brake ? 0 : ctrl.y * (ctrl.y > 0 ? 13.5 : 5.8)
      const acceleration = ctrl.brake || opposite ? 25 : ctrl.y === 0 ? 6.5 : 9.4
      this.speed += cap(want - this.speed, -acceleration * dt, acceleration * dt)
      p.angle = norm(p.angle - ctrl.x * Math.min(1, Math.abs(this.speed) / 2) * dt * 1.69 * (this.speed >= 0 ? 1 : -1))
      const nx = p.x + Math.sin(p.angle) * this.speed * dt
      const nz = p.z + Math.cos(p.angle) * this.speed * dt
      if (this.wall(nx, nz, p.y, .79, .25)) {
        this.speed *= -.22
      } else {
        p.x = nx
        p.z = nz
      }
      const top = this.surface(p.x, p.z, p.y + .84, .17)
      const diff = top - p.y
      if (top > -.65) {
        if (diff < -.95 && Math.abs(this.speed) > 5.5) {
          this.rollVelocity = 5.7
          this.carRoll = .45
        }
        p.y += diff * Math.min(1, dt * 14)
      } else {
        p.y -= dt * 5.3
        if (p.y < -.68) {
          Object.assign(p, this.lastSafe)
          this.carRoll = this.rollVelocity = this.speed = 0
          this.events.message('Машина вернулась на берег')
        }
      }
      if (baseHeight(p.x, p.z) >= 0 && Math.abs(p.x) >= 4.3 && Math.abs(p.y) < .3) this.lastSafe = { ...p, y: 0 }
      if (this.rollVelocity) {
        this.carRoll += this.rollVelocity * dt
        if (this.carRoll >= Math.PI) {
          this.carRoll = Math.PI
          this.rollVelocity = 0
          this.upsideDown = true
          this.speed = 0
          this.events.update()
        }
      } else {
        this.carRoll = T.MathUtils.lerp(this.carRoll, ctrl.x * Math.min(.20, Math.abs(this.speed) * .016), dt * 6)
      }
    }
    this.player = { ...p }
    const front = this.surface(p.x + Math.sin(p.angle) * .87, p.z + Math.cos(p.angle) * .87, p.y + .85)
    const back = this.surface(p.x - Math.sin(p.angle) * .87, p.z - Math.cos(p.angle) * .87, p.y + .85)
    const tilt = front > -.6 && back > -.6 ? -Math.atan2(front - back, 1.74) : 0
    this.ride.group.rotation.x = T.MathUtils.lerp(this.ride.group.rotation.x, tilt, dt * 8)
    this.ride.group.rotation.z = this.carRoll
    for (const wheel of this.ride.wheels) wheel.rotation.x += this.speed * dt * 2.4
    this.storeDelay += dt
    if (this.storeDelay > .48) {
      this.storeDelay = 0
      this.storeCar()
    }
  }

  storeCar() {
    if (!this.state || this.network) return
    if (this.vehicle.y > -.12 && this.surface(this.vehicle.x, this.vehicle.z, this.vehicle.y + .8) > -.5) {
      this.state.car = { ...this.vehicle }
      this.events.save()
    }
  }

  private follow(amount: number) {
    const p = this.driving ? this.vehicle : this.player
    const wide = this.size.w >= 650
    const angle = this.driving ? norm(p.angle + Math.PI) : 0
    this.cameraYaw = steer(this.cameraYaw, angle, amount * .58)
    const riverView = !wide && !this.network && this.state?.stage === 0 && p.x < -1
      ? cap((10 - p.x) / 19, 0, 1) : 0
    const offset = this.driving ? 10 : wide ? 14.4 : 12 + riverView * 12
    const cx = p.x + Math.sin(this.cameraYaw) * offset
    const cy = p.y + (this.driving ? 7.2 : wide ? 12.7 : 11 + riverView * 12)
    const cz = p.z + Math.cos(this.cameraYaw) * offset
    this.camera.position.lerp(new T.Vector3(cx, cy, cz), amount)
    const lookX = p.x - Math.sin(this.cameraYaw) * (this.driving ? 3.2 : 1.5) + (!this.driving && this.isNearBridge ? 2.8 + riverView * 6.6 : 0)
    const lookZ = p.z - Math.cos(this.cameraYaw) * (this.driving ? 3.2 : 1.5)
    this.camera.lookAt(lookX, p.y + .55, lookZ)
    this.camera.updateMatrixWorld()
  }

  private missions() {
    const s = this.state!
    if (this.network) return
    if (s.stage === 0 && gap(this.player, this.vehicle) < 2.9 && Math.abs(this.player.y - this.vehicle.y) < 1.4) {
      s.stage = 1
      this.events.message('Машинка найдена! Садись за руль')
      this.events.save()
      this.events.update()
    }
    if (s.stage === 1 && this.driving) {
      const checkpoint = flags[s.flags]
      if (checkpoint && gap(this.vehicle, checkpoint) < 2.4 && this.vehicle.y < 1.5) {
        s.flags++
        this.renderer.shadowMap.needsUpdate = true
        this.events.message(s.flags === 3 ? 'Все флажки! Езжай к своему участку' : `Флажок ${s.flags} из 3`)
        this.events.save()
        this.events.update()
      }
      if (s.flags === 3 && gap(this.vehicle, plot) < 2.15 && Math.abs(this.speed) < 1.65 && this.vehicle.y < 1.5) {
        s.stage = 2
        s.coins += 100
        this.storeCar()
        this.events.message('Приключение пройдено! +100 монет')
        this.events.save()
        this.events.update()
      }
    }
    if (!s.egg && this.driving && gap(this.vehicle, egg) < 1.85) {
      s.egg = true
      this.renderer.shadowMap.needsUpdate = true
      s.coins += 50
      this.events.message('Ты нашёл золотую скрепку! +50 монет')
      this.events.save()
      this.events.update()
    }
  }

  private frame(ms: number) {
    if (!this.size.w || !this.mount) return
    const dt = Math.min(.18, (ms - this.clock) / 1000 || .016)
    this.clock = ms
    if (!this.gameActive) {
      this.menuCamera.position.set(14 + Math.sin(ms * .00042) * 1.13, 16.4, 25)
      this.menuCamera.lookAt(0, .30, .2)
      this.menu.pals.forEach((p, i) => { p.body.position.y = Math.sin(ms * .002 + i) * .048 })
      this.renderer.render(this.menu.scene, this.menuCamera)
      return
    }
    if (!this.pause) {
      const steps = Math.ceil(dt / .03)
      for (let i = 0; i < steps; i++) {
        if (this.driving) this.drive(dt / steps)
        else this.walk(dt / steps)
      }
      this.shotDelay -= dt
      this.follow(Math.min(1, dt * 6))
      this.missions()
      this.updateGhost()
      this.poseDelay += dt
      if (this.network && this.poseDelay >= .06) {
        this.poseDelay = 0
        this.events.pose({ ...this.player, angle: norm(this.player.angle), driving: this.driving })
      }
      this.uiDelay += dt
      if (this.uiDelay >= .12) {
        this.uiDelay = 0
        this.events.update()
      }
    }
    this.playerModel.group.position.set(this.player.x, this.player.y, this.player.z)
    this.playerModel.group.rotation.y = this.player.angle
    this.playerModel.group.visible = !this.driving
    this.ride.group.position.set(this.vehicle.x, this.vehicle.y + (this.upsideDown ? 1.1 : 0), this.vehicle.z)
    this.ride.group.rotation.order = 'YXZ'
    this.ride.group.rotation.y = this.vehicle.angle
    const underPlayer = this.surface(this.player.x, this.player.z, this.player.y + .15)
    this.playerShadow.visible = !this.driving && underPlayer > -.5
    this.playerShadow.position.set(this.player.x, underPlayer + .045, this.player.z)
    this.playerShadow.material.opacity = Math.max(.22, 1 - (this.player.y - underPlayer) * .37)
    const underCar = this.surface(this.vehicle.x, this.vehicle.z, this.vehicle.y + .85)
    this.carShadow.visible = underCar > -.5
    this.carShadow.position.set(this.vehicle.x, underCar + .047, this.vehicle.z)
    this.carShadow.rotation.y = this.vehicle.angle
    this.stage.marker.visible = !this.network && this.state!.stage === 0
    this.stage.marker.position.set(this.vehicle.x, this.vehicle.y + 2.18 + Math.sin(ms * .003) * .17, this.vehicle.z)
    this.stage.marker.rotation.y = ms * .002
    this.stage.checkpoints.forEach((c, i) => { c.visible = !this.network && this.state!.stage < 2 && i >= this.state!.flags })
    this.stage.secret.visible = this.network || !this.state!.egg
    this.stage.secret.rotation.y = ms * .002
    const blend = Math.min(1, dt * 10)
    for (const { model, ride, pose } of this.roomPlayers.values()) {
      const active = pose.driving ? ride.group : model.group
      active.position.lerp(new T.Vector3(pose.x, pose.y, pose.z), blend)
      active.rotation.y = steer(active.rotation.y, pose.angle, blend)
      const hidden = pose.driving ? model.group : ride.group
      hidden.position.copy(active.position)
      hidden.visible = false
      active.visible = true
    }
    this.tracer = this.tracer.filter(t => {
      t.life += dt
      t.m.position.set(t.p.x + t.dx * t.life * 20, t.p.y + .85, t.p.z + t.dz * t.life * 20)
      if (t.life * 20 < t.distance) return true
      this.stage.scene.remove(t.m)
      return false
    })
    this.hits = this.hits.filter(hit => {
      hit.life += dt
      hit.group.visible = hit.life >= 0
      hit.group.scale.setScalar(1 + Math.max(0, hit.life) * 3)
      if (hit.life < .28) return true
      this.stage.scene.remove(hit.group)
      return false
    })
    this.renderer.render(this.stage.scene, this.camera)
  }
}
