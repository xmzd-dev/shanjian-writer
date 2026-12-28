# 山间写作开发指南

## 本地构建

在装有 Node.js、npm 和 Python 3 的电脑上，进入含 `package.json` 的目录。开发环境使用 Node.js 24。

```sh
npm ci
npm run build
npm test
```

Windows PowerShell 若不能执行 npm.ps1，可使用 `npm.cmd ci` 和 `npm.cmd run build`。
构建生成的 `ShanjianWriter/` 目录包含全部插件文件，可直接放入 Typecho 的 `usr/plugins/`。服务端无需 Node.js 或 Python。

## 代码分工

- `ShanjianWriter/Plugin.php` 注册文章编辑页钩子，提供设置、修订和素材数据。
- `ShanjianWriter/Category.php` 处理已授权的新增分类请求。
- `ShanjianWriter/host.js` 对接 Typecho 的文章表单、附件、保存与发布。
- `prod/editor.js` 和 `prod/editor.css` 是三种布局共用的编辑器源码。源码编辑使用 CodeMirror 6，可视化编辑使用 Tiptap，预览使用 markdown-it。
- `prod/blocks.js`、`prod/highlight.js` 负责代码语言、高亮与编辑器装饰。阅读端通过 `bridge.js` 按需加载 `reader.js`。
- `build_writer.py` 用 esbuild 打包脚本、复制样式、汇总第三方许可。请编辑源文件后重新构建。

- `prod/export.js` 通过 Markdown 语法树定位图片，`prod/regression.mjs` 包含导出、语言、资源版本和配置兼容测试。
- 构建脚本将两端产物编译到空的临时目录，核对清单并生成 Assets.php。保留手写 PHP、host.js 和 bridge.js。如检测到旧文件，构建会中止，避免将它们带入新包。

## 发布前检查

1. 同步 Plugin.php 的版本、package.json 和锁文件，执行 npm ci、npm audit、npm outdated。逐项确认上游修订记录。
2. 运行 npm run build 和 npm test，检查插件目录恰好包含 10 个文件。对 PHP 文件运行 php -l。
3. 在独立 Typecho 测试站验证三种布局、分类并发、图片与 ZIP、立即保存、历史、修订、审核、定时发布、旧文章卡片和移动端代码换行。
4. 安装包只包含 ShanjianWriter 目录。核对每个文件的 SHA-256，并用源码包重新构建比较。发布前备份旧插件，部署后检查版本和读写端资源。
