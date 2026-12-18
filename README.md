<p align="center">
  <picture>
    <source media="(max-width: 600px)" srcset="docs/images/banner-mobile.svg">
    <img src="docs/images/banner.svg" alt="DSH Suzu Memory：让 DeepSeek Harness 的会话，记得你们聊过的事。" width="1120">
  </picture>
</p>

<p align="center">
  <a href="#记忆效果"><img src="https://img.shields.io/badge/LoCoMo-92.53%25-9365cb?style=for-the-badge" alt="LoCoMo 勘误版准确率 92.53%"></a>
  <a href="#记忆效果"><img src="https://img.shields.io/badge/%E5%A4%A7%E8%82%A5%E9%B1%BC_v1-96.50%25-b07fd8?style=for-the-badge" alt="大肥鱼 v1 准确率 96.50%"></a>
  <a href="https://github.com/eryucheng/dsh-suzu-memory/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/eryucheng/dsh-suzu-memory/ci.yml?branch=main&amp;style=for-the-badge&amp;label=CI&amp;logo=github" alt="CI 构建状态"></a>
  <a href="https://github.com/eryucheng/dsh-suzu-memory/releases/latest"><img src="https://img.shields.io/badge/release-v2.1.0-9365cb?style=for-the-badge" alt="版本 2.1.0"></a>
  <a href="https://github.com/deepseek-ai/deepseek-harness"><img src="https://img.shields.io/badge/DSH-0.3.0--rc.1-4d6bfe?style=for-the-badge" alt="适配 DSH 0.3.0-rc.1"></a>
  <a href="package.json"><img src="https://img.shields.io/badge/Node.js-24.22.3_%7C_26.13.1%2B-5fa04e?style=for-the-badge&amp;logo=nodedotjs&amp;logoColor=white" alt="Node.js ^24.22.3 或 >=26.13.1"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-Apache_2.0-777bc4?style=for-the-badge" alt="Apache License 2.0"></a>
</p>

<p align="center">
  <a href="#记忆效果"><b>记忆效果</b></a> ·
  <a href="#快速开始"><b>快速开始</b></a> ·
  <a href="#工作原理"><b>工作原理</b></a> ·
  <a href="#核心记忆能力"><b>核心能力</b></a> ·
  <a href="#使用指南"><b>使用指南</b></a> ·
  <a href="#数据隐私与升级兼容"><b>数据与兼容</b></a> ·
  <a href="#高级配置"><b>高级配置</b></a> ·
  <a href="#开发评测与打包"><b>开发与评测</b></a>
</p>

<br>

长对话经过几轮压缩，早先聊过的细节往往只剩几行摘要。**DSH Suzu Memory** 是 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) 的长期记忆插件，内置 [Suzu Memory](https://github.com/eryucheng/suzu-memory) 引擎：对话原话先存进本地 SQLite，后台分批整理成经历与 **十二维人物心智状态**，模型需要回想时自主调用 `suzu_memory_search` 按需召回，每条记忆都能追溯到当时的原话。

插件还可以按会话接管人设与压缩摘要的写法，并自动分段压缩长历史——让摘要只负责接住当前话题，被压掉的细节安心交给长期记忆。

<table>
<tr>
<td width="50%" valign="top">

**按会话独立开启，默认关闭**<br>
每个会话默认关闭，手动勾选后才采集和整理。各会话拥有独立的本地 SQLite 记忆库、人设和压缩设置；分支会话从自身日志区间建库，不读取父会话的记忆库。

</td>
<td width="50%" valign="top">

**12 维人物建模，「1 + 3」状态分析**<br>
不把人压成扁平事实清单，而是按身份、偏好、关系、习惯、目标等十二个维度组织认识；一条通用通道加身份、偏好、关系三条专线分析，程序校验后才写入，原话出处与正反证据全程可查。

</td>
</tr>
<tr>
<td valign="top">

**按需检索，不占上下文**<br>
模型通过 `suzu_memory_search` 自己决定何时回想，支持日期区间、相对周期、人物编号（`P1`）与记忆锚点（`m1`）续查。每次默认最多返回 5 条、上限 24,000 字符，聊再久注入也不会跟着膨胀。

</td>
<td valign="top">

**接管聊天压缩，长对话也压得动**<br>
内置面向聊天的压缩模板，并默认启用按模型上下文自动拆分的并发分段压缩；被压掉的细节由长期记忆保存，压缩摘要只需承接眼前话题。

</td>
</tr>
<tr>
<td valign="top">

**3D 记忆图谱与审核台**<br>
在独立本机工作台中以三维脑轮廓浏览记忆与关联，点开周围星点直达原话；审核台支持证据核对、人工复核、当日额度监控、备份与彻底清理。

</td>
<td valign="top">

**装上即用，费用与隐私可控**<br>
安装包自带完整 Memory 核心，无需额外部署服务，默认沿用会话模型，Embedding 可选。提供随时、仅波谷、手动三种整理模式和每日调用上限，所有数据留在本地。

</td>
</tr>
</table>

## 记忆效果

内置 Suzu Memory 引擎在中英文长对话两项基准上的实测成绩如下：

| 基准 | 评测范围 | 答对 / 总题数 | 准确率 |
| --- | --- | ---: | ---: |
| [LoCoMo（勘误版）](https://github.com/eryucheng/suzu-memory/blob/main/benchmarks/locomo/README.md) | 10 组英文长对话，类别 1–4 | 1,425 / 1,540 | **92.53%** |
| [大肥鱼 v1](https://github.com/Ornn8/chat-memory-benchmark)（`natural-timegrid-20261101-v2`） | 6 个人设中文长对话 | 689 / 714 | **96.50%** |

- **LoCoMo（勘误版）分类准确率**：单跳 **96.20%**（809 / 841）、时间 **94.70%**（304 / 321）、多跳 **85.46%**（241 / 282）、开放域 **73.96%**（71 / 96）。模型使用 `deepseek-v4-flash`（关闭思考，温度 0）通过 `suzu_memory_search` 按需检索作答，类别 5 不计分。
- **大肥鱼 v1 逐人设成绩**：

| 人设 | P01 | P12 | P14 | P16 | P17 | P20 | **合计** |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 答对 / 总题数 | 86 / 88 | 75 / 79 | 78 / 82 | 117 / 123 | 166 / 172 | 167 / 170 | **689 / 714** |
| 准确率 | 97.73% | 94.94% | 95.12% | 95.12% | 96.51% | 98.24% | **96.50%** |

<details>
<summary><b>为什么按需检索适合长对话？查看 LoCoMo 原题三组对照（2026-11-01 发布报告）</b></summary>

<br>

在 [LoCoMo](https://github.com/snap-research/locomo) 10 组英文长对话、1,540 道问答题（类别 1–4）上，同一作答模型（`deepseek-v4-flash`）、提示词和裁判比较了三种做法：无历史、按需检索 Suzu Memory，以及直接阅读完整对话。

<p align="center">
  <picture>
    <source media="(max-width: 600px)" srcset="docs/images/locomo-overview-mobile.svg">
    <img src="docs/images/locomo-overview.svg" alt="LoCoMo 对照评测：无历史 0.39%，Suzu Memory 89.87%（每题累计 4,375 token），完整对话 93.51%（每题 21,490 token，随对话增长）。Suzu Memory 达到完整对话准确率的 96.1%，各组对话的每题输入保持在 4,033–4,664 token，时间类问题高于完整对话 0.93 个百分点。" width="1120">
  </picture>
</p>

**记忆注入的量不随对话变长。** LoCoMo 中对话长度翻了一倍，完整对话的每题输入从约 1.3 万涨到 2.5 万 token（相关系数 0.99），而按需检索组一直稳定在 4,033–4,664 token（相关系数 0.09）。在 DSH 中会话越聊越长，压缩不可避免会丢掉早期细节，按需检索可以用固定的少量输入把它们找回来。

<p align="center">
  <picture>
    <source media="(max-width: 600px)" srcset="docs/images/locomo-input-mobile.svg">
    <img src="docs/images/locomo-input.svg" alt="作答输入与对话长度：10 组对话从 52,707 到 106,835 字符。完整对话组每题输入从 12,990 增至 24,533 token，与长度的相关系数为 0.99；Suzu Memory 每题输入保持在 4,033–4,664 token，相关系数为 0.09。" width="1120">
  </picture>
</p>

完整的模型参数、提示词、逐题结果与离线复核脚本见[上游 2026-11-01 评测报告](https://github.com/eryucheng/suzu-memory/blob/main/benchmarks/locomo/2026-11-01/README.md)。

</details>

## 快速开始

### 兼容性

| 项目 | 版本要求 |
| --- | --- |
| 插件版本 | `2.1.0` |
| DeepSeek Harness | `0.3.0-rc.1`（使用新版会话存储与工具注册表，不兼容 0.2.x） |
| Node.js | `^24.22.3` 或 `>=26.13.1`（桌面版使用 DSH 自带运行时，无需另装） |

### 安装与开启

1. 从 [Releases](https://github.com/eryucheng/dsh-suzu-memory/releases/latest) 下载 `dsh-suzu-memory-2.1.0.tgz`，**保持 `.tgz` 格式，不要解压**。
2. 打开 DSH 的「插件」页面，选择「添加插件 → 安装第三方插件」。
3. 在「包名或地址」中填入安装包的**绝对路径**（不加引号），例如：
   ```text
   D:/Downloads/dsh-suzu-memory-2.1.0.tgz
   ```
   也可以直接填写 npm 包名 `dsh-suzu-memory`，或 Release 页中 `.tgz` 的下载链接。安装包已打包 Memory 核心；请不要填写 Git 仓库地址，直接从 Git 安装会因无法解析内部依赖而失败。
4. 完成安装并确认 `dsh-suzu-memory` 已启用；若 DSH 提示重启，重启一次即可。
5. 打开「设置 → Suzu Memory」，在顶部选择需要使用记忆的会话，勾选「启用此会话的 Suzu Memory」。**每个会话默认关闭，需要分别手动开启。**
6. 确认该会话已选择聊天模型。开启后会补录该会话已有的聊天，并按当前整理模式处理；其他未开启的会话不会自动整理。

> [!NOTE]
> **记忆整理会调用模型并产生费用。** 为已有大量聊天记录的旧会话开启记忆后，历史对话也会进入整理范围。建议先选「手动整理」或「仅波谷整理」，也可在「运行与费用」中设置每日调用上限，避免在未确认费用前批量开启大量旧会话。

<details>
<summary><b>Web 部署与命令行安装</b></summary>

<br>

Web 部署时，填写的安装包路径必须是 **DSH 服务所在机器**上的文件路径。也可以用命令行安装到 Web profile：

```powershell
dsh plugin --profile web add "D:/Downloads/dsh-suzu-memory-2.1.0.tgz"
```

桌面版建议通过插件页面安装。如需用命令行管理桌面版插件，请使用桌面版安装目录下 `resources/runtime/cli/bin/` 自带的 `dsh`（Windows 上是 `dsh.cmd`），用法见 [DSH 桌面版命令行说明](https://github.com/deepseek-ai/deepseek-harness/blob/bb6cdc38265d7e445b9ae6e18ff025cc918a9b87/apps/desktop/README.md#bundled-command-runtime)。通过 npm 全局安装的 `dsh` 无法管理桌面版 profile。

</details>

## 工作原理

<p align="center">
  <img src="docs/images/workflow.svg" alt="工作原理：原文提交时暂存，内容足量后分批整理，压缩时处理尾批。DSH 压缩只把旧消息换成摘要，原话仍在记忆库中；模型需要时通过 suzu_memory_search 检索相关记忆。" width="1120">
</p>

在开启记忆的会话里，每条消息提交时原话就已经进入本地记忆库；DSH 压缩只会缩短眼前的上下文窗口，记忆库里一条都不会少。压缩摘要和长期记忆各司其职：

|  | 压缩摘要 | 长期记忆 |
| --- | --- | --- |
| **负责** | 让眼前的对话自然接得上 | 保存经历、人物心智状态与原话证据 |
| **何时产生** | 上下文过长时，由 DSH 触发 | 内容足量后分批后台整理，压缩时处理尾批，也可手动触发 |
| **保留什么** | 当前话题、约定、未完成事项 | 事件、12 维人物认识、关系与逐字原话出处 |
| **如何使用** | 直接保留在对话上下文中 | 模型按需调用 `suzu_memory_search`，可按 `m1`/`P1` 续查 |
| **插件负责** | 按会话替换压缩模板并分段摘要（可选） | 原话收录、后台整理、状态演化与多路检索 |

内置的「聊天模板」就是按这个分工设计的：摘要只承接当前交流，不堆砌无关旧记忆。

### 采集与分批整理时机

- **即时落盘，不调模型**：已开启记忆的会话在每条消息提交时将原话写入本地待处理记录。首次开启旧会话时，会从 DSH 会话日志中补录尚未采集的原话；已有压缩摘要不会再次收录。
- **攒够分批，附带前后文**：每个完整回复结束后检查累计量，默认正文达到约 **12,000 字符** 或 **100 条** 完整消息后，等待后续一轮作为上下文参考，再在后台分批整理。前后参考轮用于理解语境，不会重复归档为核心证据。
- **压缩时后台收尾**：允许自动整理时，DSH 触发压缩或替换上下文会顺带在后台处理剩余内容（波谷模式则延后到允许时段）。压缩本身不等待记忆抽取结束。
- **完整回复优先，不静默截断**：批次优先按完整回复边界切分；单条超过正文目标但放得进单次请求上限（默认 64,000 字符）时单独处理；超过整次请求上限的超长消息保留原文，交给审核台处理。关闭会话或重启后，未完成的进度与积压都会自动保留并恢复。

## 核心记忆能力

记忆的抽取、状态分析、结构巩固和检索全部由内置的 [Suzu Memory](https://github.com/eryucheng/suzu-memory) 引擎完成（源码位于 [`vendor/suzu-memory/`](vendor/suzu-memory/)，固定提交记录在 [UPSTREAM.json](UPSTREAM.json)）。你在 DSH 会话里可以直接感知到这些能力：

### 12 维人物心智建模与「1 + 3」状态分析

相比只存零散事实清单的记忆方案，Suzu Memory 把“这个人是怎样的人”拆成 **十二个维度**，并采用 **「1 + 3」通道架构**（一条通用通道 + 三条专线）进行结构化状态分析：

| 通道 | 覆盖维度 | 在 DSH 对话中的体验 |
| --- | --- | --- |
| **身份专线** | 身份与生平（`identity`） | 区分单值、多值与有序身份事实；密钥、凭据等受保护信息只记为“受保护”，不落明文 |
| **偏好专线** | 喜好与厌恶（`preference`） | 区分亲口明确表态与日常行为推断；行为倾向需跨情境、跨日期累积足够独立证据才升格为稳定偏好 |
| **关系专线** | 关系、角色与边界（`relationship`） | 有方向地记录称呼、信任、边界、期待与亲近度，并严格校验人物同一性指认 |
| **通用通道（9 维）** | 观念（`belief`）、习惯（`habit`）、气质（`disposition`）、价值（`value`）、目标（`goal`）、能力（`capability`）、情绪联结（`affective_association`）、自我认识（`self_concept`）、现实条件（`condition`） | 同一套骨架统一判定出处、时间有效性、主体归属及与旧认识的关系（补充、纠正、缩小范围或取代） |

- **模型判断，程序裁决**：模型只输出结构化判断，不直接改写记忆库。程序校验 Schema、主体归属与原话绑定后才提交状态动作。
- **认识会变，历史留着**：新证据可以补充、纠正或取代旧认识，原有状态历史与支持、反对证据全部保留；出现不相容断言且缺乏明确更替依据时记为争议，不悄悄覆盖。

### 多路检索、时间理解与原话溯源

<p align="center">
  <picture>
    <source media="(max-width: 600px)" srcset="docs/images/retrieval-mobile.svg">
    <img src="docs/images/retrieval.svg" alt="Suzu Memory 多路检索示意：组合词法、BM25、实体和可选向量线索，经过门控、融合及关系与证据展开，按意图和预算返回有界上下文。" width="960">
  </picture>
  <br>
  <sub>图源：<a href="https://github.com/eryucheng/suzu-memory">Suzu Memory</a></sub>
</p>

- **每条记忆都能指回原话**：保留原话文本、发言者与时间，召回结果和图谱节点都可以直接追溯到当时那句话。
- **四路召回，不配向量也完整可用**：组合词法、BM25 全文、实体匹配与可选的向量语义检索，按意图沿关联展开事件上下文与正反证据。
- **听得懂时间，支持精确与相对查询**：解析“前几天”“两周前”“last time”等中英文表达并按精度调整排序，日期对不上的相关记忆不会被误杀。提供给模型的 `suzu_memory_search` 工具同时支持精确日期/区间（`date`，如 `2023-05..2023-07`）、相对周期偏移（`offset`，如 `-1day`、`0week`、`-1month`）、最新/近期排序（`order: latest | recent`），以及按人物编号（`personRefs: ["P1"]`）和记忆锚点（`anchors: ["m1"]`）继续追查。

<details>
<summary><b>延伸阅读：上游引擎原理文档</b></summary>

<br>

| 主题 | 说明 |
| --- | --- |
| [记忆评测](https://github.com/eryucheng/suzu-memory#记忆评测) | LoCoMo、大肥鱼 v1 评测口径与历史报告 |
| [工作方式](https://github.com/eryucheng/suzu-memory#工作方式) | 原话记录、后台整理与按需召回流水线 |
| [人物心智建模](https://github.com/eryucheng/suzu-memory#人物心智建模) | 十二个维度、「1 + 3」状态分析与偏好升格门槛 |
| [多路检索与证据展开](https://github.com/eryucheng/suzu-memory#多路检索与证据展开) | `suzu_memory_search` 背后的多路召回与预筛机制 |
| [听得懂时间](https://github.com/eryucheng/suzu-memory#听得懂时间) | 中英文时间表达解析与排序窗口 |
| [状态演化与来源追溯](https://github.com/eryucheng/suzu-memory#状态演化与来源追溯) | 状态更新历史、事件接续与正反证据绑定 |
| [数据库迁移与兼容性](https://github.com/eryucheng/suzu-memory#数据库迁移与兼容性) | SQLite v51 基线与 v52–v76 增量迁移策略 |

</details>

## 使用指南

所有常用选项都在 DSH 的「设置 → Suzu Memory」中，界面会跟随 DSH 语言自动显示中文或英文。页面顶部的「会话」下拉框默认选中当前聊天，也可切换到其他已有会话。

<p align="center">
  <img src="docs/images/settings.png" alt="DSH 设置中的 Suzu Memory 页面：选择会话、管理记忆、设置人设与压缩提示词" width="600">
</p>

| 设置项 | 作用范围 |
| --- | --- |
| 会话记忆开关、状态刷新、立即整理、打开图谱与审核台 | 顶部选中的会话 |
| 会话人设、压缩提示词 | 顶部选中的会话 |
| 运行与费用（总开关、自动整理模式与波谷时段、每日上限、分段压缩） | 当前 DSH profile 下的所有会话 |
| Embedding 向量模型配置 | 当前 DSH profile 下的所有会话（各会话记忆数据仍分开保存） |

### 会话记忆开关

- **默认关闭**：仅安装插件、打开聊天或进入设置页，不会为关闭的会话采集对话、调用模型或注册检索工具。
- **立即保存与持久化**：勾选「启用此会话的 Suzu Memory」即刻生效，重启 DSH 无需重新勾选。
- **随时暂停不丢数据**：取消勾选会停止该会话的采集、召回、后台整理与提示词替换；已有记忆仍可在图谱与审核台中查看、复核和备份，重新开启后会接着同步未采集的聊天。

### 记忆图谱与审核台

点击「打开记忆图谱与审核台」会启动并打开独立的本机工作台网页，顶部「查看会话」可切换不同会话（包括已在 DSH 列表中删除、但仍保留数据的历史会话）而不触发采集或模型整理，旁侧页签在「记忆图谱」与「审核台」之间切换：

- **记忆图谱**：以三维脑轮廓展示**人物、经历、状态、事件**四类节点与真实连线。支持拖动旋转、滚轮缩放、双击回到全景、关键词查找与聚焦；选中节点后高亮直接关联，周围星点即为原话来源，点击可直达对应原话；支持「刷新图谱」和「暂停动态」。
- **审核台**：审核默认是事后核对而非拦截门禁。在这里可以核查原话证据、人工复核待确认项、查看处理状态与当日已用模型调用次数、创建备份，或彻底清理某会话的记忆数据。
- **本机访问隔离**：工作台仅绑定 `127.0.0.1` 随机端口并校验 Host 与 Origin，链接附带临时访问凭证，所有记忆数据接口均需鉴权。重启插件后，从 DSH 重新打开即可。

查看记忆状态或使用以下斜杠命令时，会按需启动本机工作台服务：

```text
/suzu-memory-status      查看当前会话的记忆状态与工作台地址
/suzu-memory-maintain    立即整理当前会话的记忆
```

### 运行、波谷时段与费用控制

- **插件总开关**：控制整个插件的运行。开启总开关不会替你打开单个会话的开关；关闭总开关会暂停所有会话的采集、召回、后台整理和提示词替换，已有数据仍可查看与备份。
- **自动整理模式**（对已开启记忆的会话生效）：

| 模式 | 行为 |
| --- | --- |
| **随时整理**（默认） | 累计内容达到批次门槛后后台整理，压缩时处理尾批 |
| **仅波谷整理** | 非允许时段仅在本地保存对话，进入波谷时段后自动处理积压 |
| **手动整理** | 对话照常保存在本地，仅在点击「立即整理」或执行 `/suzu-memory-maintain` 时调用模型 |

- **波谷时段**：默认按北京时间设置——工作日 `00:00–09:00`、`12:00–14:00`、`18:00–24:00`，周末全天，默认避开 [DeepSeek 公布的工作日高峰时段](https://api-docs.deepseek.com/quick_start/pricing/)（节假日仍按周内规则）。可自定义时区、每日时段与周末开关，支持 `22:00-08:00` 跨午夜写法。**「立即整理」不受波谷时段限制，按即时价格计费**；聊天、记忆检索和 DSH 压缩也始终按需执行。
- **每日记忆模型调用上限**：默认 `0` 表示不限。当前 profile 下所有会话共用此额度，记忆分析、向量调用与失败调用均计入，重启不重置；达到上限后暂停发起新调用并保留待处理原文，按记忆时区跨日自动恢复。DSH 自身的聊天与压缩不计入。工作台顶部会实时显示当日已用次数。

### 会话人设与压缩提示词

- **会话人设**：可在「沿用 DSH 人设」（默认）与「使用本会话人设」之间切换，保存后从下一次模型请求生效。插件只替换 DSH 原生人设槽位，其他系统提示词保持不变；若会话预设提供了完整系统提示词，仍以该完整提示词优先。设置页可展开查看当前 DSH 原生人设与完整系统提示词，方便基于原文微调。
- **压缩提示词**：支持「沿用 DSH 原模板」（默认）、「聊天模板」和「自定义」。页面会展示本会话的原始压缩模板以便对照（尚未压缩过时显示带版本标记的官方 `0.3.0-rc.1` 参考模板，压缩过之后显示本会话实际模板）。
- **自动分段压缩**（默认开启）：当待压缩历史超过压缩模型可用容量时（按 DSH token 估算，扣除系统提示词、压缩指令、输出额度并预留 10% 余量），插件会自动拆分并并发摘要（默认并发 3，可调 1–8），再按原顺序合并。估算放得进单次请求时仍沿用原请求；也可在「运行与费用」中手动指定每段原文字符上限（不小于 4,000，留空为自动）或关闭分段。若模型未提供 `contextWindow`，请配置模型容量或填写字符上限。同次压缩若触发服务商上下文超限，只会继续拆小失败分段并保留已完成结果；其他错误或输出不完整会中止请求并保留原上下文。

<details>
<summary><b>查看内置的聊天压缩模板</b></summary>

<br>

```text
将上方对话整理为可供继续交流的简洁摘要，使用对话的主要语言。
保留以下仍然相关的内容：
- 正在讨论的话题、最近发生的事情，以及对话推进到哪里。
- 双方明确表达的态度、感受、偏好、称呼与关系变化；区分原话、事实与推测。
- 已经达成的约定、用户的要求和纠正、尚未回答的问题及未完成的事项。
- 继续当前交流所必需的细节；涉及工作时保留必要的路径、标识和准确数值。
按对话中明确的人物、时间和来源叙述，临时感受保留其情境范围。
已有摘要作为较早背景：合并有效内容，更新变化，去掉过时和重复信息。
只输出承接当前对话所需的摘要。
```

</details>

> [!TIP]
> 修改人设或压缩提示词后，先保存或重新载入再切换会话。若保存时遇到并发修改冲突，页面会保留你的草稿并提示重新载入。

### Embedding 向量检索（可选）

不配置 Embedding 时，词法、BM25 全文、实体召回、时间理解与锚点续查均照常工作；勾选「启用向量检索」并填入兼容 OpenAI Embeddings 接口的服务，即可再叠加一路向量语义召回：

| 字段 | 说明 |
| --- | --- |
| API 地址 | Embedding 服务的 HTTP(S) 基础地址 |
| 模型名称 | Embedding 模型的准确名称 |
| 响应模型别名 | 可选，用逗号分隔服务返回的同一模型的其他名称；请求和索引仍使用配置的模型名称 |
| 向量维度 | 可留空使用服务默认值；填写时须为模型支持的正整数 |
| API Key | 服务密钥；修改其他字段时留空会保留已保存密钥 |

保存后从下一次检索与整理起生效，不影响正在运行的请求；取消勾选不会清除已保存配置。插件详情页中也提供同一份 Embedding 表单。

## 数据、隐私与升级兼容

### 数据与隐私

- **收录边界**：只收录已提交的用户文本与助手可见文本。技能注入、工具结果、推理内容、失败的模型尝试以及压缩生成的摘要都不会再次作为原话归档。
- **本地存储**：各会话的 SQLite 记忆库、原话证据和设置默认保存在当前 DSH profile 目录下的 `suzu-memory/`（会话开关与提示词位于 `session-settings/`）；无 profile 上下文时使用 `~/.dsh/suzu-memory/`。
- **外部请求与密钥**：仅在整理记忆或向量化时，才把必要材料发送给你配置的模型或 Embedding 服务商。Embedding API Key 以 DSH 密钥字段保存，读取配置时不会返回给前端页面。

### SQLite 数据库与迁移基线

每个开启记忆的会话使用独立的本地 SQLite 数据库，当前 schema 为 **v76**。从 v74 升级会合并历史重复人物实体，并更新检索上下文的长度约束：

- **基线与增量**：v1–v51 的历史迁移已合并压扁为基线 [`schema-baseline-v51.sql`](vendor/suzu-memory/packages/core/src/schema-baseline-v51.sql)，增量迁移覆盖 **v52–v76**（[`schema-migrations-v52-74.mjs`](vendor/suzu-memory/packages/core/src/schema-migrations-v52-74.mjs)）。
- **升级保护**：v51–v75 的既有记忆库在首次可写打开时自动升级；低于 v51 的极早历史库会以 `MEMORY_SCHEMA_TOO_OLD` 拒绝并保持原样，高于 v76 的库会以 `MEMORY_SCHEMA_TOO_NEW` 拒绝打开，避免静默损坏数据。

### 更新、卸载与彻底清理

- **更新插件**：按 DSH 第三方插件流程，先卸载旧版本，再安装新的 `.tgz` 安装包。
- **停用或卸载**：停止采集、检索与提示词替换，已有记忆库与会话提示词文件会保留在本地；重装并使用同一 profile 和数据目录即可继续读取。
- **彻底清理某个会话的记忆**：在 DSH 中删除会话后，其记忆数据仍默认保留。如需彻底清理，可在工作台页面选中该记忆库（含已删除会话），点击「删除记忆数据」并确认——插件会立即中止该库任务，一并删除 SQLite 数据库、原文副本、备份及会话记忆设置，同时保留 DSH 聊天记录并将该会话的记忆开关置为关闭。此操作不可撤销。

## 高级配置

日常使用设置页即可。如需指定独立分析模型、自定义数据目录或微调分批与召回预算，可在当前 profile 的 `cordis.patch.yml` 中覆盖插件配置：

```yaml
- id: suzu-memory
  config:
    automaticMaintenance: true
    archiveBatchCharacters: 12000
    archiveBatchMessages: 100
    consoleEnabled: true
    analysisTimeoutMs: 180000
    analysisMaxTokens: 32768
    recallLimit: 5
    recallMaximumCharacters: 24000
```

| 字段 | 默认值 | 说明 |
| --- | --- | --- |
| `enabled` | `true` | 插件总开关；关闭后保留数据，暂停采集、召回、整理与提示词替换 |
| `dataRoot` | 空 | 记忆数据目录；留空时使用当前 profile 下的 `suzu-memory/` |
| `analysisProvider` / `analysisModel` | 空 | 留空沿用会话模型；指定时两者须同时填写，且为 DSH 已注册的服务商和模型 |
| `memoryOwner` / `userName` | `Assistant` / `User` | 整理材料中对助手和用户的默认称呼 |
| `timeZone` | 空 | 留空跟随系统时区；可指定 `Asia/Shanghai` 等 IANA 时区，用于日期与跨日额度计算 |
| `automaticMaintenance` | `true` | 内容足量后后台分批整理，压缩时处理尾批 |
| `offPeakOnly` | `false` | 自动整理仅在 `offPeakSchedule` 允许的时段执行 |
| `offPeakSchedule` | 北京时间波谷时段 | 包含 `timeZone`、`weekends` 和 `windows: [{start, end}]`（`HH:mm`，结束可为 `24:00`） |
| `dailyRequestLimit` | `0` | 当前 profile 各会话共用的每日记忆模型调用次数上限；`0` 为不限 |
| `batchedCompaction` | `true` | 较长的压缩材料自动分段摘要后再合并 |
| `compactionBatchCharacters` | `0` | `0` 表示按压缩模型容量自动分批；也可填不小于 `4000` 的字符上限 |
| `compactionConcurrency` | `3` | 分段压缩最大并发请求数（范围 `1–8`） |
| `archiveBatchCharacters` | `12000` | 每批正文的目标字符数（范围 `1000–48000`），优先在完整回复边界切分 |
| `archiveBatchMessages` | `100` | 每批完整消息条数上限（范围 `1–500`）；与字符数任一达标即等待后续一轮后整理 |
| `archiveContextCharacters` | `12000` | 前文与后续一轮各自的参考字符上限（范围 `128–48000`） |
| `archiveRequestCharacters` | `64000` | 单次抽取请求的总字符上限（范围 `16000–200000`），含提示词与前后文 |
| `recallLimit` | `5` | 单次检索返回的默认候选条数（范围 `1–10`） |
| `recallMaximumCharacters` | `24000` | 单次检索返回上下文的字符上限（范围 `1000–48000`） |
| `consoleEnabled` | `true` | 允许按需启动本机记忆图谱与审核台服务 |
| `embedding` | `null` | 向量检索配置；`null` 表示不启用 |

<details>
<summary><b>更多调优字段</b></summary>

<br>

| 字段 | 默认值 | 范围 |
| --- | --- | --- |
| `analysisTimeoutMs` | `180000` | `1000–600000` |
| `analysisMaxTokens` | `32768` | `256–64000` |
| `maximumOutputCharacters` | `262144` | `1024–2000000` |
| `maximumInputBatches` | `2` | `1–20` |
| `maximumMaintenanceTasks` | `10` | `1–100` |
| `maximumStateRequests` | `10` | `1–100` |
| `maximumConsolidationRuns` | `3` | `1–20` |
| `historyBatchSize` | `128` | `1–1000` |
| `embedding.modelAliases` | `[]` | 同一向量模型在服务响应中的其他名称，不能用于混用不同模型的向量 |
| `embedding.timeoutMs` | `30000` | `1000–600000` |

在配置文件中配置 Embedding 时，可使用 `embedding.apiKeyEnv` 指定环境变量名，从启动 DSH 的环境中读取密钥，避免把明文密钥写入文件。完整 Schema 定义见 [`src/config.mjs`](src/config.mjs)。

</details>

## 开发、评测与打包

### 独立题库评测与编程接口

安装包附带独立命令行评测入口 `suzu-memory-benchmark`，无需启动 DSH 即可对统一格式的题库执行建库、按需检索答题与评分，支持并发、断点续跑、对照组和实时进度窗口：

```sh
npx suzu-memory-benchmark --dataset ./dataset.json --config ./memory.json --output ./results --concurrency 3 --open-progress
```

记忆组默认要求先检索再作答，模型和检索预算沿用配置文件。数据集格式与评分器约定见[上游评测接口文档](https://github.com/eryucheng/suzu-memory/blob/main/docs/benchmark.md)。

如需在自定义脚本中直接复用引擎或评测能力，可导入以下子路径（不会启动 DSH 插件）：

- `dsh-suzu-memory/memory`：导出 `createMemoryService`、`createMemorySearchSession`、`MEMORY_SEARCH_TOOL`、配置工厂与聊天宿主适配器。
- `dsh-suzu-memory/benchmark`：导出统一题库运行器、CLI 入口与进度组件。

### 本地验证与打包

在全新源码目录中，若尚无 `node_modules`，`npm test` 会先按锁文件安装依赖并禁用依赖安装脚本。已有依赖目录不会被覆盖；切换版本后请按下列步骤重新安装。

```powershell
npm ci --ignore-scripts
npm run check
npm test
New-Item -ItemType Directory -Force ./dist
npm pack --pack-destination ./dist
```

执行后会生成 `dist/dsh-suzu-memory-2.1.0.tgz`，按[快速开始](#快速开始)安装即可。测试套件包含基于 DSH 官方运行时的集成测试以及上游核心回归测试，使用受控模型适配器，不需要真实 API Key。

```text
dsh-suzu-memory/
├── src/
│   ├── index.mjs            插件入口：事件订阅、斜杠命令、suzu_memory_search 工具
│   ├── runtime.mjs          会话生命周期、补录、后台整理与工作台托管
│   ├── events.mjs           DSH 会话事件 → Suzu Memory 事件来源映射
│   ├── generator.mjs        桥接 DSH 模型路由、结构化输出解码与 token 估算
│   ├── session-settings.mjs 会话记忆开关、人设与压缩提示词存储
│   ├── compaction.mjs       压缩指令替换与并发分段摘要
│   ├── schedule.mjs         波谷时段调度判定
│   ├── request-budget.mjs   每日记忆模型调用次数预算
│   ├── library-storage.mjs  会话记忆库路径与安全清理
│   ├── memory-page.mjs      本机鉴权 HTTP 托管服务
│   ├── memory-page/         独立 3D 记忆图谱与审核台前端页面
│   ├── config.mjs           配置 Schema 与默认值解析
│   ├── client.js            DSH 设置页 UI
│   ├── memory.mjs           公共引擎导出（dsh-suzu-memory/memory）
│   └── benchmark*.mjs       独立评测导出与 CLI（suzu-memory-benchmark）
├── adapters/core/           检索与会话共用的人物批量读取适配层（上游核心以 upstream-core 别名加载）
├── vendor/suzu-memory/      Suzu Memory 核心快照（与上游主干一致）
├── test/                    单元测试、DSH 集成测试与浏览器设置页测试
└── UPSTREAM.json            上游仓库与同步提交记录
```

所有 DSH 适配逻辑均位于 `src/`，`vendor/suzu-memory/` 保持与上游核心算法同步，不在此仓库分叉维护。安装包通过 `bundleDependencies` 携带所需的 `@suzu-memory/*` 核心包与资源；内置源码版本以 [UPSTREAM.json](UPSTREAM.json) 为准。

---

<p align="center">
  <a href="LICENSE">Apache License 2.0</a> · 上游许可见 <a href="vendor/suzu-memory/LICENSE">vendor/suzu-memory/LICENSE</a> · 作者：儿玉诚也
</p>
