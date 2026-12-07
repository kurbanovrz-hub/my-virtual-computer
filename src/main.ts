import '@fontsource-variable/manrope'
import './style.css'
import { io } from 'socket.io-client'
import { heroes, load, paintItems, parts, type Piece, type Player } from './data'
import { icon } from './icons'
import { Game } from './game'
import { bindStick } from './driving'
import { Chapter, loadChapter } from './kaspiysk/chapter'

const root = document.querySelector<HTMLDivElement>('#app')!
const state = load()
type Screen = 'desktop' | 'game' | 'chapter'
type Dialog = 'worlds' | 'heroes' | 'rooms' | 'shop' | 'controls' | 'pause'
type Message = { id: string; hero: number; text: string }
type RoomData = { code: string; players: Player[]; pieces: Piece[]; chat: Message[] }
const serverUrl = import.meta.env.VITE_SERVER_URL?.trim() || ''
const socket = io(serverUrl, { autoConnect: false, reconnection: false, timeout: 5500 })
let screen: Screen = 'desktop'
let dialog: Dialog | null = null
let room: RoomData | null = null
let selectedHero = state.hero
let shopTab: 'hero' | 'car' = 'hero'
let notificationTimer = 0
let webglFailed = false
let lastFocus: HTMLElement | null = null
let dialogFocus = false
let pending = false
let chapter: Chapter | undefined

const save = () => {
  try { localStorage.setItem('clay-computer-v1', JSON.stringify(state)) }
  catch { /* The current session stays playable when storage is unavailable. */ }
}

const game = (() => {
  try {
    return new Game({
      update: updateGame,
      save,
      message: toast,
      put: p => {
        if (room) socket.timeout(4000).emit('piece:put', p, (error: Error | null, ok: boolean) => {
          if (error || !ok) toast('Не удалось поставить деталь')
        })
        else {
          game?.addPiece(p)
          save()
        }
      },
      take: id => {
        if (room) socket.emit('piece:take', id)
        else {
          game?.removePiece(id)
          save()
        }
      },
      shot: angle => socket.emit('arena:shot', angle),
      pose: pose => socket.volatile.emit('player:pose', pose),
    })
  } catch (error) {
    console.error(error)
    webglFailed = true
    return undefined
  }
})()

const key = (label: string) => `<kbd>${label}</kbd>`
const nav = [
  { action: 'play', icon: 'play', label: 'Играть', className: 'active' },
  { action: 'rooms', icon: 'server', label: 'Серверы', className: '' },
  { action: 'shop', icon: 'store', label: 'Магазин', className: '' },
]
const portraits = (i: number) => game ? `<img src="${game.previews[i]}" alt="" draggable="false">` : ''
const coin = () => `<span class="balance" aria-label="Монеты: ${state.coins}">${icon('coin', 19)} <b>${state.coins}</b></span>`

function desktop() {
  screen = 'desktop'
  root.innerHTML = `
    <div class="desktop">
      <header class="topbar">
        <button class="brand" data-action="home" aria-label="Мой виртуальный компьютер, рабочий стол">
          <span class="brand-icon">${icon('logo', 25)}</span>
          <span class="brand-word">Мой виртуальный<span>компьютер</span></span>
        </button>
        <div class="top-right"><span class="online"><i></i> Система готова</span>${coin()}
          <span class="profile" title="${heroes[state.hero].name}">${portraits(state.hero)}</span>
        </div>
      </header>
      <aside class="sidebar">
        <p class="eyebrow nav-title">Рабочий стол</p>
        <nav aria-label="Главное меню">
          ${nav.map(n => `<button class="nav-item ${n.className}" data-action="${n.action}"><span class="nav-icon">${icon(n.icon, 21)}</span>${n.label}${n.className ? `<span class="nav-arrow">${icon('arrow', 16)}</span>` : ''}</button>`).join('')}
        </nav>
        <div class="side-bottom">
          <button class="help-link" data-action="controls">${icon('keyboard', 21)} Управление</button>
          <span class="version"><i></i> ОС «Скрепыши» <b>v1.0</b></span>
        </div>
      </aside>
      <main class="workspace">
        <div class="workspace-top"><span class="eyebrow"><span class="crumb-icon">${icon('logo', 15)}</span> Рабочий стол <span class="crumb-divider">/</span> <strong>Играть</strong></span>
          <span class="workspace-mode">${icon('block', 15)} Пластилиновый мир</span>
        </div>
        <section class="feature">
          <div class="window-bar"><div class="dots"><i></i><i></i><i></i></div><span>СКРЕПЫШИ.EXE</span><span class="window-symbols">− □</span></div>
          <div class="feature-body">
            <div class="sky-pattern"></div>
            <div class="stage-decoration one">${icon('stars', 27)}</div>
            <div class="stage-decoration two">${icon('stars', 19)}</div>
            <div class="stage-decoration three">${icon('stars', 13)}</div>
            <div id="diorama" class="diorama"></div>
            <div class="feature-copy">
              <span class="mission-chip">${icon(state.stage === 2 ? 'check' : 'flag', 15)} ${state.stage === 2 ? 'СВОБОДНАЯ ИГРА' : 'ПЕРВОЕ ПРИКЛЮЧЕНИЕ'}</span>
              <h1>Мир, который<br>ты слепишь<span>.</span></h1>
              <p>Знакомься со скрепышами, строй из пластилина и отправляйся навстречу приключениям.</p>
              <button class="primary hero-play" data-action="play">${icon('play', 19)} ${state.stage > 0 || state.pieces.length ? 'Продолжить' : 'Играть'} <span>${icon('arrow', 20)}</span></button>
            </div>
            <span class="island-tag"><i></i> ПЛАСТИЛИНОВЫЙ ОСТРОВ</span>
          </div>
        </section>
        <section class="quick-section">
          <div class="quick-heading"><h2>Что будем делать?</h2></div>
          <div class="quick-grid">
            ${quick('play', 'flag', 'adventure', state.stage === 2 ? 'Свободная игра' : 'Приключение', state.stage === 2 ? 'Строй и исследуй остров' : 'Перейди реку и найди машинку')}
            ${quick('rooms', 'users', 'friends', 'Игра с друзьями', 'Приватная комната на 2–4 игроков')}
            ${quick('shop', 'palette', 'shop', 'Магазин', 'Новые цвета для героя и машины')}
          </div>
        </section>
        <footer class="desk-footer"><button class="footer-help" data-action="controls">${icon('keyboard', 15)} Управление</button></footer>
      </main>
    </div>
    <div id="overlay"></div><div id="toast" role="status" class="toast" hidden></div>`
  if (game) game.attach(document.querySelector('#diorama')!, false)
}

function quick(action: string, glyph: string, color: string, title: string, sub: string) {
  return `<button class="quick-card ${color}" data-action="${action}"><span class="quick-icon">${icon(glyph, 25)}</span><span class="quick-label"><strong>${title}</strong><small>${sub}</small></span><span class="quick-arrow">${icon('arrow', 18)}</span></button>`
}

function showDialog(kind: Dialog | null) {
  if (!dialog && kind) lastFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null
  dialogFocus = kind !== dialog
  dialog = kind
  game?.setPaused(Boolean(kind))
  renderDialog()
  if (!kind && lastFocus?.isConnected) lastFocus.focus()
}

function renderDialog() {
  const box = document.querySelector<HTMLDivElement>('#overlay')!
  if (!dialog) {
    box.innerHTML = ''
    return
  }
  let title = ''
  let content = ''
  if (dialog === 'worlds') {
    title = 'Во что сыграем?'
    const progress = loadChapter().stage
    content = `<div class="choose-world">
      <button class="world-option" data-action="island">
        <span class="world-tile">${icon('flag', 29)} <b>ОСТРОВ</b></span>
        <strong>Пластилиновый остров</strong><small>${state.stage > 0 || state.pieces.length ? 'Продолжить на острове' : 'Приключение и строительство'}</small>
      </button>
      <button class="world-option chapter-option" data-action="chapter">
        <span class="world-tile">${icon('car', 28)} <b>ЛЕТО 1999</b></span>
        <strong>Каспийск-99: Угнали гараж!</strong><small>${progress === 'intro' ? 'Первая глава' : progress === 'complete' ? 'Финал и повтор главы' : 'Продолжить главу'}</small>
      </button>
    </div>`
  } else if (dialog === 'heroes') {
    title = 'Выбери скрепыша'
    content = `<div class="hero-grid">${heroes.map((h, i) => `<button class="hero-card ${i === selectedHero ? 'chosen' : ''}" data-action="hero" data-value="${i}" aria-pressed="${i === selectedHero}"><span class="hero-portrait" style="--portrait:${h.backdrop}">${portraits(i)}<span class="hero-tick">${icon('check', 17)}</span></span><strong>${h.name}</strong><small>${h.description}</small></button>`).join('')}</div>
      <div class="modal-footer"><button class="primary" data-action="start">${icon('play', 18)} На остров ${icon('arrow', 18)}</button></div>`
  } else if (dialog === 'rooms' && !serverUrl) {
    title = 'Комнаты пока недоступны'
    content = `<p class="modal-lead">Можно сыграть в одиночку и сохранить постройки на этом устройстве.</p>
      <div class="modal-footer"><button class="primary" data-action="close">${icon('back', 18)} В меню</button></div>`
  } else if (dialog === 'rooms') {
    title = 'Игра с друзьями'
    content = `<p class="modal-lead">Создай приватную комнату и поделись кодом. В одной комнате могут играть до четырёх друзей.</p>
      <button class="primary" data-action="create-room" ${pending ? 'disabled' : ''}>${icon('users', 19)} Создать комнату</button>
      <form id="join-room" class="join-form"><label for="room-code">Есть код приглашения?</label><div><input id="room-code" name="code" placeholder="КОД КОМНАТЫ" maxlength="5" minlength="5" required autocomplete="off" autocapitalize="characters"><button type="submit" class="secondary" ${pending ? 'disabled' : ''}>Войти ${icon('arrow', 16)}</button></div></form>
      <p class="form-error" id="room-error" role="status"></p>`
  } else if (dialog === 'shop') {
    title = 'Магазин расцветок'
    content = `<div class="shop-head"><div class="tabs"><button class="${shopTab === 'hero' ? 'picked' : ''}" data-action="shop-tab" data-value="hero">Скрепыш</button><button class="${shopTab === 'car' ? 'picked' : ''}" data-action="shop-tab" data-value="car">Машина</button></div>${coin()}</div>
      <div class="paint-grid">${paintItems.filter(p => p.target === shopTab).map(p => {
        const owned = state.owned.includes(p.id)
        const active = state.paints[p.target] === p.color
        return `<button class="paint-card" data-action="paint" data-value="${p.id}" aria-pressed="${active}"><span class="paint-swatch" style="--paint:${p.color}">${icon(p.target === 'hero' ? 'palette' : 'car', 38)}</span><strong>${p.label}</strong><small>${active ? icon('check', 15) + ' Выбрано' : owned ? 'Применить' : icon('coin', 16) + p.price + ' монет'}</small></button>`
      }).join('')}</div>
      <div class="modal-footer"><button class="secondary" data-action="reset-paint">Исходная расцветка</button></div><p class="form-error" id="shop-error" role="status"></p>`
  } else if (dialog === 'controls') {
    title = 'Управление'
    content = `<div class="control-list">
      <div><span>Движение / вождение</span><span>${key('WASD')} ${key('↑ ← ↓ →')}</span></div>
      <div><span>Прыжок / тормоз</span><span>${key('Пробел')}</span></div>
      <div><span>Сесть в машину / выйти</span><span>${key('E')}</span></div>
      <div><span>Открыть рюкзак</span><span>${key('B')}</span></div>
      <div><span>Выбрать деталь</span><span>${key('1–4')}</span></div>
      <div><span>Поставить / забрать деталь</span><span>${key('F')} ${key('Q')}</span></div>
      <div><span>Повернуть деталь / поднять машину</span><span>${key('R')}</span></div>
      <div><span>Шарик краски на арене</span><span>${key('F')}</span></div>
      </div><p class="modal-lead control-mobile">На телефоне двигайся джойстиком, а для строительства коснись нужного места на карте.</p>
      ${screen === 'game' ? '<div class="modal-footer"><button class="primary" data-action="close">Вернуться в игру</button></div>' : ''}`
  } else {
    title = 'Пауза'
    content = `<div class="pause-buttons"><button class="primary" data-action="close">${icon('play', 18)} Продолжить</button><button class="secondary" data-action="controls">${icon('keyboard', 19)} Управление</button><button class="secondary" data-action="home">${icon('back', 19)} ${room ? 'Покинуть комнату' : 'На рабочий стол'}</button></div>`
  }
  box.innerHTML = `<div class="overlay-backdrop" data-action="backdrop"><section class="modal ${dialog}" role="dialog" aria-modal="true" aria-labelledby="dialog-title"><div class="modal-header"><h2 id="dialog-title">${title}</h2><button class="icon-button" data-action="close" aria-label="Закрыть">${icon('close', 21)}</button></div>${content}</section></div>`
  if (dialogFocus) box.querySelector<HTMLButtonElement>('[data-action="close"]')?.focus()
  dialogFocus = false
}

function toast(message: string) {
  const el = document.querySelector<HTMLElement>('#toast')
  if (!el) return
  el.textContent = message
  el.hidden = false
  clearTimeout(notificationTimer)
  notificationTimer = window.setTimeout(() => { el.hidden = true }, 3400)
}

function enterGame(session?: RoomData) {
  if (!game) return toast('Для игры нужен браузер с поддержкой WebGL')
  dialog = null
  lastFocus = null
  screen = 'game'
  room = session ?? null
  root.innerHTML = `
    <main class="game-screen">
      <div id="world" class="world"></div>
      <header class="game-top"><button class="glass game-back" data-action="pause">${icon('back', 19)} <span>Стол</span></button>
      ${room ? `<button class="glass room-code" data-action="copy" title="Скопировать код комнаты">${icon('users', 18)} <b>${room.code}</b> ${icon('copy', 15)}</button>` : ''}
      <div class="game-top-right">${coin()}<button class="glass icon-button" aria-label="Управление" data-action="controls">${icon('keyboard', 20)}</button></div></header>
      <section class="objective glass" aria-live="polite" id="objective"></section>
      <div id="room-tools" class="room-tools" ${room ? '' : 'hidden'}><span class="glass scoreboard" id="scoreboard"></span><button class="glass icon-button" data-action="chat" aria-label="Чат">${icon('chat', 22)}</button></div>
      ${room ? `<section class="room-chat glass" id="chat" hidden><div class="chat-head"><strong>Чат комнаты</strong><button class="icon-button" data-action="chat" aria-label="Скрыть чат">${icon('close', 17)}</button></div><div id="chat-log" class="chat-log" role="log"></div><form id="chat-form"><input name="message" maxlength="160" placeholder="Сообщение" aria-label="Сообщение" autocomplete="off" required><button class="icon-button" aria-label="Отправить" type="submit">${icon('arrow', 19)}</button></form></section>` : ''}
      <div class="steering" id="joystick" aria-label="Джойстик движения"><span></span></div>
      <div class="mobile-actions"><button class="glass jump-button" data-action="jump" aria-label="Прыгнуть">${icon('jump', 23)}</button></div>
      <div class="game-actions" id="game-actions">
        <button class="primary contextual" id="enter-car" data-action="interact" hidden></button>
        <button class="glass contextual" id="flip-car" data-action="flip" hidden>${icon('rotate', 20)} <span>Поставить на колёса</span> ${key('R')}</button>
        <button class="primary contextual" id="shoot" data-action="shoot" hidden>${icon('target', 20)} <span>Краска</span> ${key('F')}</button>
        <button class="glass contextual" id="bag" data-action="bag">${icon('bag', 22)} <span>Рюкзак</span> ${key('B')}</button>
      </div>
      <div class="build-panel glass" id="build" hidden>
        <div class="build-head"><strong>Рюкзак</strong><small id="piece-count"></small><button class="icon-button" aria-label="Закрыть рюкзак" data-action="bag">${icon('close', 17)}</button></div>
        <div class="part-grid">${parts.map((p, i) => `<button class="part" data-action="part" data-value="${i}" style="--part:${p.color}">${icon(p.glyph, 24)}<span>${p.name}</span>${key(String(i + 1))}</button>`).join('')}</div>
        <div class="build-actions"><button data-action="rotate">${icon('rotate', 18)} Повернуть ${key('R')}</button><button data-action="take">${icon('hand', 18)} Забрать ${key('Q')}</button><button data-action="place">${icon('check', 18)} Поставить ${key('F')}</button></div>
      </div>
      <div class="foot-hint glass" id="foot-hint"></div>
    </main><div id="overlay"></div><div id="toast" role="status" class="toast" hidden></div>`
  game.id = session ? socket.id! : ''
  game.attach(document.querySelector('#world')!, true)
  game.start(state, Boolean(room), session?.pieces)
  if (session) {
    game.remoteList(session.players)
    renderChat()
  }
  bindJoystick()
  updateGame()
}

const html = (selector: string, value: string) => {
  const element = document.querySelector<HTMLElement>(selector)
  if (element && element.dataset.content !== value) {
    element.innerHTML = value
    element.dataset.content = value
  }
}
const hide = (selector: string, value: boolean) => {
  const element = document.querySelector<HTMLElement>(selector)
  if (element) element.hidden = value
}

function updateGame() {
  if (screen !== 'game' || !game) return
  const playing = game.driving
  const build = game.building
  const getIn = game.canEnter
  const mission = room ? [icon('users', 18), 'Комната друзей', 'Стройте вместе или сыграйте на арене.'] : state.stage === 2
    ? [icon('check', 18), 'Свободная игра', state.egg ? 'Остров открыт. Строй, катайся и придумывай своё.' : 'Построй гараж или поищи золотую скрепку.']
    : state.stage === 1
      ? [icon('flag', 18), !playing ? 'Сядь за руль' : state.flags === 3 ? 'Припаркуйся у участка' : 'Проедь через флажки',
        state.flags === 3 ? 'Остановись в светлом круге на участке.' : `Флажки <b>${state.flags} / 3</b>`]
      : [icon('flag', 18), 'Доберись до машины', game.bridgeBuilt ? 'Переходи по балке или найди свой путь.' : 'Открой рюкзак и переберись через реку.']
  html('#objective', `<span class="objective-icon">${mission[0]}</span><span><strong>${mission[1]}</strong><small>${mission[2]}</small></span>`)
  const balance = document.querySelector<HTMLElement>('.game-top .balance b')
  if (balance) balance.textContent = String(state.coins)
  hide('#enter-car', !(playing || getIn))
  hide('#flip-car', !playing)
  hide('#bag', playing || build)
  hide('#shoot', !game.canShoot)
  hide('#build', !build)
  hide('.jump-button', playing)
  html('#enter-car', `${icon('car', 21)} <span>${playing ? 'Выйти' : 'Сесть'}</span> ${key('E')}`)
  html('#piece-count', `${game.pieceCount} / 240`)
  const flip = document.querySelector('#flip-car')
  flip?.classList.toggle('urgent', game.isFlipped)
  document.querySelectorAll<HTMLElement>('.part').forEach((button, i) => {
    button.classList.toggle('selected', i === game.selected)
    button.setAttribute('aria-pressed', String(i === game.selected))
  })
  html('#foot-hint', playing ? `${key('W / ↑')} газ &nbsp; ${key('S / ↓')} тормоз и назад &nbsp; ${key('A / D')} руль &nbsp; ${key('Пробел')} тормоз` :
    build ? 'Наведи деталь на место и нажми F или левую кнопку мыши' : `${key('WASD')} движение &nbsp; ${key('Пробел')} прыжок &nbsp; ${key('E')} действие`)
  if (room) html('#scoreboard', `${icon('target', 17)} <b>${game.onlineScore}</b> ${room.players.length}/4 ${icon('users', 16)}`)
}

function bindJoystick() {
  const stick = document.querySelector<HTMLElement>('#joystick')!
  bindStick(stick, (x, y) => {
    if (game && !dialog) game.joystick = { x, y }
  })
}

function enterChapter() {
  if (!game) return
  dialog = null
  lastFocus = null
  game.suspend()
  screen = 'chapter'
  chapter = new Chapter(root, game.renderer, () => {
    chapter?.stop()
    chapter = undefined
    desktop()
  })
}

function renderChat() {
  const log = document.querySelector<HTMLElement>('#chat-log')
  if (!log || !room) return
  log.replaceChildren()
  if (!room.chat.length) log.textContent = 'Здесь появятся сообщения.'
  for (const message of room.chat) {
    const row = document.createElement('p')
    const name = document.createElement('strong')
    name.textContent = message.id === socket.id ? 'Ты' : heroes[message.hero].name
    row.append(name, document.createTextNode(message.text))
    log.append(row)
  }
  log.scrollTop = log.scrollHeight
}

function home() {
  game?.storeCar()
  room = null
  if (socket.connected) socket.emit('room:leave')
  socket.disconnect()
  dialog = null
  desktop()
}

function roomRequest(code?: string) {
  if (!serverUrl || pending) return
  pending = true
  const error = document.querySelector('#room-error')
  if (error) error.textContent = 'Подключаемся…'
  document.querySelectorAll<HTMLButtonElement>('[data-action="create-room"], #join-room button').forEach(button => button.disabled = true)
  const finish = (message: string) => {
    pending = false
    if (dialog !== 'rooms') return
    const text = document.querySelector('#room-error')
    if (text) text.textContent = message
    document.querySelectorAll<HTMLButtonElement>('[data-action="create-room"], #join-room button').forEach(button => button.disabled = false)
  }
  const request = () => {
    socket.off('connect_error', onError)
    if (dialog !== 'rooms') {
      pending = false
      socket.disconnect()
      return
    }
    const answer = (err: Error | null, result?: RoomData & { error?: string }) => {
      if (err || !result || result.error) return finish(result?.error || 'Сервер не ответил. Попробуй ещё раз.')
      pending = false
      if (dialog === 'rooms') enterGame(result)
      else socket.disconnect()
    }
    if (code) socket.timeout(5500).emit('room:join', { code, hero: state.hero }, answer)
    else socket.timeout(5500).emit('room:create', state.hero, answer)
  }
  const onError = () => {
    socket.off('connect', request)
    finish('Сервер комнат недоступен. Одиночная игра доступна.')
  }
  if (socket.connected) request()
  else {
    socket.once('connect_error', onError)
    socket.once('connect', request)
    socket.connect()
  }
}

socket.on('room:players', (players: Player[]) => {
  if (!room) return
  room.players = players
  game?.remoteList(players)
  updateGame()
})
socket.on('player:pose', (p: Player) => game?.remotePose(p))
socket.on('piece:put', (piece: Piece) => game?.addPiece(piece))
socket.on('piece:take', (id: string) => game?.removePiece(id))
socket.on('arena:shot', (data: {player: Player; angle: number; distance: number; hit: string | null}) => {
  game?.showShot(data.player, data.angle, data.distance, data.hit)
})
socket.on('chat:message', (message: Message) => {
  if (!room) return
  room.chat = [...room.chat, message].slice(-30)
  renderChat()
  if (message.id !== socket.id && document.querySelector<HTMLElement>('#chat')?.hidden) {
    toast(`${heroes[message.hero].name} написал в чат`)
  }
})
socket.on('disconnect', () => {
  if (!room) return
  home()
  toast('Связь с комнатой потеряна')
})

root.addEventListener('click', e => {
  const trigger = (e.target as HTMLElement).closest<HTMLElement>('[data-action]')
  if (!trigger) return
  const action = trigger.dataset.action
  const value = trigger.dataset.value
  if (action === 'backdrop' && e.target !== trigger) return
  if ((action === 'play' || action === 'rooms') && webglFailed) return toast('Для игры нужен браузер с поддержкой WebGL')
  switch (action) {
    case 'home': return home()
    case 'play': return showDialog('worlds')
    case 'chapter': return enterChapter()
    case 'island':
      selectedHero = state.hero
      return showDialog('heroes')
    case 'rooms': return showDialog('rooms')
    case 'shop': return showDialog('shop')
    case 'pause': return showDialog('pause')
    case 'controls': return showDialog('controls')
    case 'close':
    case 'backdrop': return showDialog(null)
    case 'hero':
      selectedHero = Number(value)
      document.querySelectorAll<HTMLButtonElement>('.hero-card').forEach((b, i) => {
        b.classList.toggle('chosen', i === selectedHero)
        b.setAttribute('aria-pressed', String(i === selectedHero))
      })
      return
    case 'start':
      state.hero = selectedHero
      save()
      return enterGame()
    case 'create-room': return roomRequest()
    case 'shop-tab':
      shopTab = value === 'car' ? 'car' : 'hero'
      return renderDialog()
    case 'paint': {
      const item = paintItems.find(p => p.id === value)
      if (!item) return
      if (!state.owned.includes(item.id)) {
        if (state.coins < item.price) {
          const error = document.querySelector('#shop-error')
          if (error) error.textContent = 'Не хватает монет. Их можно заработать на острове.'
          return
        }
        state.coins -= item.price
        state.owned.push(item.id)
      }
      state.paints[item.target] = item.color
      save()
      const b = document.querySelector('.top-right .balance b')
      if (b) b.textContent = String(state.coins)
      return renderDialog()
    }
    case 'reset-paint':
      state.paints[shopTab] = ''
      save()
      return renderDialog()
    case 'interact': return game?.interact()
    case 'jump': return game?.jump()
    case 'flip': return game?.rightCar()
    case 'bag': return game?.toggleBuild()
    case 'part': return game?.choose(Number(value))
    case 'rotate': return game?.rotate()
    case 'take': return game?.take()
    case 'place': return game?.place()
    case 'shoot': return game?.shoot()
    case 'chat': {
      const chat = document.querySelector<HTMLElement>('#chat')
      if (!chat) return
      chat.hidden = !chat.hidden
      if (!chat.hidden) {
        renderChat()
        chat.querySelector('input')?.focus()
      }
      return
    }
    case 'copy':
      if (room) {
        if (navigator.clipboard) {
          navigator.clipboard.writeText(room.code).then(() => toast('Код скопирован'), () => toast(`Код комнаты: ${room?.code}`))
        } else toast(`Код комнаты: ${room.code}`)
      }
      return
  }
})

root.addEventListener('submit', e => {
  e.preventDefault()
  const form = e.target as HTMLFormElement
  const values = new FormData(form)
  if (form.id === 'join-room') roomRequest(String(values.get('code')).trim().toUpperCase())
  if (form.id === 'chat-form') {
    socket.emit('chat:send', values.get('message'))
    form.reset()
  }
})

window.addEventListener('keydown', e => {
  if (e.code === 'Escape') {
    if (dialog) showDialog(null)
    else if (screen === 'game') showDialog('pause')
  }
  if (e.code === 'Tab' && dialog) {
    const buttons = [...document.querySelectorAll<HTMLElement>('.modal button:not(:disabled), .modal input:not(:disabled)')]
    if (e.shiftKey && document.activeElement === buttons[0]) {
      e.preventDefault()
      buttons.at(-1)?.focus()
    } else if (!e.shiftKey && document.activeElement === buttons.at(-1)) {
      e.preventDefault()
      buttons[0]?.focus()
    }
  }
})
window.addEventListener('pagehide', () => { if (screen === 'game') game?.storeCar() })

desktop()
