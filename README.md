# Jelly Lab · 果冻实验室

[在线体验](https://marvin-season.github.io/jelly-lab/) 或双击 `index.html`，按住果冻脸颊向外拖，松手看它弹回来。回弹途中可以再抓住另一处。拖拽和音效无需联网，浏览器首次提取主体需要加载约 7.5 MB（旧版浏览器约 16 MB） 资源。

## 玩自己的图片

点击「上传图片」，也可以把图片拖到页面，或复制后按 ⌘V / Ctrl+V 粘贴。图片留在浏览器中，刷新后回到默认示例，可从历史记录中重新打开。大图会缩小到适合交互的分辨率，原文件保持不变。

- **影响范围** 决定抓住一点时周围有多大一片跟着动。调低适合捏脸，调高适合拉伸整块物体。
- **弹性** 越高，松手后晃动越久。
- **重置** 停止形变并恢复默认手感，保留当前图片。**恢复示例** 换回葡萄果冻。

## 提取角色与下载 PNG

点击「提取主体」可移除背景，棋盘格代表透明区域。切换「查看原图」和「查看主体」可对比结果。点击「下载 PNG」保存当前所选的静态图片，不含拖拽时的临时形变。已有透明 PNG 可以直接导入。抠图对轮廓清晰的单一主体效果更好，多人、发丝或相近背景可能出现误差。大图抠图上限为长边 4096 像素、总计 1200 万像素。

页面在本机通过 Web Worker 运行 [U²-Net 小型模型](https://github.com/xuebinqin/U-2-Net)（[rembg 发布的 ONNX 文件](https://github.com/danielgatis/rembg/releases/tag/v0.0.0)，[Apache 2.0](assets/U2Net-LICENSE.txt)）与 [ONNX Runtime Web 1.22.0](https://github.com/microsoft/onnxruntime/tree/v1.22.0)（[MIT](assets/ONNX-Runtime-LICENSE.txt)，[第三方声明](assets/ThirdPartyNotices.txt)）。通过文件直接打开时，抠图资源从项目的 GitHub Pages 站点加载。通过 HTTP 访问时，资源由当前站点提供。

## 把拖拽录成 GIF

点「录制 GIF」后拖动图片。首次拖动开始计时，松手回弹结束时自动弹出预览。可以趁回弹时连续拖动，也可以点「结束录制」提前结束。预览中可下载或重新录制。换图、提取主体、重置或打开历史记录会取消当前录制。

动画在浏览器中用 [gifenc 1.0.3](https://github.com/mattdesl/gifenc)（[MIT](assets/gifenc-LICENSE.md)）编码。单次最多录 6 秒，长边最多 480 像素，约每秒 20 帧，循环播放。只录图片，不录鼠标、按钮或音效。GIF 只支持全透明和不透明，半透明边缘会简化。

## 音效和历史

- 点击顶部喇叭开关抓取和松手时的音效。浏览器会记住静音选择。
- 历史记录在此浏览器的 IndexedDB 保存最近 12 张导入图片或提取结果。点击缩略图重新使用，点 × 删除单张，也可清空全部。共用电脑上用完请清空。隐私浏览或存储空间不足时可能无法保留记录。

## 在 Orca 回看本次分工

展开 Projects 中的 jelly-lab，选择同名工作区。顶部的 Jelly Lab 主会话里有分派记录和最终检查结果，另外两个标签保留了各自的执行过程。

```text
Jelly Lab 协调者  ── 约定 createJelly(canvas) 接口
   ├─ A · 局部形变与弹性回弹引擎    jelly.js
   └─ B · 界面与本地图片交互        index.html / style.css / app.js
         ↓ 两边分别向协调者汇报
   协调者检查脚本加载、坐标缩放、换图与重置
```

两位 Codex 在同一文件夹并行处理不同文件。示例由外部 Codex 在 `demo.js` 中用 Canvas 绘制。引擎通过网格变形和阻尼弹簧模拟拖拽，优先通过 WebGL 绘制，无法使用时回退到 Canvas 像素处理。
