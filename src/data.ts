export const heroes = [
  { name: 'Клёп', description: 'Мастер на все лапки', color: '#c3ed65', backdrop: '#e6f4bb' },
  { name: 'Плюша', description: 'Душа компании', color: '#fb8ca4', backdrop: '#f7c7db' },
  { name: 'Зиг', description: 'Любитель приключений', color: '#a59aff', backdrop: '#d7cefa' },
] as const

export const parts = [
  { name: 'Блок', w: 2, d: 2, h: 1, color: '#ed8a74', glyph: 'block' },
  { name: 'Балка', w: 8, d: 2.8, h: 0.45, color: '#f8be51', glyph: 'beam' },
  { name: 'Рампа', w: 3, d: 2.8, h: 1.8, color: '#74c6ed', glyph: 'ramp' },
  { name: 'Столбик', w: 1, d: 1, h: 2.5, color: '#ae93f9', glyph: 'column' },
] as const

export type Piece = { id: string; type: number; x: number; y: number; z: number; turn: number }
export type Pose = { x: number; y: number; z: number; angle: number }
export type Player = Pose & { id: string; hero: number; driving: boolean; score: number }
export type Save = {
  hero: number; stage: number; flags: number; coins: number; pieces: Piece[];
  car: Pose; owned: string[]; paints: { hero: string; car: string }; egg: boolean
}

export const spawn = { x: -9, y: 0, z: 4, angle: Math.PI / 2 }
export const carStart = { x: 10, y: 0, z: 4, angle: 0 }
export const flags = [{ x: 10, z: 10 }, { x: 16, z: 17 }, { x: 24, z: 17 }]
export const plot = { x: 24, z: 11 }
export const arena = { x: 26, z: -10, r: 7 }
export const egg = { x: 27, z: -25 }
export const paintItems = [
  { id: 'hero-mint', target: 'hero', label: 'Мятный лёд', color: '#75e6be', price: 35 },
  { id: 'hero-berry', target: 'hero', label: 'Ягодный джем', color: '#ed82dc', price: 45 },
  { id: 'hero-sun', target: 'hero', label: 'Лимонад', color: '#ffce56', price: 40 },
  { id: 'car-blue', target: 'car', label: 'Голубая ракета', color: '#6cbcf6', price: 50 },
  { id: 'car-lilac', target: 'car', label: 'Виноград', color: '#b693ff', price: 60 },
  { id: 'car-lime', target: 'car', label: 'Лаймовый жук', color: '#a8dc59', price: 55 },
] as const

export const fresh = (): Save => ({
  hero: 0, stage: 0, flags: 0, coins: 0, pieces: [], car: { ...carStart },
  owned: [], paints: { hero: '', car: '' }, egg: false,
})

export function load(): Save {
  try {
    const stored = localStorage.getItem('clay-computer-v1')
    return stored ? { ...fresh(), ...JSON.parse(stored) } : fresh()
  } catch {
    return fresh()
  }
}

export function bank(z: number) {
  return Math.abs(z + 11) < 3 ? 2.95 : 3.7
}

export function onIsland(x: number, z: number) {
  return x > -23 && x < 33 && z > -29 && z < 25
}

export function baseHeight(x: number, z: number) {
  if (!onIsland(x, z)) return -2
  if (Math.abs(x) >= bank(z)) return 0
  if (Math.abs(z - 4) <= 1.55 && Math.abs(x) >= 2.15) return 0.02
  return -2
}

export function pieceTop(piece: Piece, x: number, z: number, padding = 0) {
  const dx = x - piece.x
  const dz = z - piece.z
  const angles = [0, Math.PI / 2, Math.PI, 3 * Math.PI / 2]
  const angle = angles[piece.turn]
  const localX = dx * Math.cos(angle) - dz * Math.sin(angle)
  const localZ = dx * Math.sin(angle) + dz * Math.cos(angle)
  const part = parts[piece.type]
  if (Math.abs(localX) > part.w / 2 + padding || Math.abs(localZ) > part.d / 2 + padding) return -Infinity
  const height = piece.type === 2 ? Math.max(0.08, Math.min(1, localX / part.w + 0.5) * part.h) : part.h
  return piece.y + height
}

export function inArena(x: number, z: number) {
  return Math.hypot(x - arena.x, z - arena.z) < arena.r
}
