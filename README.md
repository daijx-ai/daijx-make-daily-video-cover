# 日更视频封面

给 AI 一段视频、一张出片截图或一份脚本，直接说「帮我做封面，画法你来想」。

**首轮默认给 3 张封面，有更多好点子时给到 5 张。** AI 先筛掉相似的想法，把不同方向的小图放在一起，推荐一张。已有标题就整句沿用，每张图的字体和排布跟着画面走。你选中喜欢的一版，再让它改字或补横版。

同样讲「把会议录音变成待办清单」，可以画人听完后的反应、被待办追着跑的麦克风，或两个人物怎么分工。点开可以看这组无字主图。

<p>
  <a href="assets/comic.png"><img src="assets/comic.png" width="30%" alt="漫画，麦克风里突然蹦出一张清单"></a>
  <a href="assets/pixel.png"><img src="assets/pixel.png" width="30%" alt="像素，待办飞起来追着麦克风跑"></a>
  <a href="assets/clay.png"><img src="assets/clay.png" width="30%" alt="黏土，人说话，机器人举起清单"></a>
</p>

画法可以随题目变化。想用截图、插画快速排好中文标题，也可以用自带的浅底排版脚本。

<p>
  <img src="assets/portrait-small.png" width="180" height="240" alt="竖版示例，橙色麦克风通过声波连到打勾的清单">
  &nbsp;&nbsp;
  <img src="assets/landscape-small.png" width="240" height="180" alt="横版示例，把会议录音变成待办清单">
</p>

这两张是脚本实际导出的手机小图。示例主图由 AI 生成，文字由本机排版。每次还会得到长边 3840 像素的 PNG 原图。

## 把这句话发给你的 AI

用能读取本地文件和运行命令的助手，打开一个空项目，把下面这段发给它。

> 请从 https://github.com/daijx-ai/daijx-make-daily-video-cover 下载日更视频封面 Skill，装在当前项目里。先读 SKILL.md。用「把会议录音变成待办清单」做标题，试试自带的三张主图 comic、pixel、clay，分别按画风排字，把小图放在一起给我挑。已有同名文件就停下告诉我。

也可以[下载 ZIP](https://github.com/daijx-ai/daijx-make-daily-video-cover/archive/HEAD.zip) 后解压，把含有 `SKILL.md` 的文件夹改名为 `daijx-make-daily-video-cover`，放进项目的 [Codex 目录](https://learn.chatgpt.com/docs/build-skills) `.agents/skills/` 或 [Claude Code 目录](https://code.claude.com/docs/en/skills) `.claude/skills/`。在该项目新开会话，点名使用「日更视频封面」。

## 用自己的内容试

- **已有视频**　“给这段录屏做封面，标题就用出片截图里的。让我一眼看懂这个功能能做什么。”
- **已定标题**　“用这张图。标题就用『开完会，谁来跟进？』，保留两个标点，竖版分两行，只出竖图。”
- **选中一版**　“我选 B，保留这个动作和字的感觉，帮我补一张横版。”

本地示例和截图排版不需要 API Key。生成新画面需要助手本身具备生图能力，可能消耗其额度。只用本机素材时，脚本在本地处理，不会替你上传或发布视频。

## 单独试用浅底排版

电脑需要 Node.js 20 或更高版本、Chrome / Edge / Chromium 和能显示中文的字体。无需安装 npm 包。打开解压后的目录，运行以下任意一条。

```sh
node scripts/cover.cjs --demo
node scripts/cover.cjs --image "截图.png" --title "开完会，谁来跟进？" --line "开完会，" --line "谁来跟进？" --out "封面A"
node scripts/cover.cjs --video "录屏.mp4" --at 12.5 --title "开完会，谁来跟进？" --only portrait --out "封面B"
```

示例输出到 `covers/`。已有同名图时，换一个 `--out` 目录。传视频时用 FFmpeg 截取 `--at` 指定秒数的画面。没有 FFmpeg 就传 PNG、JPEG 或 WebP。找不到浏览器时，把环境变量 `CHROME_PATH` 设为浏览器可执行文件的绝对路径。

| 画幅 | 高清 PNG | 手机预览 |
| --- | --- | --- |
| 竖版 3∶4 | portrait.png · 2880 × 3840 | portrait-small.png · 180 × 240 |
| 横版 4∶3 | landscape.png · 3840 × 2880 | landscape-small.png · 240 × 180 |

省略 `--line` 会自动分行。要分别调横竖版，用 `--only portrait` 或 `--only landscape`。已有其他排版工具时，可以单独运行 `node scripts/check-title.cjs "开完会，谁来跟进？" "开完会，" "谁来跟进？"`。脚本检查排字输入，成图仍要打开看一遍，尤其是 AI 直接画的字。

[MIT 许可](LICENSE)
