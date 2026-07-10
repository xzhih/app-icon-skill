![App Icon Gen 海报](assets/app-icon-skill-poster-zh.png)

# App Icon Skill

[English](README.md) | **简体中文**

一个用于设计、生成、打包、修复和验证全平台 App Icon 的 Codex skill 集合，支持需求说明、品牌素材、参考图、SVG、已有 icon 和生成概念图。

这个仓库目前包含 `app-icon-gen`，它是一套以验证为核心的流程，可以把 icon 想法或源素材转成可复用的 app icon package；也包含 `app-icon-template-creator`，用于把参考 icon 沉淀成可复用的 `app-icon-gen` 风格模板。

## 包含的 Skills

### app-icon-gen

从以下输入创建、修复、打包和验证 App Icon：

- 产品需求说明和视觉方向
- 品牌标记、logo、SVG 和文字素材
- 参考图、截图或已有 app icon
- 选中的生成概念图
- 可选的 Apple Icon Composer `.icon` 包

### app-icon-template-creator

根据用户提供的参考 icon 创建可复用的 `app-icon-gen` 风格模板。它会先分析参考图的设计语言，再用当前可用的栅格图片生成 skill 复刻风格，之后用多个不同 app 概念测试模板是否稳定，最后输出带转换规则的候选语义 prompt 模板。

## 安装

```bash
npx skills@latest add xzhih/app-icon-skill --skill app-icon-gen
npx skills@latest add xzhih/app-icon-skill --skill app-icon-template-creator
```

`app-icon-template-creator` 同时依赖 `app-icon-gen` 和可用的栅格图片生成 skill。创建模板时请安装仓库中的两个 skills。

## 快速开始

把需求说明、源文件或已有 package 交给 Codex，并指定使用这个 skill：

```text
使用 $app-icon-gen 为一个名为 Ledgerly 的记账 app 创建 app icon package。风格要冷静、可信，使用简单的几何标记。

使用 $app-icon-gen 把这个 SVG logo 转成经过验证的 app icon package：/path/to/logo.svg

使用 $app-icon-gen 修复并验证这个已有 Icon Composer package：/path/to/MyIcon.icon

使用 $app-icon-template-creator 把这张参考 icon 沉淀成可复用模板。先通过复刻证明风格分析正确，再用三个不同 app 概念测试模板稳定性。
```

## 适用场景

- 把产品需求说明转成完整的 app icon package
- 将品牌素材、SVG logo 或参考图转换为 icon-ready source
- 先生成概念图，再重建为干净的分层素材，并保留来源证据
- 从参考 icon 中提取可复用风格模板，并通过复刻和迁移测试确认稳定性
- 生成圆角预览图和无圆角 app/source 资产
- 为 Apple Icon Composer 工作流打包分层素材
- 使用 side-by-side、overlay 和 diff 报告对比参考图
- 修复视觉、几何、材质或 package 检查失败的 icon

## 可提供的输入

你可以提供完整信息，也可以只提供一部分：

- App 名称、平台、分类和目标用户
- 视觉风格、品牌色和需要避免的方向
- Logo、SVG、截图、已有 icon 或参考图
- 生成概念图或选中的候选图
- 已有 `.icon` 包或 app icon 文件夹

`app-icon-gen` 会先为用户指定的平台生成通用分层 SVG/PNG icon 源产物。iOS、iPadOS、macOS 和 watchOS 可按需启用 Apple Icon Composer 适配器。Android、Windows、Web、tvOS 或 visionOS 的原生包必须在已有专用适配器时才可宣称交付。

## 产出内容

- 圆角预览 SVG/PNG
- 无圆角 app/source SVG/PNG
- 适用时保留 `.origin.png` 或 `.origin.svg` 来源证据
- 分层 SVG/PNG 素材
- 可选的 Apple Icon Composer `.icon` 包
- macOS 且 Icon Composer 可用时可选导出 Apple 渲染 PNG
- 验证报告、side-by-side 对比图、overlay 和 diff

## 以验证为核心的流程

`app-icon-gen` 不只是生成一张图。它会保留来源证据，区分预览资产和 app/source 资产，生成分层 package，并输出验证报告，方便检查、修复和复用。

当 icon 需要贴近参考图、保留品牌标记，或需要干净的 source layers 而不是一张扁平图片时，这套流程会特别有用。

验证路径会贯穿整个 package 流程：

- 将选中的源素材或生成概念图保留为根目录来源证据
- 分别生成圆角预览资产和无圆角 app/source 资产
- 按从底到顶的视觉顺序保留可编辑 layers
- 将通用源资产作为主交付；仅在请求 Apple 输出时构建 Icon Composer `.icon` 包
- 运行 package verification，并在 `tmp/reports/` 中记录结构化报告
- 存在参考图时，生成 side-by-side、overlay 和 diff 证据
- 在接受结果前检查几何、材质警告、PNG layer hygiene 和局部视觉偏差
- 通过修改 spec 后重新生成来修复问题，而不是手动 patch 生成产物

这样生成的 icon package 更容易审查、复用和继续打磨。一次完成的运行不仅会留下视觉资产，也会留下判断它为什么可用的证据。

## 当前模板

`app-icon-gen` 内置了一组用于无参考图 icon 创建的语义图片 prompt 模板。每个模板都是一个风格家族，包含可变化方向和转换约束，不是固定的 icon 配方。

| 预览 | 模板 | 适合场景 |
| --- | --- | --- |
| <img src="assets/templates-gallery/black-stage-mark-signal-vault-02__SignalVaultStack.png" width="96" alt="black-stage-mark 模板预览"> | `black-stage-mark` | 高级感安全、开发者工具和高对比几何标记 |
| <img src="assets/templates-gallery/black-stage-continuous-loop-loopvault-02__LoopVaultBlue.png" width="96" alt="black-stage-continuous-loop 模板预览"> | `black-stage-continuous-loop` | 工具、健身、交接、会员和连续 loop 符号 |
| <img src="assets/templates-gallery/connected-flow-flat-silver-compact-02__RelayFlowBranch.png" width="96" alt="connected-flow-silver 模板预览"> | `connected-flow-silver` | 自动化、同步、工作流和紧凑连接拓扑 |
| <img src="assets/templates-gallery/blue-field-cutout-badge-01__RouteGuard.png" width="96" alt="blue-field-cutout-badge 模板预览"> | `blue-field-cutout-badge` | 高饱和色底、白色 badge 和同色切割手势的工具、路线、安全和效率类 icon |
| <img src="assets/templates-gallery/silver-field-black-mask-catmask-02__CatMaskTwin.png" width="96" alt="silver-field-black-mask 模板预览"> | `silver-field-black-mask` | 伴侣、专注、隐私、身份和抽象 mask icon |
| <img src="assets/templates-gallery/single-hue-gradient-outlined-mascot-charmbyte-01__CharmByteGhost.png" width="96" alt="single-hue-gradient-outlined-mascot 模板预览"> | `single-hue-gradient-outlined-mascot` | 俏皮 mascot、头像、自定义和消费类 icon |
| <img src="assets/templates-gallery/single-hue-gradient-soft-white-symbol-emberlite-02__EmberLiteDrop.png" width="96" alt="single-hue-gradient-soft-white-symbol 模板预览"> | `single-hue-gradient-soft-white-symbol` | 温暖、干净、友好、轻量的消费类 icon |
| <img src="assets/templates-gallery/outlined-friendly-action-mark-01__LeafCue.png" width="96" alt="outlined-friendly-action-mark 模板预览"> | `outlined-friendly-action-mark` | 暖色底、粗黑描边和动态短线的提醒、植物、媒体和轻工具类 icon |
| <img src="assets/templates-gallery/single-hue-gradient-cropped-silhouette-nighthop-02__NightHopWing.png" width="96" alt="single-hue-gradient-cropped-silhouette 模板预览"> | `single-hue-gradient-cropped-silhouette` | 大胆、高级、神秘或夜间主题剪影 |
| <img src="assets/templates-gallery/dark-gradient-pale-orbit-cluster-quietseed-02__QuietSeedPlum.png" width="96" alt="dark-gradient-pale-orbit-cluster 模板预览"> | `dark-gradient-pale-orbit-cluster` | 健康、植物护理、睡眠、专注和周期型工具 |
| <img src="assets/templates-gallery/kinetic-pop-tempostride-ribbon-01__TempoStrideRunner.png" width="96" alt="kinetic-pop 模板预览"> | `kinetic-pop` | 健身、移动、活动和快速行动类产品 |
| <img src="assets/templates-gallery/organic-blob-fusemap-02__FuseMapKnot.png" width="96" alt="organic-blob-mark 模板预览"> | `organic-blob-mark` | 浅色底上的干净有机形状身份标记 |
| <img src="assets/templates-gallery/souvenir-decal-stickers-02__SouvenirTravelStickers.png" width="96" alt="souvenir-decal-stickers 模板预览"> | `souvenir-decal-stickers` | 收藏、咖啡、音乐、创作、记忆和本地生活 app |
| <img src="assets/templates-gallery/glass-ribbon-filterwave-01__FilterWaveFan.png" width="96" alt="flat-color-rounded-pane-cluster 模板预览"> | `flat-color-rounded-pane-cluster` | 相机、视频、音乐和创意工具的分离色块 icon |

## 仓库结构

- `skills/app-icon-gen/` - 当前的 app icon 生成 skill
- `skills/app-icon-gen/scripts/` - 本地 authoring、打包和验证脚本
- `skills/app-icon-gen/references/` - 不同路线的设计、修复和验证指南
- `skills/app-icon-gen/examples/` - 语义 prompt 和 package 示例
- `assets/` - 项目海报、模板图库预览和示例生成 icon 资产

## 示例

- 语义图片 prompt 示例：`skills/app-icon-gen/examples/semantic-image-prompts/`
- 示例生成 icon package 资产：`assets/icon/`
