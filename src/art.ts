import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { arena, egg, flags, heroes, parts, plot, type Piece } from './data'

function clayTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 128
  const ctx = canvas.getContext('2d')!
  const field = ctx.createImageData(128, 128)
  let seed = 80
  for (let i = 0; i < field.data.length; i += 4) {
    seed = (1664525 * seed + 1013904223) >>> 0
    const x = i / 4 % 128
    const y = Math.floor(i / 512)
    const value = 164 + 24 * Math.sin(x * .095 + Math.sin(y * .16) * 2) + (seed % 48)
    field.data.set([value, value, value, 255], i)
  }
  ctx.putImageData(field, 0, 0)
  const texture = new T.CanvasTexture(canvas)
  texture.wrapS = texture.wrapT = T.RepeatWrapping
  texture.repeat.set(2, 2)
  return texture
}

const texture = clayTexture()
const materials = new Map<string, T.MeshStandardMaterial>()
const geometries = new Map<string, T.BufferGeometry>()

export function clay(color: string) {
  if (!materials.has(color)) {
    materials.set(color, new T.MeshStandardMaterial({ color, roughness: .84, bumpMap: texture, bumpScale: .065 }))
  }
  return materials.get(color)!
}

function geometry(key: string, make: () => T.BufferGeometry) {
  if (!geometries.has(key)) geometries.set(key, make())
  return geometries.get(key)!
}

function mesh(g: T.BufferGeometry, color: string, x: number, y: number, z: number) {
  const m = new T.Mesh(g, clay(color))
  m.position.set(x, y, z)
  m.castShadow = m.receiveShadow = true
  return m
}

export function batchStatic(root: T.Object3D, excluded: T.Object3D[] = []) {
  root.updateMatrixWorld(true)
  const groups = new Map<string, T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>[]>()
  const collect = (object: T.Object3D) => {
    if (excluded.includes(object)) return
    if (object instanceof T.Mesh && object.material instanceof T.MeshStandardMaterial) {
      const key = [object.geometry.id, object.material.uuid, object.castShadow, object.receiveShadow].join('/')
      const group = groups.get(key) ?? []
      group.push(object)
      groups.set(key, group)
    }
    for (const child of object.children) collect(child)
  }
  collect(root)
  const inverse = root.matrixWorld.clone().invert()
  const matrix = new T.Matrix4()
  for (const group of groups.values()) {
    if (group.length < 2) continue
    const first = group[0]
    const batch = new T.InstancedMesh(first.geometry, first.material, group.length)
    batch.castShadow = first.castShadow
    batch.receiveShadow = first.receiveShadow
    group.forEach((object, index) => {
      batch.setMatrixAt(index, matrix.multiplyMatrices(inverse, object.matrixWorld))
      object.removeFromParent()
    })
    batch.computeBoundingSphere()
    root.add(batch)
  }
}

export function box(w: number, h: number, d: number, color: string, x = 0, y = 0, z = 0, r = .16) {
  r = Math.min(w / 2, h / 2, d / 2, r)
  return mesh(geometry(`b${w},${h},${d},${r}`, () => new RoundedBoxGeometry(w, h, d, 2, r)), color, x, y, z)
}

export function ball(w: number, h: number, d: number, color: string, x = 0, y = 0, z = 0) {
  const m = mesh(geometry('ball', () => new T.SphereGeometry(1, 24, 16)), color, x, y, z)
  m.scale.set(w, h, d)
  return m
}

export function cylinder(top: number, bottom: number, h: number, color: string, x: number, y: number, z: number, sides = 24) {
  return mesh(geometry(`c${top},${bottom},${h},${sides}`, () => new T.CylinderGeometry(top, bottom, h, sides)), color, x, y, z)
}

export function torus(r: number, tube: number, color: string, x = 0, y = 0, z = 0) {
  return mesh(geometry(`t${r},${tube}`, () => new T.TorusGeometry(r, tube, 10, 32)), color, x, y, z)
}

function loop(w: number, h: number, color: string, x: number, y: number, z: number, tilt: number) {
  const ring = torus(.3, .091, color, x, y, z)
  ring.scale.set(w, h, 1)
  ring.rotation.z = tilt
  return ring
}

export function character(id: number, paint = '') {
  const group = new T.Group()
  const color = paint || heroes[id].color
  const dark = '#352744'
  const white = '#fff7e7'
  const limbs = id === 0 ? '#7564a2' : id === 1 ? '#b95579' : '#6553ad'
  const arms: T.Object3D[] = []
  const legs: T.Object3D[] = []
  const body = new T.Group()
  group.add(body)
  for (const s of [-1, 1]) {
    const leg = new T.Group()
    leg.position.set(s * .25, .37, 0)
    leg.add(ball(.16, .23, .16, limbs, 0, -.13, 0), box(.39, .22, .47, limbs, 0, -.27, .1, .1))
    group.add(leg)
    legs.push(leg)
    const arm = new T.Group()
    arm.position.set(s * (id === 0 ? .57 : .51), .95, 0)
    arm.rotation.z = s * .32
    arm.add(ball(.13, .25, .14, limbs, s * .06, -.12, 0), ball(.17, .16, .16, color, s * .1, -.32, .035))
    body.add(arm)
    arms.push(arm)
  }
  if (id === 0) {
    body.add(box(1.19, .99, .79, color, 0, 1.02, 0, .24))
    body.add(box(.75, .46, .13, dark, 0, 1.13, .39, .125))
    body.add(ball(.165, .17, .05, white, 0, 1.14, .461), ball(.075, .09, .035, dark, .033, 1.14, .501))
    body.add(box(.25, .045, .055, '#769a32', -.01, .79, .398, .02))
    body.add(loop(.67, 1.08, '#e6e2ff', -.23, 1.67, .015, -.25))
    body.add(ball(.068, .068, .02, '#ffda78', .37, .81, .405))
  } else if (id === 1) {
    body.add(ball(.57, .56, .44, color, 0, 1, 0))
    body.add(loop(.75, 1.25, color, -.26, 1.67, -.02, .3), loop(.70, 1.14, color, .25, 1.65, -.025, -.31))
    for (const s of [-1, 1]) {
      body.add(ball(.095, .125, .054, white, s * .16, 1.11, .395))
      body.add(ball(.046, .075, .038, dark, s * .16 + .012, 1.105, .443))
      body.add(ball(.11, .055, .025, '#ffc2ca', s * .31, .94, .36))
    }
    body.add(ball(.086, .038, .022, '#993956', 0, .96, .436), ball(.25, .22, .065, '#ffbac4', 0, .72, .342))
  } else {
    const bodyShape = new T.Shape()
    bodyShape.moveTo(-.56, .48)
    bodyShape.quadraticCurveTo(-.67, .51, -.56, .74)
    bodyShape.lineTo(-.18, 1.64)
    bodyShape.quadraticCurveTo(-.02, 1.88, .14, 1.64)
    bodyShape.lineTo(.56, .73)
    bodyShape.quadraticCurveTo(.68, .47, .43, .45)
    bodyShape.closePath()
    const g = geometry('zig', () => new T.ExtrudeGeometry(bodyShape, {
      depth: .44, bevelEnabled: true, bevelSize: .10, bevelThickness: .12, bevelSegments: 4, steps: 1,
    }))
    body.add(mesh(g, color, 0, 0, -.22))
    body.add(loop(.59, 1.04, '#ffdf83', .13, 1.78, -.06, -.45))
    for (const s of [-1, 1]) {
      body.add(ball(.093, .12, .044, white, s * .14, 1.11, .333))
      body.add(ball(.042, .065, .037, dark, s * .14 + .014, 1.10, .374))
    }
    body.add(ball(.10, .042, .04, '#49387d', 0, .92, .342), box(.34, .08, .085, '#fddd8b', 0, .68, .355, .038))
  }
  return { group, body, arms, legs }
}

export function car(color = '#ff7852') {
  const group = new T.Group()
  const wheels: T.Group[] = []
  const cream = '#ffe3a4'
  group.add(box(1.73, .53, 2.71, color, 0, .61, 0, .24))
  group.add(box(1.63, .23, 1.14, color, 0, .91, .67, .11))
  group.add(box(1.48, .64, 1.26, '#3e6272', 0, 1.14, -.36, .25))
  group.add(box(1.63, .18, 1.38, color, 0, 1.49, -.37, .085))
  group.add(box(.069, .42, .085, color, .75, 1.17, -.35), box(.069, .42, .085, color, -.75, 1.17, -.35))
  group.add(box(.74, .18, .08, '#5c4760', 0, .64, 1.35))
  group.add(box(1.67, .17, .21, cream, 0, .39, 1.34), box(1.61, .16, .18, cream, 0, .39, -1.3))
  for (const s of [-1, 1]) {
    group.add(ball(.19, .15, .085, cream, s * .57, .68, 1.34))
    group.add(ball(.17, .10, .07, '#d54964', s * .58, .65, -1.34))
    group.add(box(.067, .11, .29, cream, s * .86, .80, -.36))
    for (const z of [-.87, .87]) {
      const wheel = new T.Group()
      wheel.position.set(s * .86, .44, z)
      const tire = torus(.29, .155, '#3b334b')
      tire.rotation.y = Math.PI / 2
      const hub = cylinder(.20, .20, .28, cream, 0, 0, 0)
      hub.rotation.z = Math.PI / 2
      wheel.add(tire, hub)
      group.add(wheel)
      wheels.push(wheel)
    }
  }
  return { group, wheels }
}

function tree(x: number, z: number, size: number, variant = 0) {
  const group = new T.Group()
  group.position.set(x, 0, z)
  group.scale.setScalar(size)
  group.add(cylinder(.16, .24, 1.9, '#a8755b', 0, .93, 0))
  const palettes = [['#338470', '#51a984', '#75bb84'], ['#769b4f', '#9dbb59', '#c4d46a'], ['#a374a8', '#cb8eaf', '#e7a5ba']]
  const colors = palettes[variant % palettes.length]
  group.add(ball(.9, 1.15, .87, colors[0], -.2, 1.95, 0))
  group.add(ball(.79, .9, .73, colors[1], .42, 2.36, -.07))
  group.add(ball(.64, .77, .60, colors[2], -.15, 2.89, .04))
  return group
}

function bush(x: number, z: number, s: number, color: string) {
  const group = new T.Group()
  group.add(ball(s, s * .64, s * .77, color, x, s * .28, z))
  group.add(ball(s * .68, s * .59, s * .60, color, x + s * .66, s * .28, z + s * .1))
  return group
}

function flower(x: number, z: number, color: string, s = 1) {
  const group = new T.Group()
  group.position.set(x, 0, z)
  group.scale.setScalar(s)
  group.add(cylinder(.023, .027, .37, '#558653', 0, .16, 0))
  for (let i = 0; i < 5; i++) {
    const a = i * Math.PI * .4
    group.add(ball(.088, .055, .088, color, Math.cos(a) * .095, .345, Math.sin(a) * .095))
  }
  group.add(ball(.086, .06, .086, '#ffd780', 0, .38, 0))
  return group
}

function house(color: string, x: number, z: number, s = 1) {
  const group = new T.Group()
  group.position.set(x, 0, z)
  group.scale.setScalar(s)
  group.add(box(3, 2.2, 2.6, color, 0, 1.1, 0, .33))
  for (const side of [-1, 1]) {
    const roof = box(2.04, .28, 3.04, '#a36ab4', side * .83, 2.48, 0, .14)
    roof.rotation.z = -side * .48
    group.add(roof)
  }
  group.add(box(.80, 1.28, .14, '#975869', .47, .64, 1.29))
  group.add(box(.89, .76, .16, '#fff0bc', -.65, 1.36, 1.3))
  group.add(box(.53, .52, .08, '#84bed0', -.65, 1.36, 1.4))
  group.add(box(.058, .58, .05, '#fff0bc', -.65, 1.36, 1.45))
  group.add(box(.58, .058, .05, '#fff0bc', -.65, 1.36, 1.45))
  group.add(box(.60, .85, .6, '#e98179', .85, 2.65, -.64, .13))
  return group
}

function sign(text: string, x: number, z: number, color = '#604888') {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 128
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.roundRect(0, 0, 512, 128, 34)
  ctx.fill()
  ctx.fillStyle = '#fff5dc'
  ctx.textAlign = 'center'
  ctx.font = 'bold 58px system-ui'
  ctx.fillText(text, 256, 85, 475)
  const tex = new T.CanvasTexture(canvas)
  tex.colorSpace = T.SRGBColorSpace
  const group = new T.Group()
  group.position.set(x, 0, z)
  const face = new T.Mesh(new T.PlaneGeometry(3.1, .78), new T.MeshBasicMaterial({ map: tex, transparent: true, side: T.DoubleSide }))
  face.position.set(0, 1.31, .08)
  group.add(cylinder(.09, .12, 1.1, '#9b745a', 0, .53, 0), face)
  return group
}

export function pieceMesh(piece: Piece, ghost = false) {
  const part = parts[piece.type]
  let m
  if (piece.type === 2) {
    const g = geometry('ramp', () => {
      const shape = new T.Shape()
      shape.moveTo(-part.w / 2, 0)
      shape.lineTo(part.w / 2, 0)
      shape.lineTo(part.w / 2, part.h)
      shape.lineTo(-part.w / 2, .06)
      shape.closePath()
      return new T.ExtrudeGeometry(shape, { depth: part.d, bevelEnabled: true, bevelSize: .045, bevelThickness: .045, bevelSegments: 2 }).translate(0, 0, -part.d / 2)
    })
    m = mesh(g, part.color, 0, 0, 0)
  } else if (piece.type === 3) {
    m = cylinder(.50, .50, part.h, part.color, 0, part.h / 2, 0)
  } else {
    m = box(part.w, part.h, part.d, part.color, 0, part.h / 2, 0, .18)
  }
  if (ghost) {
    m.material = m.material.clone()
    m.material.transparent = true
    m.material.opacity = .50
    m.material.emissive.set('#8662b9')
    m.material.emissiveIntensity = .3
    m.material.depthWrite = false
    m.castShadow = false
  }
  const group = new T.Group()
  group.add(m)
  group.position.set(piece.x, piece.y, piece.z)
  group.rotation.y = piece.turn * Math.PI / 2
  return group
}

function bridgePlanks(scene: T.Object3D, z: number, ends: number[], scale = 1) {
  for (const x of ends) {
    for (let i = -2; i <= 2; i++) {
      scene.add(box(.52 * scale, .28, .51 * scale, i % 2 ? '#c28764' : '#da9c72', x, -.12, z + i * .54 * scale, .09))
    }
  }
}

function ripple(scene: T.Object3D, x: number, y: number, z: number, w: number) {
  const line = ball(w, .011, .065, '#a7eced', x, y, z)
  line.castShadow = false
  scene.add(line)
}

function alongRoad(scene: T.Object3D, x1: number, z1: number, x2: number, z2: number, w: number) {
  const l = Math.hypot(x2 - x1, z2 - z1)
  const a = Math.atan2(x2 - x1, z2 - z1)
  const road = box(w, .075, l + w * .77, '#a694a5', (x1 + x2) / 2, -.013, (z1 + z2) / 2, .037)
  road.rotation.y = a
  scene.add(road)
  const count = Math.floor(l / 1.7)
  for (let i = 1; i <= count; i++) {
    const dash = box(.12, .026, .68, '#fdf1d2', T.MathUtils.lerp(x1, x2, i / (count + 1)), .035, T.MathUtils.lerp(z1, z2, i / (count + 1)), .014)
    dash.rotation.y = a
    scene.add(dash)
  }
}

export function lighting(scene: T.Scene, game = false) {
  scene.add(new T.HemisphereLight('#fff7ed', '#a28dae', game ? 2.2 : 2.4))
  const light = new T.DirectionalLight('#fff1cc', 2.25)
  light.position.set(-20, 35, 19)
  light.castShadow = true
  const area = game ? 37 : 17
  Object.assign(light.shadow.camera, { left: -area, right: area, top: area, bottom: -area, far: 105 })
  const resolution = game ? 1024 : 1536
  light.shadow.mapSize.set(resolution, resolution)
  light.shadow.normalBias = .048
  light.shadow.bias = -.0002
  light.shadow.radius = 3
  scene.add(light)
}

export function world() {
  const scene = new T.Scene()
  scene.background = new T.Color('#e8dcf6')
  scene.fog = new T.Fog('#e8dcf6', 40, 95)
  lighting(scene, true)
  scene.add(box(57, 2.9, 55, '#ae826e', 5, -2.6, -2, 1.9))
  const water = box(8.3, .55, 54, '#65c5d2', 0, -1.15, -2, .26)
  scene.add(water)
  scene.add(box(19.5, 1.65, 54, '#9ab969', -13.45, -.827, -2, .4))
  scene.add(box(29.35, 1.65, 54, '#a1bf71', 18.37, -.827, -2, .4))
  for (const side of [-1, 1]) {
    scene.add(box(.9, 1.6, 6, '#a0bd73', side * 3.35, -.8, -11, .30))
    for (let z = -26; z <= 23; z += 3.8) {
      ripple(scene, side * (1.4 + .6 * Math.cos(z)), -.855, z, .34 + .2 * Math.sin(z))
      if (Math.abs(z - 4) > 3 && Math.abs(z + 11) > 4) {
        scene.add(ball(.33, .23, .45, '#cab087', side * 3.88, .02, z))
      }
    }
  }
  bridgePlanks(scene, 4, [-3.48, -2.97, -2.46, 2.46, 2.97, 3.48])
  for (const x of [-3.4, -2.3, 2.3, 3.4]) {
    for (const z of [2.47, 5.53]) scene.add(box(.25, .85, .25, '#a86e5a', x, .28, z, .10))
  }
  scene.add(sign('МОСТ →', -8, 1.2), sign('ДЕТАЛИ', -12, 7.8, '#56795f'), sign('ТВОЙ УЧАСТОК', 24, 7.4))
  scene.add(sign('АРЕНА', 26, -2.7, '#a76381'), sign('УЗКОЕ МЕСТО', -5.4, -11, '#56795f'))
  for (const [i, x] of [-12.3, -11.4, -13.2, -12.2].entries()) {
    const scrap = box(i === 1 ? 1.65 : .65, .32, .57, parts[i].color, x, .17, 8.9 + i * .4, .12)
    scrap.rotation.y = i * .89
    scene.add(scrap)
  }
  alongRoad(scene, 10, -21, 10, 13, 3.7)
  alongRoad(scene, 10, 13, 15, 17, 3.7)
  alongRoad(scene, 15, 17, 27, 17, 3.7)
  alongRoad(scene, 24, 17, 24, 10.7, 3.3)
  alongRoad(scene, 10, -10, 19, -10, 3.7)
  scene.add(box(9, .08, 7, '#dbbd90', plot.x, .02, plot.z, .039))
  for (const x of [20, 28]) for (let z = 8; z <= 14; z += 1) {
    scene.add(box(.12, .024, .48, '#fff3cb', x, .08, z, .012))
  }
  const parking = torus(1.64, .055, '#fff1be', plot.x, .105, plot.z)
  parking.rotation.x = -Math.PI / 2
  scene.add(parking)
  scene.add(cylinder(7.15, 7.2, .14, '#dfa6b5', arena.x, -.03, arena.z, 48))
  const arenaRing = torus(6.55, .085, '#f9dcc8', arena.x, .115, arena.z)
  arenaRing.rotation.x = -Math.PI / 2
  scene.add(arenaRing)
  for (let i = 0; i < 6; i++) {
    const angle = i * Math.PI / 3
    const x = arena.x + Math.cos(angle) * 5.7
    const z = arena.z + Math.sin(angle) * 5.7
    scene.add(ball(.63, .28, .56, ['#b990ef', '#f8d376', '#7bced9'][i % 3], x, .11, z))
  }
  const checkpoints = flags.map(({ x, z }, i) => {
    const group = new T.Group()
    group.position.set(x, 0, z)
    const ring = torus(1.54, .075, '#f5cf5a', 0, .06, 0)
    ring.rotation.x = -Math.PI / 2
    group.add(ring, cylinder(.055, .085, 2.95, '#fff2d4', .94, 1.475, 0))
    const pennant = box(.92, .56, .10, '#f6bc49', 1.32, 2.7, 0, .048)
    group.add(pennant)
    const badge = sign(String(i + 1), 1.32, .065, '#a16b42')
    badge.children[0].visible = false
    badge.scale.set(.17, .43, .22)
    badge.position.y = 2.15
    group.add(badge)
    scene.add(group)
    return group
  })
  const trees = [
    [-18, 3, 1.25], [-19, 17, 1.6], [-15, -8, 1.5], [-20, -20, 1.55], [-9, -20, 1.18],
    [-8, 18, 1.4], [-16, 22, 1.52], [-6, -5, .9], [-11, -25, 1.17], [6, -20, 1.23],
    [16, -23, 1.4], [28, -22, 1.52], [24, -24, 1.72], [30, -26, 1.65], [31, 18, 1.28],
    [30, 3, 1.32], [15, 5, 1.12], [7, 19, 1.34], [29, 22, 1.15], [17, -3, 1.17],
  ]
  trees.forEach(([x, z, s], i) => {
    scene.add(tree(x, z, s, i % 4), bush(x + 1.2, z + .6, .53, i % 2 ? '#b8ca74' : '#76a760'))
    for (let j = 0; j < 3; j++) {
      scene.add(flower(x + Math.sin(j * 2 + i) * 1.6, z + 1.2 + j * .35, ['#fff3cf', '#eb9bbd', '#bba1f0'][j], .9))
    }
  })
  scene.add(house('#edb894', -16, -13), house('#f1cc92', 21, -20, .85), house('#e9a591', -15, 15, .85))
  const secret = new T.Group()
  secret.position.set(egg.x, .6, egg.z)
  secret.add(ball(.55, .65, .49, '#ffd36a'), loop(.7, 1.12, '#f696ac', .04, .54, 0, -.22))
  scene.add(secret)
  const marker = torus(.37, .11, '#ffe083')
  marker.position.y = 2.35
  batchStatic(scene, [...checkpoints, secret])
  return { scene, checkpoints, secret, marker }
}

export function diorama() {
  const scene = new T.Scene()
  lighting(scene)
  const display = new T.Group()
  scene.add(display)
  display.add(box(19.3, 1.72, 13.5, '#b88980', 0, -1.12, 0, .83))
  display.add(box(18.7, .8, 13, '#6ec7d8', 0, -.32, 0, .38))
  display.add(box(8.07, .69, 13.25, '#9abb6b', -5.53, -.08, 0, .34))
  display.add(box(8.07, .69, 13.25, '#a5c37a', 5.53, -.08, 0, .34))
  for (let i = 0; i < 10; i++) {
    const z = i * 1.2 - 5.35
    ripple(display, .55 + .37 * Math.sin(i * 3), .10, z, .30 + .14 * Math.cos(i * 5))
    ripple(display, -.58, .102, z + .35, .21)
    if (i % 3 === 0) {
      for (const s of [-1, 1]) display.add(ball(.24, .17, .35, '#ddc393', s * 1.6, .23, z))
    }
  }
  for (let i = 0; i < 9; i++) {
    const x = -2 + i * .50
    const plank = box(.47, .21, 2.42, i % 2 ? '#e1ac7e' : '#d29970', x, .30 + Math.cos(x * .8) * .15, 1.57, .082)
    plank.rotation.z = -Math.sin(x * .8) * .16
    display.add(plank)
  }
  for (const z of [.38, 2.77]) {
    for (const x of [-1.96, -.64, .64, 1.96]) display.add(box(.19, .66, .19, '#a97569', x, .72, z, .09))
    display.add(box(4.5, .14, .15, '#ba836d', 0, .95, z, .069))
  }
  const rows = [
    [-7.7, -4.9, 1.21, 0], [-4.2, -4.8, .88, 1], [2.8, -4.8, 1.04, 2], [7.8, -4.8, 1.12, 0],
    [8.15, 3.99, 1.03, 1], [-8.13, 4.30, .91, 0], [-5.1, 4.9, .68, 1], [7.95, -.75, .79, 2],
  ]
  for (const [x, z, s, flavor] of rows) {
    const t = tree(x, z, s, flavor)
    t.position.y = .24
    display.add(t)
    const b = bush(x + .72, z + .25, .41, '#89ad62')
    b.position.y = .23
    display.add(b)
  }
  const cottage = house('#ffbc88', 5.1, -2.78, 1.09)
  cottage.position.y = .25
  cottage.rotation.y = -.13
  display.add(cottage)
  display.add(box(3.7, .058, 5.45, '#ada0b1', 5.02, .28, 2.21, .028))
  for (const z of [.18, 1.23, 2.29, 3.35, 4.4]) display.add(box(.11, .025, .49, '#ffe6c7', 4.98, .32, z, .012))
  const ride = car()
  ride.group.position.set(5.02, .3, 2.85)
  ride.group.rotation.y = -.24
  ride.group.scale.setScalar(1.18)
  display.add(ride.group)
  const pals = [character(0), character(1), character(2)]
  for (const [i, x, z, size] of [[0, -3.1, 2.65, 1.48], [1, -6.45, .77, 1.18], [2, 2.69, 4.7, 1.19]]) {
    const pal = pals[i].group
    pal.position.set(x, .26, z)
    pal.rotation.y = i === 2 ? -.11 : .49
    pal.scale.setScalar(size)
    display.add(pal)
  }
  const colors = ['#f5b868', '#f08b91', '#a592ef', '#78cbe1']
  for (let i = 0; i < 7; i++) {
    const shape = box(i % 2 ? .93 : .62, .4, .58, colors[i % 4], -4.6 - (i % 3) * .71, .47 + (i > 4 ? .33 : 0), 3.2 + Math.floor(i / 3) * .56, .16)
    shape.rotation.y = i * .37
    display.add(shape)
  }
  for (let i = 0; i < 16; i++) {
    const x = (i % 2 ? -1 : 1) * (2.15 + (i % 5) * 1.35)
    const z = -5.7 + i * .71
    const f = flower(x, z, ['#fff3e8', '#f7abc7', '#f6d975'][i % 3], .88)
    f.position.y = .25
    display.add(f)
  }
  batchStatic(display, pals.map(p => p.group))
  return { scene, pals }
}
