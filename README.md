# Linux.do 帖子筛选器

一个浏览器扩展，帮助你自动发现 [Linux.do](https://linux.do) 上的福利、羊毛、教程、白嫖类优质帖子。

## ✨ 功能特性

- 🔍 智能识别福利/羊毛/白嫖类帖子
- 🏷️ 自动标记符合条件的帖子
- ⚙️ 可自定义筛选关键词
- 🎨 简洁美观的弹出界面

## 📸 效果展示

<table>
  <tr>
    <td align="center"><b>关键词设置</b></td>
    <td align="center"><b>筛选结果</b></td>
  </tr>
  <tr>
    <td><img src="screenshots/settings.png" width="300" alt="关键词设置界面"></td>
    <td><img src="screenshots/results.png" width="300" alt="筛选结果展示"></td>
  </tr>
</table>

## 📦 安装

### Chrome / Edge

1. 下载本项目并解压
2. 打开浏览器扩展管理页面
   - Chrome: `chrome://extensions/`
   - Edge: `edge://extensions/`
3. 开启「开发者模式」
4. 点击「加载已解压的扩展程序」
5. 选择项目文件夹

### Firefox

1. 打开 `about:debugging#/runtime/this-firefox`
2. 点击「临时载入附加组件」
3. 选择项目中的 `manifest.json` 文件

## 🔧 使用方法

1. 访问 [linux.do](https://linux.do)
2. 点击浏览器工具栏中的扩展图标
3. 配置你感兴趣的筛选条件
4. 符合条件的帖子会被自动标记

## 📁 项目结构

```
├── manifest.json    # 扩展配置文件
├── content.js       # 内容脚本 - 页面注入逻辑
├── popup.html       # 弹出页面
├── styles.css       # 样式文件
└── icons/           # 图标资源
```

## 📄 许可证

MIT License
