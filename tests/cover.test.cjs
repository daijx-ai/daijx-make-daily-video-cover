const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')
const { spawnSync } = require('node:child_process')
const { checkTitleText, checkCoverText } = require('../scripts/check-title.cjs')
const { checkPng } = require('../scripts/cover.cjs')

const title = '开完会，AI 怎么整理 3 条待办？'
const main = path.resolve(__dirname, '../scripts/cover.cjs')
const art = path.resolve(__dirname, '../assets/voice.png')
function workspace(t) {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'cover-test-'))
  t.after(() => fs.rmSync(cwd, { recursive: true, force: true }))
  return cwd
}
function run(cwd, ...args) {
  return spawnSync(process.execPath, [main, ...args], { cwd, encoding: 'utf8', timeout: 90000 })
}

test('定稿可换行，改写、漏字、角标、标点、数字和大小写都必须拦下', () => {
  checkTitleText(title, '开完会，\nAI 怎么整理\n3 条待办？')
  for (const candidate of ['3 条待办，AI 帮你记住', title.slice(0, -2), title + ' 试用', '',
    title.replace('，', ','), title.replace('3', '8'), title.replace('AI', 'Ai'), title.replace('3 ', '3')]) {
    assert.throws(() => checkTitleText(title, candidate), /请/)
  }
  assert.throws(() => checkTitleText('28 分钟', '2 8 分钟'), /请/)
  assert.throws(() => checkCoverText({ getClientRects: () => [], innerText: title }, title), /显示/)
  checkCoverText({ getClientRects: () => [1], innerText: title }, title)
})

test('错稿、空白图和错误比例不会被当成成品', t => {
  const cwd = workspace(t)
  const fail = run(cwd, '--demo', '--title', title, '--line', title.replace('3', '2'))
  assert.equal(fail.status, 1)
  assert.match(fail.stderr, /定稿不符/)
  assert.deepEqual(fs.readdirSync(cwd), [])
  assert.throws(() => checkPng(Buffer.alloc(0), 3840, 2880))
  assert.throws(() => checkPng(fs.readFileSync(art), 3840, 2880))
  assert.match(run(cwd, '--video', art, '--title', title, '--at', '-1').stderr, /秒数|argument|dash|option/i)
})

test('从独立工作目录跑示例，核对四份输出，重跑保留旧稿', t => {
  const cwd = workspace(t)
  const out = path.join(cwd, '试用 样张')
  const trial = run(cwd, '--demo', '--out', out)
  assert.equal(trial.status, 0, trial.stderr)
  assert.equal(fs.readdirSync(out).length, 4)
  for (const [name, w, h] of [['portrait', 2880, 3840], ['landscape', 3840, 2880]]) {
    checkPng(fs.readFileSync(path.join(out, name + '.png')), w, h)
    checkPng(fs.readFileSync(path.join(out, name + '-small.png')), w / 16, h / 16)
  }
  const before = fs.readFileSync(path.join(out, 'portrait-small.png'))
  const retry = run(cwd, '--image', art, '--title', title, '--out', out)
  assert.equal(retry.status, 1)
  assert.match(retry.stderr, /同名/)
  assert.deepEqual(fs.readFileSync(path.join(out, 'portrait-small.png')), before)
})

test('长标题不把问句末尾或数字单位拆成孤行，单画幅只出两张', t => {
  const cwd = workspace(t)
  for (const format of ['landscape', 'portrait']) {
    const res = run(cwd, '--image', art, '--title', 'AI 能把 28 分钟的录音，变成一张清单吗？', '--only', format, '--out', format)
    assert.equal(res.status, 0, res.stderr)
    const line = res.stdout.split(/\r?\n/)[0]
    assert.doesNotMatch(line, /\/ 吗？$|28 \/ 分钟/)
    assert.deepEqual(fs.readdirSync(path.join(cwd, format)).sort(), [format + '-small.png', format + '.png'])
  }
})
