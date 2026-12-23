#!/usr/bin/env node

import { spawn, spawnSync } from 'node:child_process'
import { createSocket } from 'node:dgram'
import { copyFileSync, existsSync, mkdirSync, openSync, readFileSync, readdirSync, statSync, unlinkSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import os from 'node:os'

const projectRoot = join(dirname(fileURLToPath(import.meta.url)), '..')
const PORT = 4173
const CLOUDFLARED =
  [
    join(projectRoot, 'cloudflared.exe'),
    join(projectRoot, '..', 'cloudflared.exe'),
    join(projectRoot, 'scripts', 'cloudflared.exe'),
  ].find((p) => existsSync(p)) ?? join(projectRoot, 'cloudflared.exe')
const PREVIEW_LOG = join(os.tmpdir(), 'sd-preview.log')
const VITE_BIN = join(projectRoot, 'node_modules', 'vite', 'bin', 'vite.js')
const URL_FILE = join(projectRoot, '公网地址.txt')
const NO_TUNNEL = process.argv.includes('--no-tunnel')
const KEEP_OLD = process.argv.includes('--keep')

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const say = (msg) => console.log(msg)

function ensureNodeVersion() {
  if (process.release.name !== 'node') return true
  const [major, minor] = process.versions.node.split('.').map(Number)
  const ok = (major === 20 && minor >= 19) || (major === 22 && minor >= 12) || major > 22
  if (ok) return true
  say(`当前 Node.js 版本 v${process.versions.node} 太旧，页面需要 20.19+ 或 22.12+。`)
  say('请安装 Node.js 22 后重新双击启动：https://nodejs.org/zh-cn/download')
  return false
}

function hasDeps() {
  return existsSync(VITE_BIN)
}

const SNAPSHOT_FILES = ['weather.json', 'quake.json', 'alerts.json', 'heritage.json', 'news.json', 'news_analysis.json']

function missingSnapshotFiles() {
  const dir = join(projectRoot, 'data', 'normalized')
  return SNAPSHOT_FILES.filter((name) => !existsSync(join(dir, name)))
}

function hasSnapshot() {
  return missingSnapshotFiles().length === 0
}

function ensureSnapshot() {
  const missing = missingSnapshotFiles()
  if (!missing.length) return true
  say(`[1/3] 缺少数据快照（${missing.join('、')}），正在用仓库自带的示例数据补齐…`)
  const sampleDir = join(projectRoot, 'data', 'sample', 'normalized')
  const targetDir = join(projectRoot, 'data', 'normalized')
  mkdirSync(targetDir, { recursive: true })
  for (const name of missing) {
    const src = join(sampleDir, name)
    if (existsSync(src)) copyFileSync(src, join(targetDir, name))
  }
  if (!hasSnapshot()) {
    say('[1/3] 示例数据准备失败，请把上面的报错发给开发者。')
    return false
  }
  return true
}

function npmInvocation() {
  if (process.platform !== 'win32') return { cmd: 'npm', prefix: [], shell: false }
  const dir = dirname(process.execPath)
  // Run npm's JS entry through node itself: no shell, so spaces in "C:\Program Files" are safe.
  const cli = join(dir, 'node_modules', 'npm', 'bin', 'npm-cli.js')
  if (existsSync(cli)) return { cmd: process.execPath, prefix: [cli], shell: false }
  const cmdFile = join(dir, 'npm.cmd')
  if (existsSync(cmdFile)) return { cmd: `"${cmdFile}"`, prefix: [], shell: true }
  return { cmd: 'npm.cmd', prefix: [], shell: true }
}

function installDeps() {
  say('[1/3] 首次运行，正在安装页面依赖（需要联网，约 1~3 分钟）…')
  const { cmd, prefix, shell } = npmInvocation()
  const run = (args) =>
    spawnSync(cmd, [...prefix, ...args], { cwd: projectRoot, stdio: 'inherit', shell })
  let result = run(['install', '--no-audit', '--no-fund'])
  if (result.status !== 0) {
    say('[1/3] 官方源下载失败，改用国内镜像重试…')
    result = run(['install', '--no-audit', '--no-fund', '--registry=https://registry.npmmirror.com'])
  }
  if (result.status !== 0 || !hasDeps()) {
    say('[1/3] 依赖安装失败，请把上面的报错发给开发者。')
    return false
  }
  say('[1/3] 依赖安装完成。')
  return true
}

function outboundAddress() {
  return new Promise((resolve) => {
    const socket = createSocket('udp4')
    const done = (value) => {
      try {
        socket.close()
      } catch {
      }
      resolve(value)
    }
    socket.once('error', () => done(null))
    socket.connect(53, '8.8.8.8', () => done(socket.address().address))
  })
}

function physicalAddresses() {
  const virtual = /vmware|virtualbox|hyper-v|vethernet|wsl|loopback|bluetooth|docker|tap|tun|vpn|radmin|zerotier/i
  const result = []
  for (const [name, list] of Object.entries(os.networkInterfaces())) {
    if (virtual.test(name)) continue
    for (const ni of list ?? []) {
      if (ni.family === 'IPv4' && !ni.internal && !result.includes(ni.address)) result.push(ni.address)
    }
  }
  return result
}

let LAN = []

function candidateAddresses(outbound) {
  const list = []
  const push = (addr) => {
    if (addr && !list.includes(addr)) list.push(addr)
  }
  if (outbound && !outbound.startsWith('26.')) push(outbound)
  for (const addr of physicalAddresses()) push(addr)
  push(outbound)
  return list
}

function localLines() {
  const lines = [`  本机打开：http://localhost:${PORT}/`]
  if (LAN.length) lines.push(`  同一 WiFi 下的手机/电脑：http://${LAN[0]}:${PORT}/`)
  if (LAN.length > 1) {
    lines.push(`  （上面那个打不开的话，试试：${LAN.slice(1, 3).map((a) => `http://${a}:${PORT}/`).join('  ')}）`)
  }
  return lines
}

function localAssetMarker() {
  try {
    const html = readFileSync(join(projectRoot, 'dist', 'index.html'), 'utf8')
    const m = html.match(/src="(\/assets\/[^"]+\.js)"/)
    return m ? m[1] : null
  } catch {
    return null
  }
}

async function previewAlive() {
  try {
    const res = await fetch(`http://127.0.0.1:${PORT}/`, { signal: AbortSignal.timeout(3000) })
    return res.status < 500
  } catch {
    return false
  }
}

// 'ours' = 端口上运行的是本项目的构建页面；'foreign' = 被其他服务占用；'down' = 未启动
async function previewState() {
  const marker = localAssetMarker()
  if (!marker) return (await previewAlive()) ? 'foreign' : 'down'
  try {
    const res = await fetch(`http://127.0.0.1:${PORT}/`, { signal: AbortSignal.timeout(3000) })
    if (res.status >= 500) return 'down'
    const html = await res.text()
    return html.includes(marker) ? 'ours' : 'foreign'
  } catch {
    return 'down'
  }
}

function isDistStale() {
  const builtAt = join(projectRoot, 'dist', 'index.html')
  if (!existsSync(builtAt)) return true
  const distTime = statSync(builtAt).mtimeMs
  const skip = new Set(['.git', 'node_modules', 'dist', '.venv'])
  let newest = 0
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (skip.has(entry.name)) continue
      const full = join(dir, entry.name)
      if (entry.isDirectory()) walk(full)
      else newest = Math.max(newest, statSync(full).mtimeMs)
    }
  }
  try {
    walk(projectRoot)
  } catch {
    return false
  }
  return newest > distTime
}

function freePort() {
  let pids = []
  if (process.platform === 'win32') {
    const r = spawnSync('netstat', ['-ano', '-p', 'tcp'], { encoding: 'utf8' })
    for (const line of (r.stdout ?? '').split(/\r?\n/)) {
      const m = line.match(/^\s*TCP\s+\S+:4173\s+\S+\s+LISTENING\s+(\d+)\s*$/i)
      if (m && m[1] !== '0') pids.push(m[1])
    }
    for (const pid of pids) spawnSync('taskkill', ['/F', '/PID', pid], { encoding: 'utf8' })
  } else {
    const r = spawnSync('lsof', ['-ti', `tcp:${PORT}`, '-sTCP:LISTEN'], { encoding: 'utf8' })
    pids = (r.stdout ?? '').trim().split(/\s+/).filter(Boolean)
    for (const pid of pids) {
      try {
        process.kill(Number(pid), 'SIGKILL')
      } catch {
      }
    }
  }
  for (const pid of pids) say(`[1/3] 已关闭占用端口 ${PORT} 的旧进程（PID ${pid}）。`)
  return pids.length > 0
}

async function ensurePreview(forceBuild = false) {
  const state = await previewState()
  const stale = isDistStale()
  if (state === 'ours' && !forceBuild && !stale) {
    say(`[1/3] 预览服务已在运行：http://localhost:${PORT}/`)
    return true
  }
  if (state !== 'down') {
    if (state === 'foreign') {
      say(`[1/3] 端口 ${PORT} 上运行的不是本项目页面（可能是其他项目），正在关闭…`)
    } else {
      say('[1/3] 页面源码有更新，正在重新构建并重启预览服务…')
    }
    if (!freePort()) {
      say(`[1/3] 无法自动释放端口 ${PORT}，请手动关闭占用该端口的程序后重试。`)
      return false
    }
    await sleep(500)
  }
  if (forceBuild || stale || !existsSync(join(projectRoot, 'dist', 'index.html'))) {
    say('[1/3] 正在执行生产构建（约 10 秒）…')
    const build = spawnSync(process.execPath, [VITE_BIN, 'build'], {
      cwd: projectRoot,
      stdio: 'inherit',
    })
    if (build.status !== 0) {
      say('构建失败，请把上面的报错发给开发者。')
      return false
    }
  }
  say(`[1/3] 启动预览服务（端口 ${PORT}）…`)
  const out = openSync(PREVIEW_LOG, 'a')
  spawn(
    process.execPath,
    [VITE_BIN, 'preview', '--port', String(PORT), '--strictPort', '--host', '0.0.0.0'],
    { cwd: projectRoot, detached: true, stdio: ['ignore', out, out] },
  ).unref()
  for (let i = 0; i < 40; i += 1) {
    await sleep(500)
    if ((await previewState()) === 'ours') {
      say(`[1/3] 预览服务就绪：http://localhost:${PORT}/`)
      return true
    }
  }
  say(`[1/3] 预览服务没能启动，详情见日志：${PREVIEW_LOG}`)
  return false
}

function lastTunnelUrl(text) {
  const hits = text.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/g)
  return hits ? hits[hits.length - 1] : null
}

function cleanupOldLogs() {
  try {
    for (const name of readdirSync(os.tmpdir())) {
      if (!name.startsWith('sd-tunnel-') || !name.endsWith('.log')) continue
      const full = join(os.tmpdir(), name)
      const age = Date.now() - statSync(full).mtimeMs
      if (age > 10 * 60 * 1000) unlinkSync(full)
    }
  } catch {
  }
}

function stopOldTunnels() {
  const r = spawnSync('taskkill', ['/F', '/IM', 'cloudflared.exe'], { encoding: 'utf8' })
  const text = `${r.stdout ?? ''}${r.stderr ?? ''}`
  if (/PID \d+/.test(text) || /成功|SUCCESS/i.test(text)) {
    say('[2/3] 已结束旧的隧道进程（旧公网网址同时失效）')
  }
}

async function startTunnel() {
  if (!existsSync(CLOUDFLARED)) {
    say(`[2/3] 找不到 cloudflared.exe（应在 ${CLOUDFLARED}）`)
    say('      可从 https://github.com/cloudflare/cloudflared/releases/latest 下载 windows-amd64 版本放回该位置。')
    return null
  }
  if (!KEEP_OLD) stopOldTunnels()
  const logFile = join(os.tmpdir(), `sd-tunnel-${Date.now()}.log`)
  cleanupOldLogs()
  say('[2/3] 正在向 Cloudflare 申请公网隧道（约 10 秒）…')
  const out = openSync(logFile, 'a')
  spawn(
    CLOUDFLARED,
    ['tunnel', '--url', `http://localhost:${PORT}`, '--logfile', logFile, '--no-autoupdate'],
    { cwd: projectRoot, detached: true, stdio: ['ignore', out, out] },
  ).unref()

  for (let i = 0; i < 80; i += 1) {
    await sleep(500)
    if (!existsSync(logFile)) continue
    const url = lastTunnelUrl(readFileSync(logFile, 'utf8'))
    if (url) {
      const registered = await waitRegistered(logFile)
      return { url, logFile, registered }
    }
  }
  say(`[2/3] 没等到隧道地址，详情见日志：${logFile}`)
  return null
}

async function waitRegistered(logFile) {
  for (let i = 0; i < 60; i += 1) {
    await sleep(500)
    if (!existsSync(logFile)) continue
    if (/Registered tunnel connection/.test(readFileSync(logFile, 'utf8'))) return true
  }
  return false
}

async function verify(url) {
  for (let i = 0; i < 15; i += 1) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(10000) })
      if (res.status < 500) return res.status
    } catch {
    }
    await sleep(3000)
  }
  return null
}

if (!ensureNodeVersion()) process.exit(1)
const snapshotWasMissing = !hasSnapshot()
if (!ensureSnapshot()) process.exit(1)
if (!hasDeps() && !installDeps()) process.exit(1)
if (!(await ensurePreview(snapshotWasMissing))) process.exit(1)
LAN = candidateAddresses(await outboundAddress())

if (NO_TUNNEL) {
  say('')
  say('============================================================')
  say('  站点已启动，在浏览器里打开：')
  for (const line of localLines()) say(line)
  say('============================================================')
  say('')
  say('说明：页面服务已在后台运行，这个窗口可以直接关掉；下次双击会直接复用。')
  say('      想让别人在外网访问，请运行 node scripts/serve-public.mjs（不加 --no-tunnel）。')
  process.exit(0)
}

const tunnel = await startTunnel()
if (!tunnel) process.exit(1)
const { url, logFile, registered } = tunnel

const status = await verify(url)
if (status !== null) {
  say(`[3/3] 公网访问已就绪（HTTP ${status}）`)
} else if (registered) {
  say('[3/3] 隧道已连上 Cloudflare，网址已生成')
  say('      Cloudflare 给新网址写解析记录要 1~3 分钟，现在打开可能还提示找不到网址，')
  say('      等两三分钟再刷新即可；超过 5 分钟仍打不开，重新运行本脚本换一条。')
} else {
  say('[3/3] 隧道没能连上 Cloudflare，详情见日志：' + logFile)
  say('      通常是本机网络问题（公司/学校网络可能屏蔽了隧道），换个网络再试。')
}
say('')
say('============================================================')
say('  别人在任意网络打开这个网址即可访问：')
say(`  ${url}`)
say('')
say('  也可以在本机或同一 WiFi 下打开：')
for (const line of localLines()) say(line)
say('============================================================')
say('')
say('说明：这是 Cloudflare 免费临时隧道，网址会被 Cloudflare 随时回收。')
say('      网址打不开时（浏览器提示找不到 DNS 地址 / 拒绝连接），重新运行本脚本换新网址。')
say('      要长期稳定的地址，需要自己的域名 + Nginx 或 Cloudflare 命名隧道。')

writeFileSync(
  URL_FILE,
  [
    `公网地址：${url}`,
    `生成时间：${new Date().toLocaleString('zh-CN')}`,
    `本机地址：http://localhost:${PORT}/`,
    ...localLines().slice(1),
    '',
    '这是 Cloudflare 免费临时隧道，随时可能被回收。',
    '新网址的解析记录要 1~3 分钟才生效，刚生成时打不开属正常，稍等再试。',
    '网址打不开时，重新双击「启动公网访问.bat」获取新网址。',
    '',
  ].join('\n'),
  'utf8',
)
say(`网址已保存到：${URL_FILE}`)
