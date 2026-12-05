# 圣诞树 · Christmas Tree

在浏览器里装扮一棵自己的圣诞树。可以切换主题、写祝福、把相册里的照片挂上树，也可以用摄像头手势互动，或用已有照片制作节日合照。

## 本机运行

需要 [Node.js](https://nodejs.org/) 22 或更新版本和支持 WebGL 的现代浏览器。Apple 芯片的 Mac 使用同一份源码。

```bash
git clone https://github.com/smtwtfs0685/Christmas-tree.git
cd Christmas-tree
node scripts/prepare-assets.js
node server.js
```

浏览器打开 <http://127.0.0.1:5173/>。按 `Ctrl+C` 停止服务。若端口被占用，在 macOS 或 Linux 上可以用 `PORT=5174 node server.js` 更换端口。

准备脚本只在资源缺失或 SHA-256 不匹配时下载固定版本的 MediaPipe 和模型。做基础预览时可以直接执行 `node server.js`。离线包已包含这些资源，解压后在包内执行 `node server.js` 即可。如果已安装 npm，也可用 `npm start` 自动准备资源并启动，无需安装 npm 依赖。

## 照片和摄像头

- 浏览器在你主动开启摄像头时请求权限。不启用摄像头也可以欣赏圣诞树、写祝福、选照片和制作合照。
- 网页端在浏览器内处理相册照片与摄像头画面。本地服务只提供静态文件，并且只监听当前电脑。
- 题字、主题和相册数据存放在当前浏览器。清除网站数据、换浏览器或更换访问端口会用到不同的浏览器存储。

## 项目结构

| 路径 | 内容 |
| --- | --- |
| `public/` | 网页、样式、圣诞树渲染、摄像头手势、合照界面 |
| `server.js` | 无第三方依赖的本地静态服务器 |
| `scripts/` | MediaPipe 资源准备与校验 |
| `tests/` | 本地 HTTP 启动和静态资源测试 |

执行 `node --test` 运行测试。

## 来源与许可

交互参考 [Mzying022/christmas-tree](https://github.com/Mzying022/christmas-tree)。此网页版基于圣诞树 1.3.0 应用内的网页资源，适配为独立网页，使用 [MIT 许可证](LICENSE)。MediaPipe 及其模型的来源见 [第三方说明](public/hand/THIRD_PARTY.txt)。
