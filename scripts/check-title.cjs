// expected 必须来自本人定稿，不能从候选图、提示词或页面反推。
function checkTitleText(expected, actual) {
  if (typeof expected !== 'string' || !expected.trim() || typeof actual !== 'string' || !actual.trim()) {
    throw new Error('请提供本人定稿和这一版的全部上图文字。')
  }
  // 仅在换行处允许断开或替代原有空格，不吞掉数字中间的空格、标点或大小写。
  const title = expected.trim().replace(/[ \t]*[\r\n]+[ \t]*/gu, '')
  let rest = title
  for (const line of actual.split(/[\r\n]+/u).map(s => s.trim()).filter(Boolean)) {
    if (!rest.startsWith(line)) {
      throw new Error('封面与定稿不符，请恢复原字、数字、标点和顺序，只调整排版。定稿「' + expected + '」，排字「' + actual + '」。')
    }
    rest = rest.slice(line.length).trimStart()
  }
  if (rest) throw new Error('封面漏字，请补回定稿结尾「' + rest + '」。')
  return true
}

function checkCoverText(root, expected) {
  if (!root || !root.getClientRects().length) {
    throw new Error('请先显示要导出的单张封面。')
  }
  return checkTitleText(expected, root.innerText)
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { checkCoverText, checkTitleText }
  if (require.main === module) {
    const [title, ...lines] = process.argv.slice(2)
    try {
      checkTitleText(title, lines.join('\n'))
      console.log('输入文字与定稿一致。请另看导出图片和手机小图。')
    } catch (error) {
      console.error(error.message)
      process.exitCode = 1
    }
  }
}
