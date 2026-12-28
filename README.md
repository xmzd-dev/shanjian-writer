# 山间写作 · Shanjian Writer

为 Typecho 的 Markdown 文章准备的写作插件。写初稿时收起工具，校对时打开双栏，发布前再处理分类、标签与附件。

[下载安装包](https://github.com/xiaoming1588/shanjian-writer/releases/latest) · [源码与构建指南](docs/development.md) · [反馈问题](https://github.com/xiaoming1588/shanjian-writer/issues)

## 安装

1. 从 Releases 下载 **`ShanjianWriter-v1.0.0.zip`**。GitHub 自动生成的 Source code 压缩包需要先构建。
2. 解压后把 `ShanjianWriter` 放到 `usr/plugins/` 下。检查 `Plugin.php`、`Assets.php` 和 `writer.js` 都在 `usr/plugins/ShanjianWriter/` 中。
3. 在后台「控制台 → 插件」里启用山间写作。进入「撰写文章」，使用 Markdown 编辑文章。独立页面和旧 HTML 文章保留原生编辑器。

建议使用 Typecho 1.3 和 PHP 8.0 或更高版本。使用发行包时，站点无需安装 Node.js 或 Python。

## 选一个顺手的布局

| 布局 | 适合的场景 |
| --- | --- |
| A · 双栏对照 | 边写 Markdown 边检查标题、表格和代码块 |
| B · 沉浸写作 | 专心写初稿，按 Ctrl / ⌘ + S 手动保存 |
| C · 发布工作台 | 整理目录、图片、分类、标签与发布选项 |
| 原生编辑器 | 平时沿用 Typecho 编辑器，需要时再手动打开插件 |

## 用法示例 · 一篇带书卡的读书笔记

新建一篇 Markdown 文章，在源码模式下输入下面的片段。

```markdown
## 读到这里

村子里的一条小路，连接着多少种关系？

- 画一张人物关系图
- 给访谈里的地名做注释

## 下次重读
```

如果已启用 [山间收藏](https://github.com/xiaoming1588/shanjian-collection)，在「下次重读」下方另起一段。打开「素材库 → 拾光收藏」，搜索已收藏的书名并插入。插件会生成包含条目 ID 的链接，请把它保留为独立段落。切换到预览查看卡片，再保存草稿。

使用 [山间信笺](https://github.com/xiaoming1588/shanjian-theme) 时，还可以把这本书加入拾光推荐清单。没有安装其他组件也能正常使用编辑、预览和导出功能。

## 草稿与导出

在插件设置中选择服务器草稿的保存方式。启用自动保存后，停止输入约五秒就会保存草稿或修订。首次使用建议先用测试草稿核对保存与重新打开的结果。导出含图片的文章时请检查归档中的资源，无法下载的外链可能仍依赖原站点。

## 从源码构建

使用 Node.js 24、npm 和 Python 3，在仓库根目录执行以下命令。

```sh
npm ci
npm run build
npm test
python package_release.py
```

构建生成浏览器脚本、样式、资源摘要和第三方许可。源码修改后请重新构建，详见[开发指南](docs/development.md)。编辑与预览使用 CodeMirror、Tiptap、markdown-it 等开源项目，完整声明见 [LICENSES.txt](LICENSES.txt)。

## 山间系列

- [山间信笺](https://github.com/xiaoming1588/shanjian-theme) · 让读者从首页找到文章，在拾光里浏览推荐清单。
- [山间收藏](https://github.com/xiaoming1588/shanjian-collection) · 查找图书、记录追番进度和探店心得，再把短评放入推荐清单。

三个项目独立发布，可按需安装。本项目原创代码采用 [MIT 许可](LICENSE)，第三方组件保留各自的许可与署名。
