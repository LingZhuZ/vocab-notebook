# 背单词 · Vocabulary Notebook

基于艾宾浩斯遗忘曲线的个人背单词应用。纯前端（HTML / CSS / JS），无需服务器、无需安装依赖，打开网页即可使用。

**🌐 在线使用：<https://lingzhuz.github.io/vocab-notebook/>** （手机上可「添加到主屏幕」当 App 用，支持离线）

## 功能

- **认识 / 模糊 / 忘记** 三档评价，按遗忘曲线动态调整每个词的出现概率
- 每个单词包含：常见释义、其他释义、其他形式（词形变化）、2–3 条常见短语与固定搭配、上次记忆时间
- 本地真人式发音（`audio/` 下的 WAV），点击单词或按空格即朗读
- 单词表：搜索、删除、恢复已删除、按上次记忆时间排序
- **导出 / 导入备份**：记忆进度可存成 JSON，换设备不丢
- **PWA**：手机"添加到主屏幕"后全屏运行，支持离线背诵

## 使用

**本地使用**：双击 `index.html`（Edge / Chrome）。

**手机使用**：直接打开 <https://lingzhuz.github.io/vocab-notebook/>，浏览器菜单里「添加到主屏幕」。详见 [部署说明.md](部署说明.md)。

## 快捷键

| 键 | 作用 |
| --- | --- |
| `空格` | 显示释义并朗读 |
| `d` | 认识（之后少出现） |
| `s` | 模糊（出现略增加） |
| `a` | 忘记（之后多出现） |

## 目录结构

```
index.html          入口页面
styles.css          样式
app.js              界面交互、备份、单词表
engine.js           选词与记忆强度算法
words.json          词库源文件（录入接口）
words-data.js       由 build_words.py 生成的词库
build_words.py      校验 words.json 并生成 words-data.js
build_audio.ps1     用 Windows 英语语音生成单词读音
audio/              单词读音（WAV）
manifest.json       PWA 配置
sw.js               离线缓存
icons/              应用图标
部署说明.md          GitHub Pages 部署与备份步骤
使用说明.md          详细使用说明与词库格式
```

## 复习算法

每个词记录记忆强度 S（天）与上次复习时间，保留率 `R = e^(-经过天数 / S)`，选词权重 ≈ `(1 - R) × 最近评价系数`。

| 评价 | 出现概率 | 记忆强度 S |
| --- | --- | --- |
| 认识 | ×0.45（少出现） | ×2.2 |
| 模糊 | ×1.1（略增加） | 不变 |
| 忘记 | ×1.7（多出现） | ×0.35 |

## 添加新单词

编辑 `words.json` 后运行：

```powershell
python build_words.py
pwsh build_audio.ps1
```

然后双击 `deploy.ps1` 一键发布到线上（自动 `git add/commit/push`）。

> 本机已装好 Git 与 GitHub CLI，`origin` 已指向本仓库，并配置了走系统代理；
> token 存在 `%APPDATA%\GitHub CLI\hosts.yml`，可随时在 GitHub 设置里撤销。
