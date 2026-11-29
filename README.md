# 左侧栏面板列表折叠（plugin `@local/dsh-panellist-collapse`）

需求：**现在这套皮肤（`orca-link`）在左边栏上部有一块动图，动图下面是「全局面板」列表
（插件 / 任务看板 / 技能中心 / 智能体 / Git / SSH / 更多）。列表太长，给一个展开/收起按钮；
按钮要放在「工作区」之上，而且折叠时不要动动图。**

本目录是一个**本地 harness 插件 bundle**：Host 半区为空，Client 半区维护一条很薄的折叠条。

> **当前版本 v1.0.2**：在 v1.0.1 的 Grid 修复上补齐 **ORCA LINK 动图兼容**。
> 面板列表与按钮按继承的 `--orca-stage` 留出动图舞台，工作区前不再重复留白。
> 默认皮肤不受影响；支持皮肤晚加载、切换和关闭，不修改皮肤资产或抬高按钮层级。
>
> **历史版本（v1.0.1）**：该次折叠条位置修复针对 **DSH `0.2.2-rc.5`（当前桌面版）** 的侧栏
> CSS Grid 结构验证。实现依赖宿主侧栏的 `[class*="panelList"]` / `nav` DOM 结构和
> `.scrollArea` 的 Grid 布局；升级 DSH 后若侧栏结构变化，需要重新验证。
>
> 验证环境：DSH `0.2.2-rc.5` + 侧栏皮肤 `equation-sea`；Playwright Chromium 实测
> 1440/1600/1200 宽展开/折叠正确，1000/800/600 窄侧栏自动隐藏。

---

## 1. 结论速览

| 事 | 事实 |
| --- | --- |
| 面板列表是什么 | 侧栏的 `nav`（class `*_panelList`，无障碍名「全局面板」），内容是 slot `sidebar.panellist` 的 7 个面板项 |
| 折叠条位置 | 作为**面板列表 nav 的最后一个子项**，位于可见面板行之后、工作区之前。这个位置没有官方槽位，所以用 DOM 插入 + `MutationObserver` 保持（宿主重渲染后自动补回）。⚠️ 不能插成 nav 的兄弟节点：0.2.2 的侧栏滚动区是 CSS Grid，兄弟节点会被自动放进 4px 滚动留白列，显示成侧栏左缘的窄条 |
| 折叠做了什么 | **只保留列表前 `KEEP_ROWS` 行**（默认 1 行 = 只留「插件」按钮），其余行隐藏；列表容器与它的 `margin-top` 完全不动 |
| 想只留几个按钮 | 改 `client.js` 顶部 `const KEEP_ROWS = 1;`：1 = 只留「插件」；2 = 插件 + 任务看板；3 = 再加技能中心…… 刷新页面即生效 |
| 为什么保留 margin（关键） | `orca-link` 皮肤的动图舞台就是靠列表的 `margin-top: calc(var(--orca-stage) - 116px)` 撑出来的；用 `display:none` 会连这条 margin 一起删掉 → 动图舞台塌掉、工作区顶上去盖住动图。所以折叠只收高度，**动图位置完全不变** |
| 状态 | 存 `localStorage['dsh.panellist.collapsed']`，刷新/重启保持 |
| 文案 | Client locale 服务注册 zh / en；tooltip「收起面板列表 / 展开面板列表」 |
| 侧栏窄条（rail） | 列表不可见时折叠条自动隐藏（按列表宽度判断） |

## 2. 目录内容

| 文件 | 作用 |
| --- | --- |
| `package.json` | bundle 清单：`dsh.bundle.patch` + `dsh.client`（`platform: web`、`immediately`） |
| `cordis.patch.yml` | 插入一行 `panellist-collapse`（bundle 身份） |
| `index.js` | Host 半区：`export function apply() {}` |
| `client.js` | **全部实现**：折叠条 DOM、折叠样式、`body` 属性同步、locale 字典、`MutationObserver` 维护位置 |
| `locale/en.json` / `locale/zh.json` | 插件管理界面里的标题/描述（`meta.title` / `meta.description`） |
| `icon.svg` | 原创图标 |

## 3. 安装 / 卸载 / 迭代

```powershell
plugin_manager install_bundle target="<本仓库目录的绝对路径>"
plugin_manager remove_bundle target="@local/dsh-panellist-collapse"
```

本地目录是 **pnpm link**：改 `client.js` 后**刷新页面**即可生效，不必重装。

## 4. 验证记录（2026-10-29，宿主 0.2.1-rc.3，皮肤 `orca-link`）

1. `plugin_manager install_bundle` → `application: applied`、`warnings: []`（Host 组合出现 `include:panellist-collapse`）。
2. 浏览器实测（`http://127.0.0.1:1344`）：
   * 折叠条在「更多」行下方、工作区标题上方，居中一个小箭头；
   * 点击折叠：只保留「插件」一行（其余 6 行隐藏），**动图停在原处不动**，工作区紧接在该行下方；
   * 再点展开：完全恢复原布局；
   * 折叠状态刷新后保持；控制台无本插件报错。

### 迭代记录（三个坑，按发现顺序）

1. 初版按钮放在侧栏底部扩展位 `sidebar.footer.action`——用户反馈位置不对，且离列表太远；
   而且初版用 `display:none` 折叠，把列表的 `margin-top` 一起删了，**动图舞台塌掉**。
   ⇒ 折叠改 `height:0 + overflow:hidden` 保留 margin；按钮改为插在列表与工作区之间。
   （v4 进一步改为放进 nav 内部；见下。）
2. `[data-slot="sidebar.panellist"]` 是**逐面板项**的座位（隐藏它只掉图标、文字还在），
   不是列表容器 → 折叠目标改用 `[class*="panelList"]`。
3. **`nav[role="navigation"]` 匹配不到**：「navigation」是 `<nav>` 的隐式角色，元素上没有该属性
   → 选择器和 `findNav()` 都改用实际存在的 `[class*="panelList"]`（兜底 `[data-dsh-surface="sidebar"] nav`）。
4. 宿主 DOM 重渲染可能移除注入节点 → 用 `MutationObserver` 观察 `document.body`，
   发现折叠条不在列表后面就重新插回（自身插入不会再触发无变化循环）。

## 5. 已知边界

* **依赖宿主 DOM 结构**：选择器用语义片段（`[class*="panelList"]`、`[data-dsh-surface="sidebar"]`、`nav`），
  不用 hash 前缀；但若上游大幅改侧栏结构，需要跟着调一行选择器。换别的皮肤不影响位置（折叠条跟着列表走）。
* 动图本身不归本插件管：折叠/展开都不会改它的样式或位置。
* 侧栏窄条（rail）模式下列表本来隐藏，折叠条也自动隐藏。

## 6. 变更记录

| 日期 | 变更 |
| --- | --- |
| 2026-10-29 | 建立 v1：按钮挂侧栏底部扩展位，`display:none` 折叠列表。 |
| 2026-10-29 | v2（按用户反馈）：折叠条移到「面板列表与工作区之间」；折叠改为只收高度、保留列表 `margin-top`，动图位置不再受影响；修掉 `nav[role=navigation]` 选择器失效、改用 `[class*="panelList"]`；加 `MutationObserver` 维持注入节点。实测折叠/展开/动图不动均通过。 |
| 2026-10-29 | v3：折叠从「整列收掉」改为「**保留前 `KEEP_ROWS` 行**」——默认 1 行 = 只留「插件」按钮，调大常量即可只留少数几个按钮。实测折叠后只剩「插件」行、动图不动、工作区紧接其下。 |
| 2026-11-29 | v4：修复 0.2.2-rc.5 下折叠条被侧栏 CSS Grid 自动放进 4px 滚动留白列、只剩侧栏左缘一条窄箭头的问题；改为把折叠条作为 nav 最后一个子项，占满列表宽度。Playwright 实测 1440/1600/1200 宽度位置正确，折叠/展开正常；1000/800/600 窄侧栏下自动隐藏。 |

### v1.0.2：ORCA LINK 动图兼容（2026-11-29）

* 仅在宿主 nav 继承了 `--orca-stage` 时激活兼容规则：恢复 nav 前的舞台留白，同时清除后续宿主 `regionArea` 的重复顶部留白。默认皮肤没有该变量，不激活这些规则。
* 不读取或移动皮肤动图 DOM，不修改皮肤文件，不增加覆盖层或抬高 z-index。
* 监听样式加载、根属性和 resize，支持皮肤晚加载、切换及关闭；卸载完整清理 observer、监听器和自有标记。
* DSH 0.2.2-rc.5 浏览器回归：动图完全加载后的 ORCA LINK、无皮肤对照，展开/折叠均通过真实鼠标点击与 `elementFromPoint` 命中测试，折叠刷新保持。
* 1600×900、1200×800 宽侧栏控制条无遮挡；800×700、600×700 窄栏/抽屉隐藏控制条。皮肤动态启用/关闭时兼容标记和留白自动撤销/恢复。
* 默认皮肤对照通过仅作用于测试标签页的皮肤 GET 响应覆写实现，不改宿主设置；结束后恢复实际皮肤。
* 兼容边界：此为 ORCA LINK 的 `--orca-stage` 集成，不推测任意皮肤的动图高度；宿主 DOM 结构或该变量约定变化时须重新验证。

### v1.0.3：控件链与磨砂层（2026-11-29）

* 工作区磨砂层（`regionArea::before`：`backdrop-filter` + 半透明白底）在新版宿主里锚到了整个侧栏，
  导致面板列表可见性丢失。舞台存在时给工作区加 `data-dsh-panellist-region-anchored`
  （`position: relative`），磨砂层只覆盖工作区。
* 隐藏探针把 `--orca-stage` 解析成像素；列表容器前的「新会话」行移到舞台底边，面板列表与折叠条随之下移。
  品牌/字标行保留在顶部（皮肤设计），动图不再压住任何按钮。
* 探针不参与布局；`rAF` 合并重算，偏差 > 1px 才写 margin；默认皮肤无标记、无 margin；
  皮肤晚加载/切换/关闭与卸载均清理。
* 验证：DSH 0.2.2-rc.5 真实点击 + `elementFromPoint`、展开/折叠截图、刷新保持、控制台无本插件报错。

### v1.0.4：去掉工作区前死区（2026-11-29）

* 舞台兼容标记同时把工作区 `margin-top` 置 0：皮肤原本为「列表自己下移」预留的
  `calc(var(--orca-stage) - 120px)` 在控件链整体下移后变成按钮与工作区之间的空白。
* 工作区紧接折叠条下方；折叠态可直接看到工作区标题与会话列表。默认皮肤不受影响。

## 7. 仓库 / 许可

* GitHub：https://github.com/asdw159632/dsh-panellist-collapse
* 许可：[MIT](LICENSE)（Copyright (c) 2026 asdw159632）
* 这个仓库是从开发工作区 DSH-custom/mods/sidebar-panellist-collapse/ 发布出来的独立副本；
  改动请以本仓库为准，装回 DSH 后刷新页面即可生效（本地目录安装是 pnpm link）。