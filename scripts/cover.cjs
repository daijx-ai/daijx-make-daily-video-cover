#!/usr/bin/env node
// 本地排版。只把转成 data URL 的位图与纯文字交给独立的无头浏览器。
const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')
const { execFileSync } = require('node:child_process')
const { pathToFileURL } = require('node:url')
const { parseArgs } = require('node:util')
const { checkTitleText } = require('./check-title.cjs')

const usage = `node scripts/cover.cjs --demo
node scripts/cover.cjs --image "素材.png" --title "定稿原句" --out "封面"
node scripts/cover.cjs --video "成片.mp4" --at 12.5 --title "定稿原句" --out "封面"
可选 --line "第一行" --line "第二行" 指定分行，--only portrait 或 --only landscape 单独出图。
默认输出两个画幅及手机小图。需要 Node.js 20+ 和 Chrome、Edge 或 Chromium，视频截帧另需 FFmpeg。`

function browser() {
  const dirs = [process.env.PROGRAMFILES, process.env['PROGRAMFILES(X86)'], process.env.LOCALAPPDATA].filter(Boolean)
  const names = [
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    ...dirs.flatMap(d => ['Google/Chrome/Application/chrome.exe', 'Microsoft/Edge/Application/msedge.exe'].map(n => path.join(d, n))),
    '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/microsoft-edge', '/snap/bin/chromium',
  ]
  const file = process.env.CHROME_PATH || names.find(n => fs.existsSync(n))
  if (!file || !path.isAbsolute(file) || !fs.existsSync(file)) throw Error('找不到浏览器。请安装 Chrome 或 Edge，或把 CHROME_PATH 设为浏览器程序的绝对路径。')
  return file
}

/** @param {{demo?:boolean, image?:string, video?:string, at?:string}} options */
function readSource({ demo, image, video, at }) {
  if ([demo, image, video].filter(Boolean).length !== 1) throw Error('请选择一种输入方式，使用 --demo、--image 或 --video。')
  if (at !== undefined && !video) throw Error('--at 只用于视频截帧。')
  const file = demo ? path.join(__dirname, '../assets/voice.png') : path.resolve(image || video)
  if (!fs.statSync(file, { throwIfNoEntry: false })?.isFile()) throw Error('素材文件不存在，请检查本地文件路径。')
  if (!video) {
    const mime = { '.png': 'png', '.jpg': 'jpeg', '.jpeg': 'jpeg', '.webp': 'webp' }[path.extname(file).toLowerCase()]
    if (!mime) throw Error('请提供 PNG、JPEG 或 WebP 图片。')
    return 'data:image/' + mime + ';base64,' + fs.readFileSync(file, 'base64')
  }
  if (!/^\d+(\.\d+)?$/.test(at ?? '')) throw Error('请用 --at 指定视频中的秒数，例如 --at 12.5。')
  let frame
  try {
    frame = execFileSync('ffmpeg', ['-nostdin', '-loglevel', 'error', '-protocol_whitelist', 'file,pipe',
      '-ss', at, '-i', file, '-an', '-frames:v', '1', '-f', 'image2pipe', '-c:v', 'png', 'pipe:1'],
      { maxBuffer: 64 * 1024 * 1024, timeout: 60000, stdio: ['ignore', 'pipe', 'pipe'] })
  } catch (err) {
    throw Error(err.code === 'ENOENT' ? '视频截帧需要 FFmpeg。也可用 --image 直接传入截图。' : '截帧失败，请检查视频格式和秒数。')
  }
  if (!frame.length) throw Error('该时间点没有画面，请检查视频时长和 --at 秒数。')
  return 'data:image/png;base64,' + frame.toString('base64')
}

// 此函数在浏览器内运行。文字始终作为 Canvas 文本，禁止把标题当作 HTML。
function draw({ title, lines, formats }) {
  const img = document.querySelector('img')
  if (!img.naturalWidth) throw Error('无法解码图片，请检查素材。')
  const result = { source: [img.naturalWidth, img.naturalHeight], covers: [] }
  const font = size => '900 ' + size + 'px "PingFang SC","Microsoft YaHei","Noto Sans CJK SC","Noto Sans SC",sans-serif'
  function wrap(ctx, limit) {
    if (lines) return lines
    const parts = Array.from(new Intl.Segmenter('zh', { granularity: 'word' }).segment(title), p => p.segment)
    const spans = []
    for (const word of parts) {
      const unit = /\d\s*$/u.test(spans.at(-1) || '') && /^(秒|秒钟|分钟|小时|天|周|月|年|次|个|元|万|亿|%|％|GB|MB)$/iu.test(word)
      if (spans.length && (unit || /^[，。？！、,.!?：:；;）】》”\s]/u.test(word))) spans[spans.length - 1] += word
      else spans.push(word)
    }
    // 按剩余宽度均分，优先在标点后停顿，避免问句最后一两个字单独占行。
    const rows = []
    const width = str => ctx.measureText(str.trim()).width
    let count = Math.min(4, spans.length, Math.ceil(width(title) / limit))
    while (count > 1) {
      const target = width(spans.join('')) / count
      let end = 1, score = Infinity, prefix = ''
      for (let i = 1; i <= spans.length - count + 1; i++) {
        prefix += spans[i - 1]
        const diff = width(prefix) - target
        const next = spans[i]
        const cost = Math.abs(diff) - (/[，。？！,!?：:；;]$/u.test(prefix.trim()) ? 160 : 0)
          + (/^[的了吗呢着]/u.test(next) || /[（《“【]$/u.test(prefix.trim()) ? 130 : 0)
        if (cost < score) { score = cost; end = i }
        if (diff > 250) break
      }
      rows.push(spans.splice(0, end).join('').trim())
      count--
    }
    rows.push(spans.join('').trim())
    return rows.filter(Boolean)
  }
  for (const format of formats) {
    const wide = format === 'landscape'
    const [w, h] = wide ? [3840, 2880] : [2880, 3840]
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d', { alpha: false })
    ctx.fillStyle = '#fff8e9'
    ctx.fillRect(0, 0, w, h)
    const pad = Math.round(w * 0.065)
    const side = wide && img.naturalWidth / img.naturalHeight < 1.05
    const textWidth = side ? w * 0.45 : w - 2 * pad
    ctx.font = font(100)
    const rows = wrap(ctx, wide && !side ? 1100 : 790)
    if (rows.length < 1 || rows.length > 4) throw Error('请用 --line 指定 1 到 4 行，保留定稿原字。')
    const maxWidth = Math.max(...rows.map(row => ctx.measureText(row).width))
    const textHeight = h * (side ? 0.80 : wide ? 0.43 : 0.46)
    let size = Math.floor(Math.min(textWidth * 98 / maxWidth, textHeight / (rows.length * 1.16), w * 0.18))
    const measure = () => {
      ctx.font = font(size)
      return rows.map(row => ctx.measureText(row))
    }
    let bounds = measure()
    while (size > 100 && bounds.some(m => Math.max(m.width, m.actualBoundingBoxLeft + m.actualBoundingBoxRight) > textWidth - size * 0.03)) {
      size--
      bounds = measure()
    }
    if (size < w / 20) throw Error('当前排字在手机上过小，请调整分行或另选画幅。脚本不会自动删字。')
    const block = size * (1 + 1.16 * (rows.length - 1))
    const top = side ? (h - block) / 2 : h * 0.073
    ctx.lineJoin = 'round'
    ctx.lineWidth = size * 0.026
    rows.forEach((row, i) => {
      const m = bounds[i]
      const x = pad + m.actualBoundingBoxLeft
      const y = top + i * size * 1.16 + (size + m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2
      ctx.fillStyle = ctx.strokeStyle = i && i === rows.length - 1 ? '#143fde' : '#12203e'
      ctx.strokeText(row, x, y)
      ctx.fillText(row, x, y)
    })
    const artTop = side ? h * 0.065 : top + block + h * 0.039
    const artLeft = side ? w * 0.55 : w * 0.043
    const artWidth = w - artLeft - w * 0.043
    const artHeight = h - artTop - h * 0.055
    const scale = Math.min(artWidth / img.naturalWidth, artHeight / img.naturalHeight)
    const dw = img.naturalWidth * scale, dh = img.naturalHeight * scale
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(img, artLeft + (artWidth - dw) / 2, artTop + (artHeight - dh) / 2, dw, dh)
    let small = canvas
    for (let step = 2; step <= 16; step *= 2) {
      const next = document.createElement('canvas')
      next.width = w / step
      next.height = h / step
      next.getContext('2d', { alpha: false }).drawImage(small, 0, 0, next.width, next.height)
      small = next
    }
    result.covers.push({ format, rows, full: canvas.toDataURL().split(',')[1], small: small.toDataURL().split(',')[1] })
  }
  return result
}

function render(src, options) {
  const chrome = browser()
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'video-cover-'))
  try {
    const page = path.join(tmp, 'render.html')
    const data = JSON.stringify(options).replace(/</g, '\\u003c')
    fs.writeFileSync(page, `<!doctype html><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; script-src 'unsafe-inline'">
<body><img src="${src}"><script>
window.onload = () => {
  let result
  try { result = (${draw.toString()})(${data}) } catch (e) { result = {error: e.message} }
  document.body.innerHTML = '<pre></pre>'
  document.querySelector('pre').textContent = JSON.stringify(result)
}
</script>`)
    let dom
    try {
      dom = execFileSync(chrome, ['--headless', '--disable-background-networking', '--disable-extensions', '--disable-sync',
        '--no-first-run', '--no-default-browser-check', '--user-data-dir=' + path.join(tmp, 'profile'),
        '--dump-dom', pathToFileURL(page).href],
        { encoding: 'utf8', timeout: 60000, maxBuffer: 160 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] })
    } catch { throw Error('无头浏览器未能完成排版，请检查 CHROME_PATH 和可用内存。') }
    const raw = dom.match(/<pre>(.*?)<\/pre>/s)?.[1]
    if (!raw) throw Error('浏览器没有返回成图。请使用支持 --headless 和 --dump-dom 的 Chrome 或 Edge。')
    const result = JSON.parse(raw.replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&amp;', '&'))
    if (result.error) throw Error(result.error)
    return result
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 3 })
  }
}

function checkPng(buf, width, height) {
  if (buf.length < 24 || buf.toString('hex', 0, 8) !== '89504e470d0a1a0a' ||
      buf.readUInt32BE(16) !== width || buf.readUInt32BE(20) !== height) {
    throw Error('成图格式或尺寸不符，请检查浏览器导出能力。')
  }
}

function main() {
  const str = Object.freeze({ type: 'string' }), bool = Object.freeze({ type: 'boolean' })
  const { values: v } = parseArgs({ options: { help: bool, demo: bool, title: str, image: str, video: str, at: str,
    line: { type: 'string', multiple: true }, only: str, out: str } })
  if (v.help) return console.log(usage)
  const title = (v.title ?? (v.demo ? '把会议录音变成待办清单' : '')).trim()
  if (!title) throw Error('请用 --title 提供定稿原句。')
  const lines = v.line ?? (v.demo && v.title === undefined ? ['把会议录音', '变成待办清单'] : undefined)
  if (lines) {
    if (lines.some(line => !line.trim() || /[\r\n]/.test(line))) throw Error('每个 --line 只填写一行非空文字。')
    checkTitleText(title, lines.join('\n'))
  }
  const both = ['portrait', 'landscape']
  if (v.only !== undefined && !both.includes(v.only)) throw Error('--only 请选择 portrait 或 landscape。')
  const formats = v.only ? [v.only] : both
  const out = path.resolve(v.out || 'covers')
  const names = formats.flatMap(f => [f + '.png', f + '-small.png'])
  if (names.some(n => fs.existsSync(path.join(out, n)))) throw Error('目标目录已有同名封面。请用 --out 指定新目录，保留原稿。')
  const source = readSource(v)
  const result = render(source, { formats, lines, title: title.replace(/[ \t]*[\r\n]+[ \t]*/g, '') })
  const files = []
  for (const { format, rows, full, small } of result.covers) {
    checkTitleText(title, rows.join('\n'))
    const [w, h] = format === 'portrait' ? [2880, 3840] : [3840, 2880]
    for (const [suffix, data, scale] of [['', full, 1], ['-small', small, 16]]) {
      const bytes = Buffer.from(data, 'base64')
      checkPng(bytes, w / scale, h / scale)
      files.push({ name: format + suffix + '.png', bytes, width: w / scale, height: h / scale })
    }
    console.log(format, rows.join(' / '))
  }
  fs.mkdirSync(out, { recursive: true })
  for (const f of files) {
    const output = path.join(out, f.name)
    fs.writeFileSync(output, f.bytes, { flag: 'wx' })
    checkPng(fs.readFileSync(output), f.width, f.height)
    console.log(output, f.width + ' × ' + f.height)
  }
  console.log('素材 ' + result.source.join(' × ') + '。已核对排字输入和 PNG 尺寸。请打开小图复查文字、主体与留白。')
}

module.exports = { checkPng }
if (require.main === module) {
  try { main() } catch (err) { console.error(err.message); process.exitCode = 1 }
}
