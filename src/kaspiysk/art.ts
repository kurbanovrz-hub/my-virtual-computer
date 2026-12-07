import * as T from 'three'
import { ball, batchStatic, box, car, character, cylinder, lighting, torus } from '../art'

export const start = { x: .5, z: 23, angle: Math.PI / 2 }
export const lot = { x: -12, z: 23 }
export const marketGate = { x: 10, z: 17 }
export const lane = { south: 23, east: 30, north: -24, market: 10 }
export type Bounds = { x: number; z: number; w: number; d: number }

const ink = '#483741'
const sand = '#daba94'
const pavement = '#887680'
const chalk = '#f4d6aa'
const yellow = '#edaf38'
const red = '#d63948'
const green = '#597c65'
const rug = '#822a48'

function nameplate(text: string, w: number, d: number, bg: string, fg: string) {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = Math.max(64, Math.round(512 * d / w))
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.fillStyle = fg
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = `900 ${Math.floor(canvas.height * .58)}px system-ui`
  ctx.fillText(text, canvas.width / 2, canvas.height / 2, canvas.width - 24)
  const texture = new T.CanvasTexture(canvas)
  texture.colorSpace = T.SRGBColorSpace
  texture.anisotropy = 4
  const decal = new T.Mesh(new T.PlaneGeometry(w, d), new T.MeshBasicMaterial({ map: texture, transparent: true }))
  decal.rotation.x = -Math.PI / 2
  return decal
}

function label(parent: T.Object3D, text: string, w: number, d: number, x: number, y: number, z: number, color = chalk, bg = 'transparent') {
  const decal = nameplate(text, w, d, bg, color)
  decal.position.set(x, y, z)
  parent.add(decal)
}

function road(scene: T.Scene, ax: number, az: number, bx: number, bz: number, width: number, dashed = true) {
  const length = Math.hypot(bx - ax, bz - az)
  const angle = Math.atan2(bx - ax, bz - az)
  const x = (ax + bx) / 2
  const z = (az + bz) / 2
  const curb = box(width + .7, .15, length + width + .45, '#f0cd9e', x, -.014, z, .07)
  const street = box(width, .10, length + width - .1, pavement, x, .04, z, .04)
  curb.rotation.y = street.rotation.y = angle
  scene.add(curb, street)
  if (!dashed) return
  const n = Math.floor(length / 2.8)
  for (let i = 0; i < n; i++) {
    const f = (i + .5) / n
    const dash = box(.12, .025, .94, '#d7c0a8', T.MathUtils.lerp(ax, bx, f), .101, T.MathUtils.lerp(az, bz, f), .012)
    dash.rotation.y = angle
    scene.add(dash)
  }
}

function tree(s: number, x: number, z: number, color = green) {
  const group = new T.Group()
  group.position.set(x, .035, z)
  group.scale.setScalar(s)
  group.add(cylinder(.19, .26, 1.55, '#9b684a', 0, .75, 0))
  group.add(ball(1.05, 1.02, .93, color, -.3, 1.78, -.28))
  group.add(ball(.86, .85, .98, '#8ea86e', .38, 1.75, .22))
  group.add(ball(.80, .70, .78, '#b1b774', -.18, 2.40, .25))
  return group
}

function roofed(w: number, d: number, h: number, color: string, roof: string) {
  const g = new T.Group()
  g.add(box(w, h, d, color, 0, h / 2, 0, .32))
  g.add(box(w + .42, .24, d + .42, roof, 0, h, 0, .12))
  g.add(box(w - .43, .105, d - .43, color, 0, h + .14, 0, .051))
  for (let i = -1; i <= 1; i++) {
    g.add(box(.70, .42, .11, '#776474', i * w / 4, h * .58, d / 2, .06))
  }
  g.add(box(.8, .35, .76, roof, w * .33, h + .30, -d * .29, .12))
  return g
}

function garage() {
  const g = new T.Group()
  g.add(box(3.55, 2.36, 4.1, '#a5a89d', 0, 1.18, 0, .20))
  g.add(box(3.64, .23, 4.19, '#c9b7a1', 0, 2.37, 0, .11))
  g.add(box(3.06, 1.91, .15, '#5b8180', 0, .99, 2.08, .073))
  for (let i = 0; i < 8; i++) g.add(box(2.99, .045, .17, '#8caaa1', 0, .19 + i * .22, 2.148, .02))
  g.add(box(.21, .10, .12, '#d8bea2', .88, .84, 2.22))
  return g
}

function carpet() {
  const g = new T.Group()
  g.add(box(2.67, .12, 3.11, rug, 0, .08, 0, .06))
  for (const s of [-1, 1]) {
    g.add(box(.075, .03, 2.87, '#e79773', s * 1.19, .144))
    g.add(box(2.42, .03, .074, '#e79773', 0, .144, s * 1.43))
    for (let i = -4; i <= 4; i++) g.add(box(.09, .036, .24, '#d7a777', i * .25, .084, s * 1.55, .018))
  }
  for (const z of [-.72, 0, .72]) {
    const gem = box(z === 0 ? .73 : .49, .032, z === 0 ? .73 : .49, '#edb583', 0, .149, z, .015)
    gem.rotation.y = Math.PI / 4
    g.add(gem)
    const inside = box(.30, .03, .30, '#9f4b63', 0, .169, z, .015)
    inside.rotation.y = gem.rotation.y
    g.add(inside)
  }
  return g
}

export function rig() {
  const trailer = new T.Group()
  trailer.add(box(3.92, .26, 4.7, '#4f4a53', 0, .36, 0, .13))
  trailer.add(box(3.73, .09, 4.5, '#9d786a', 0, .52, 0, .04))
  for (const s of [-1, 1]) {
    for (const z of [-1.08, .68]) {
      const wheel = cylinder(.48, .48, .33, ink, s * 1.93, .41, z)
      wheel.rotation.z = Math.PI / 2
      trailer.add(wheel)
    }
    const bar = box(.13, .13, 1.8, '#8d7a76', s * .47, .29, 2.60, .065)
    bar.rotation.y = -s * .52
    trailer.add(bar, box(.32, .13, .11, '#fd8c60', s * 1.50, .49, -2.35))
  }
  const shell = garage()
  shell.position.y = .55
  trailer.add(shell)
  const cover = carpet()
  cover.rotation.y = -.09
  cover.position.set(.04, 3.06, .07)
  trailer.add(cover)
  return trailer
}

export function towTruck() {
  const g = new T.Group()
  g.add(box(2.52, .66, 4.00, yellow, 0, .64, 0, .28))
  g.add(box(2.45, .90, 1.85, '#3a6269', 0, 1.28, .56, .24))
  g.add(box(2.53, .24, 1.86, '#faca68', 0, 1.74, .54, .11))
  g.add(box(2.22, .19, 1.33, '#bc8542', 0, .98, -1.12))
  g.add(box(.85, .24, .3, '#ec8441', 0, 1.96, .54))
  g.add(box(.31, .27, .33, '#f8db8c', -.21, 1.98, .54, .13))
  g.add(box(.21, .19, .92, '#8f715b', 0, .32, -2.20))
  for (const s of [-1, 1]) {
    for (const z of [-1.15, 1.13]) {
      const wheel = cylinder(.53, .53, .36, ink, s * 1.24, .45, z)
      wheel.rotation.z = Math.PI / 2
      g.add(wheel)
    }
    g.add(box(.44, .18, .14, chalk, s * .77, .74, 1.97))
  }
  return g
}

export function racer() {
  const ride = car(red)
  ride.group.scale.setScalar(1.24)
  const lid = new T.Group()
  lid.position.set(0, .94, -.98)
  lid.add(box(1.68, .13, .47, red, 0, .017, -.19, .06))
  lid.add(box(.48, .044, .24, '#f5b883', 0, .095, -.20, .02))
  ride.group.add(lid)
  const cap = box(.18, .026, 1.27, '#ffd396', .22, 1.593, -.36, .013)
  ride.group.add(cap)
  return { ...ride, lid }
}

export function pastry() {
  const g = new T.Group()
  const main = cylinder(.48, .49, .095, '#e0a64e', 0, .09, 0, 16)
  main.scale.z = .69
  g.add(main, ball(.43, .067, .28, '#f4c36b', 0, .145, 0))
  for (let i = 0; i < 6; i++) g.add(ball(.050, .015, .032, '#bb743b', Math.sin(i * 3) * .29, .196, Math.cos(i * 2) * .16))
  return g
}

function skoba() {
  const model = character(0, '#91ba80')
  const bend = torus(.34, .085, '#e0c88e', .38, 1.50, .34)
  bend.scale.set(.62, 1.79, 1)
  bend.rotation.z = -.71
  model.body.add(bend)
  return model
}

function grandfather() {
  const model = character(0, '#b9a2c9')
  model.body.add(box(1.13, .19, .76, '#735878', 0, 1.56, 0, .09))
  model.body.add(ball(.58, .18, .45, '#927583', .10, 1.64, -.05))
  model.body.add(ball(.39, .11, .05, '#f4d6b3', 0, .94, .49))
  return model.group
}

function canopy(w: number, d: number, color: string) {
  const g = new T.Group()
  g.add(box(w, .56, d, '#906f61', 0, .28, 0, .22))
  const count = Math.ceil(w / .58)
  for (let i = 0; i < count; i++) {
    g.add(box(w / count + .013, .24, d + .39, i % 2 ? '#f4e0b6' : color, -w / 2 + w / count * (i + .5), 1.79, 0, .11))
  }
  for (const s of [-1, 1]) for (const t of [-1, 1]) g.add(box(.12, 1.7, .12, '#9f6c55', s * (w / 2 - .12), .85, t * (d / 2 - .10), .058))
  for (let i = 0; i < 4; i++) {
    g.add(ball(.23, .17, .21, ['#dd7b4f', '#ebad50', '#859751', '#bf685c'][i], (i - 1.5) * w * .17, .65, -d / 2 + .13))
  }
  return g
}

function phone() {
  const g = new T.Group()
  g.add(box(1.1, .13, 1.08, '#c7af90', 0, .07, 0, .06))
  g.add(box(.18, 1.16, .23, '#72737b', 0, .63, 0, .07))
  g.add(box(.71, .77, .38, '#408181', 0, 1.21, 0, .15))
  g.add(box(.28, .17, .03, '#ebbf71', .10, 1.35, .20, .015))
  g.add(box(.14, .47, .12, '#273e47', -.20, 1.19, .22, .05))
  return g
}

function bollard(x: number, z: number, color = '#bd825f') {
  return cylinder(.13, .19, .38, color, x, .2, z, 12)
}

function boat(x: number, z: number, angle: number, color: string) {
  const g = new T.Group()
  g.position.set(x, -.22, z)
  g.rotation.y = angle
  g.add(ball(.79, .23, 1.77, color))
  g.add(box(.95, .13, 2.12, '#bb9278', 0, .21, -.12, .065))
  g.add(box(.93, .14, .89, '#f2d0ac', 0, .34, -.49, .07))
  g.add(box(.64, .26, .75, '#debc9d', 0, .34, .35, .12))
  g.add(box(.76, .11, .13, color, 0, .40, .47, .06))
  return g
}

function cityArt() {
  const scene = new T.Scene()
  scene.background = new T.Color('#d1a587')
  lighting(scene, true)
  scene.add(box(112, .70, 104, '#438a94', 13, -.61, -3, .35))
  scene.add(box(78.6, .77, 85, sand, -.95, -.4, 0, .36))
  scene.add(box(4.7, .16, 84, '#dfbd90', 35.67, .014, 0, .07))
  scene.add(box(.41, .38, 84, '#f0ce9e', 37.82, .12, 0, .16))
  scene.add(box(2.2, .32, 84, '#d3a477', 38.30, -.12, 0, .15))
  for (let i = 0; i < 25; i++) {
    const z = -41 + i * 3.48
    scene.add(bollard(37.77, z, '#a77866'))
    const wave = ball(.11, .012, .70 + (i % 3) * .21, '#86c4bc', 40.2 + (i % 5) * 1.31, -.25, z + Math.sin(i) * 1.5)
    wave.rotation.y = -.24
    wave.castShadow = false
    scene.add(wave)
    if (i % 2 === 0) {
      const long = ball(.06, .016, .80, '#add5bd', 40.4, -.248, z - .95)
      long.castShadow = false
      scene.add(long)
    }
  }
  scene.add(boat(40.8, -17, .25, '#e4c28e'), boat(49.2, -6.1, .77, '#ab6a68'), boat(42.7, 16.3, -.28, '#c6b59a'))
  for (const x of [43, 49, 55]) for (const z of [-28, -16, -9, 3, 12, 20, 28]) {
    const ripple = ball(.07, .009, .78, '#619fa4', x + Math.cos(z) * 1.31, -.247, z + Math.sin(x) * 1.2)
    ripple.rotation.y = -.40
    ripple.castShadow = false
    scene.add(ripple)
  }
  road(scene, -29, 23, 30, 23, 8.25)
  road(scene, 30, -24, 30, 23, 8.3)
  road(scene, 10, -24, 30, -24, 8.2)
  road(scene, 10, -24, 10, 23, 5.7, false)
  road(scene, -25, 31, -25, 23, 5.8, false)
  scene.add(box(9, .06, 20, '#a48784', -24, .075, 21, .03))
  scene.add(box(21, .06, 9, '#9c8180', -19, .082, 23, .026))
  scene.add(box(10.5, .08, 7.7, '#b69a83', 19.5, .02, -32, .035))
  for (let z = -16; z < 22; z += 9.2) {
    scene.add(box(.1, .025, 2.4, chalk, 33.8, .105, z, .012), box(.1, .025, 2.4, chalk, 26.2, .105, z, .012))
  }
  for (const x of [12.2, 28.25]) for (let i = 0; i < 6; i++) {
    scene.add(box(.27, .025, 2.62, '#e8cead', x + i * .44, .105, 23, .012))
  }
  label(scene, 'ПРИМОРСКИЙ ПРОСПЕКТ', 11.5, 1.21, 30, .108, 6, '#dfc5ac')
  const avenueText = scene.children.at(-1)!
  avenueText.rotation.z = Math.PI / 2
  label(scene, 'РЫНОК', 3.4, 1.14, 10, .108, 11, '#f0cb94')
  label(scene, 'КООПЕРАТИВ', 6.2, .92, -21.4, .117, 23, '#ecd2b8')
  const obstacles: Bounds[] = []
  function prop(g: T.Object3D, x: number, z: number, w: number, d: number) {
    g.position.set(x, .04, z)
    scene.add(g)
    if (w && d) obstacles.push({ x, z, w, d })
  }
  for (const [x, z, w, d, h, color] of [
    [-3, 8, 10.2, 10, 4.18, '#c48675'], [1, -9, 8, 12, 3.72, '#e4bf8b'],
    [-14.3, 5.8, 8.5, 12.2, 4.1, '#c4a28d'], [-26.3, -3, 12, 19, 4.5, '#b9977d'],
    [19.6, -11.3, 8.3, 10.5, 3.4, '#b6a087'], [20, 15.1, 9.1, 6.5, 2.9, '#ddad84'],
    [-5, -28.5, 14.6, 12.4, 4.3, '#c38275'], [19.8, -34.6, 9, 4.2, 2.9, '#c99d7e'],
    [-2, 33.15, 12.7, 10, 4.8, '#b18d7d'], [18.5, 33.47, 12.7, 9.9, 4.1, '#d0ac87'],
    [-32.9, 20, 6, 16, 2.7, '#be997d'], [30.3, -34.3, 7, 5, 2.9, '#ddad84'],
  ] as const) {
    prop(roofed(w, d, h, color, '#906c66'), x, z, w, d)
  }
  for (const [x, z, n, color] of [
    [-25, 14, '3', '#c18873'], [-20.4, 14, '4', '#bd996f'], [-15.8, 14, '5', '#b1987a'],
    [-24.5, 30, '6', '#b79d85'], [-13.5, 30, '8', '#b88a7b'], [-8.6, 30, '9', '#caa778'],
  ] as const) {
    const block = roofed(3.72, 4.8, 2.3, color, '#a07466')
    label(block, n, 1.04, .92, 0, 2.46, .78, '#f4dfb0', '#76616a')
    prop(block, x, z, 3.72, 4.8)
  }
  scene.add(box(5.1, .09, 4.12, '#c5a588', lot.x, .137, lot.z, .04))
  for (const x of [-14.55, -9.45]) for (const z of [21.1, 24.9]) {
    scene.add(box(1.10, .04, .12, '#fff1ae', x + (x < -12 ? .42 : -.42), .203, z, .02))
    scene.add(box(.12, .04, .95, '#fff1ae', x, .203, z + (z < 23 ? .42 : -.42), .02))
  }
  label(scene, '№ 7', 2.45, 1.15, lot.x, .205, lot.z, '#fff2c0')
  const gate = new T.Group()
  gate.position.set(marketGate.x, 0, marketGate.z)
  for (const s of [-1, 1]) {
    const door = new T.Group()
    door.position.x = s * 2.82
    door.add(box(2.75, 1.13, .16, '#678995', -s * 1.36, .68, 0, .075))
    door.add(box(2.70, .15, .20, '#b5ad81', -s * 1.36, 1.22, 0, .066))
    for (let i = 1; i < 5; i++) door.add(box(.10, .80, .12, '#9eac96', -s * i * .48, .64, .105))
    gate.add(door)
    scene.add(bollard(marketGate.x + s * 2.86, marketGate.z, '#9e6b5b'))
  }
  scene.add(gate)
  for (const [x, z, color] of [
    [14.4, 14.2, '#d26d6e'], [14.4, 9.7, '#6e9d93'], [14.4, 5.2, '#cc8065'], [14.4, .7, '#cba95d'],
    [5.55, 15.65, '#b8778d'], [5.55, 11.15, '#c5925b'], [5.55, -1.5, '#71988e'],
    [14.35, -5.3, '#ce7864'], [14.35, -9.9, '#759783'], [14.35, -15.6, '#ca8965'],
  ] as const) {
    prop(canopy(2.8, 3.48, color), x, z, 2.65, 3.5)
  }
  const vendor = character(1, '#c77d83')
  vendor.group.rotation.y = -.95
  prop(vendor.group, 13.54, 18.22, 0, 0)
  const ded = grandfather()
  ded.rotation.y = .88
  prop(ded, -13.40, 19.54, 0, 0)
  prop(phone(), -3.8, 18.02, 0, 0)
  for (const [x, z, s] of [
    [-10, 17, .92], [-25, 8, 1.30], [-25, -19, 1.24], [4, -18.7, .86],
    [16, -19.3, .90], [23, -19.1, 1.02], [23, 2, 1.15], [21, 4.9, .84],
    [24.5, 19, .75], [-5.2, 26.9, .81], [5.5, 28.3, .86],
    [36, 16.2, .78], [36, 7.0, .82], [36, -7.7, .82], [36, -16.15, .81], [36, -29.3, .81],
  ]) prop(tree(s, 0, 0), x, z, .69, .69)
  for (const x of [-21, 0, 23]) {
    scene.add(bollard(x, 18.6), bollard(x + .67, 18.6))
  }
  for (let z = -25; z < 24; z += 9.1) {
    scene.add(box(.52, .45, 1.31, '#a67163', 36.77, .24, z, .14))
    scene.add(box(.16, .085, 1.09, '#e7b681', 36.77, .49, z, .04))
  }
  label(scene, 'КАСПИЙСКОЕ МОРЕ', 11.1, 1.43, 47, -.235, -2, '#bae0d1')
  scene.children.at(-1)!.rotation.z = -Math.PI / 2
  batchStatic(scene, [gate, vendor.group, ded])
  return { scene, obstacles, gate, vendor, ded }
}

export const district = cityArt

export function comicScene(page: number) {
  const scene = new T.Scene()
  const tones = ['#f0bd83', '#dfae8e', '#c5b8b4', '#e6ab85']
  scene.background = new T.Color(tones[page])
  lighting(scene)
  scene.add(box(30, .75, 30, tones[page], 0, -.43, 0, .36))
  const hero = skoba()
  const food = pastry()
  const carry = new T.Group()
  carry.add(box(.71, .09, .58, '#fff0c8'))
  food.scale.setScalar(.73)
  food.position.y = .065
  carry.add(food)
  if (page === 0) {
    const awning = canopy(3.7, 2.36, '#bc5e73')
    awning.position.set(-.75, 0, -1.4)
    awning.scale.y = 1.35
    const pared = canopy(3.7, 2.4, '#508a91')
    pared.position.set(3.06, 0, -1.8)
    pared.scale.y = 1.31
    hero.group.position.set(.48, 0, 1.36)
    hero.group.rotation.y = -.10
    carry.position.set(.53, .74, 1.91)
    const extra = food.clone()
    extra.position.set(-.20, .105, -.05)
    carry.add(extra)
    scene.add(awning, pared, carry, hero.group)
  } else if (page === 1) {
    scene.add(box(4.2, .07, 3.3, '#bd8f77', -.86, .02, .92, .035))
    const garageRig = rig()
    garageRig.rotation.y = .88
    garageRig.position.set(1.15, 0, -.90)
    const truck = towTruck()
    truck.rotation.y = .88
    truck.position.set(5.20, 0, 2.00)
    hero.group.position.set(-2.12, 0, 1.75)
    hero.group.rotation.y = .38
    scene.add(garageRig, truck, hero.group)
  } else if (page === 2) {
    const stand = phone()
    stand.position.set(-.45, 0, .62)
    stand.rotation.y = .27
    hero.group.position.set(.62, 0, .77)
    hero.group.rotation.y = -.17
    hero.arms[0].rotation.x = -1.62
    hero.arms[0].rotation.z = -.72
    const race = racer().group
    race.position.set(2.55, 0, -1.82)
    race.rotation.y = -.91
    scene.add(stand, hero.group, race)
  } else {
    const shell = garage()
    shell.position.set(.16, 0, -1.61)
    const ded = grandfather()
    ded.position.set(1.16, 0, 1.04)
    ded.rotation.y = -.45
    hero.group.position.set(-.83, 0, 1.41)
    hero.group.rotation.y = .51
    carry.position.set(.26, .79, 1.66)
    const radio = new T.Group()
    radio.position.set(1.71, .53, -.32)
    radio.add(box(.82, .48, .32, '#725367'))
    radio.add(box(.74, .17, .097, '#e4b97c', 0, .115, .169))
    const antenna = box(.027, .57, .03, '#5b4e62', .23, .42, -.03, .012)
    antenna.rotation.z = -.46
    radio.add(antenna)
    const parked = racer().group
    parked.position.set(3.32, 0, 1.08)
    parked.rotation.y = -.92
    scene.add(shell, radio, hero.group, ded, carry, parked)
  }
  return { scene, hero }
}

export function marker(color: string) {
  const m = torus(.5, .045, color)
  m.rotation.x = -Math.PI / 2
  m.castShadow = false
  return m
}
