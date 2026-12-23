# 0.4.8 — DSH 0.4 适配与渲染读回优化

- **适配 DSH 0.4.0-alpha.1**：核对并实测新版主题、侧栏和设置表面。补齐 0.4 新增的卡片底/悬停、40px 卡片图标底、文档预览、macOS 侧栏 wash/tint 与玻璃按钮 token；移除 0.4 已删除的旧 token 覆盖。加载占位 `--dsw-alias-bg-skeleton` 刻意保留原生低透明度，不纳入玻璃层。
- **声明支持范围**：`engines.dsh` 为 `^0.4.0-alpha.1`，依赖与文档同步到 0.4.x；不再声明兼容 0.2/0.3。旧版 DSH 0.2.2 的兼容核对记录保留在 `docs/COMPATIBILITY.md`，仅作历史记录。
- **自动循环结束探测改为异步 PBO + fence**：探测仍每 0.5 秒把渲染帧降到 16×16，但不再在渲染 worker 的帧回调里同步 `readPixels` 等待 GPU，只在之后的帧非阻塞检查 fence，再用 `getBufferSubData` 收集样本。帧时间戳使用采样时刻，原有 motion≥3、time≥8、稳定 5 秒、`duration=stableSince+0.5` 的判定与重播延迟不变；resize、鼠标按下、换作品/参数会丢弃在途样本。PBO/readPixels/fence/flush 失败、超时返回异常或 `getBufferSubData` GL 错误时当帧安全退回同步探测，之后保持同步路径，不把坏 PBO 当作稳定帧。
- **冷启动初始化合并为 single-flight**：并发 `sendInit` 与同一内置作品的读取共享一趟 Promise，不再因 load/自愈检查重叠而重复下载、解析同一份 manifest/GLSL。ready、iframe 重载、切作品、禁用重建和编译错误后都会清掉本轮缓存；3 秒等待重试、900 ms 失败重试、旧请求丢弃与不长期缓存开发文件的语义保留。

## 性能实测（Intel Arc iGPU / ANGLE D3D11，1280×720，真实 WebGL2 worker）

- 自动探测不再有同步 16×16 `readPixels`：aurora 60fps 的探测回调从 3.1–4.2 ms 降到 0.8–1.5 ms，平均 59.48 → 59.97 fps，最大 draw gap 25.2 → 17.0 ms（回到关闭自动探测时的基线）；seascape 的读回等待从约 11.4 ms 降到异步收集 0.7–1.4 ms。
- `风中的树` 在 Arc 720p 本来就 GPU 饱和：改动前每 0.5 秒的同步读回造成约 198–206 ms 卡顿（5 秒 9 次），改动后探测回调 1.2–2.1 ms、最大 draw gap 70.2 ms；不再声称平均 fps 提升，GPU 饱和仍存在。
- 冷启动请求：默认 aurora 的 manifest 从 4 次降到 2 次（client + 面板各一次）、aurora.glsl 从 3 次降到 1 次；take-on-me 的 manifest 从 5 次降到 2 次，a/common/image/sound 四个源文件各从 4 次降到 1 次，省约 0.72 MB 冗余读取。
- 明确未纳入本轮：音频块仍有同步 `readPixels`（有声时实测是更大稳态热点，需单独设计异步/预取以保持音画与结束检测语义）；未知时长的静音音频仍会合成；144 Hz 下的整数帧率阈值跳帧属于设备相关调度，需真机高刷验证后单独处理。

## 验证

- `npm test`：420/420 包/许可/工作流检查、语法、TypeScript 7 类型检查、Host 路由与项目格式。
- `test:core`：原有自动淡出/clamp 重播、静态/持续动画、音频时长探测全通过；新增 5 项异步 PBO 回归（真实 worker + WebGL2 spy：TIMEOUT_EXPIRED 不读 PBO、成功 fence 才收集；resize/鼠标/切预设丢弃在途样本；读取后 GL 错误、发起时 GL 错误和 fence 返回 null 均安全同步回退）。
- `test:playback`、`test:startup`、`test:singleflight`、`test:transparency` 及发布工作流的完整 18 套件浏览器矩阵。
- 真机/自动化的浏览器测试均使用临时 DSH_HOME，不修改用户配置。升级后建议完全退出并重新启动 DSH；现有背景库与每作品设置保持兼容，无需迁移。
