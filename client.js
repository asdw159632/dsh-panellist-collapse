/**
 * sidebar-panellist-collapse —— 左侧栏「全局面板列表」的展开 / 收起控制。
 *
 * 位置：折叠条作为面板列表 nav 的最后一个子项，位于可见面板行之后、
 *   工作区之前，是一条很薄的条。
 *
 *   不能把折叠条插成 nav 的兄弟节点：宿主侧栏滚动区（0.2.2-rc.5）是
 *   `display:grid`，nav 只占第 2 列，兄弟节点会被自动排进第 1 列的 4px
 *   滚动留白里，变成一个贴在侧栏左缘的窄条。放进 nav 内部才能获得列表
 *   的完整宽度和正确纵向位置。
 * 折叠行为：**只保留列表的前 KEEP_ROWS 行**（默认 1 行 = 只留「插件」按钮），其余行隐藏；
 *   折叠/展开不改列表容器的留白，也不移动皮肤动图。
 *
 * ORCA LINK 的动图舞台由继承的 --orca-stage 表达。新版侧栏 Grid 下，旧皮肤
 *   的 nav 留白选择器失效，且工作区 Grid 项会获得另一份留白。v1.0.2 将舞台留白
 *   恢复到 nav 前、清除工作区前的重复留白，使面板和控制条都落在动图下方。
 *   没有该 CSS 变量的皮肤不启用兼容规则；切换皮肤与插件卸载均撤销标记。
 *   不能 display:none 整个 nav，否则会连舞台留白和展开按钮一起移除。
 *
 * 状态存在 localStorage，刷新/重启保持；文案走 Client locale（zh/en + 当前语言兜底）。
 */
window.__ModuleLoader__.load({
  id: '@local/dsh-panellist-collapse',
  factory(require) {
    const NS = 'dsh-panellist-collapse';
    const STORAGE_KEY = 'dsh.panellist.collapsed';
    const BODY_ATTR = 'data-dsh-panellist-collapsed';
    const ROW_CLASS = 'dsh-panellist-collapse-row';
    const BUTTON_CLASS = 'dsh-panellist-collapse-button';
    const STAGE_ATTR = 'data-dsh-panellist-artwork-space';
    const STACKED_ATTR = 'data-dsh-panellist-stacked';
    const REGION_ATTR = 'data-dsh-panellist-region-anchored';
    const PROBE_CLASS = 'dsh-panellist-stage-probe';
    const SVG_NS = 'http://www.w3.org/2000/svg';

    const DICTS = {
      zh: { collapse: '收起面板列表', expand: '展开面板列表' },
      en: { collapse: 'Collapse panel list', expand: 'Expand panel list' },
    };

    const readCollapsed = () => {
      try { return window.localStorage.getItem(STORAGE_KEY) === '1'; } catch { return false; }
    };
    const writeCollapsed = (value) => {
      try { window.localStorage.setItem(STORAGE_KEY, value ? '1' : '0'); } catch { /* 隐私模式等场景忽略 */ }
    };
    const findNav = () =>
      document.querySelector('[data-dsh-surface="sidebar"] [class*="panelList"]') ||
      document.querySelector('[data-dsh-surface="sidebar"] nav') ||
      document.querySelector('[class*="panelList"]') ||
      document.querySelector('nav');

    /* 折叠时保留的面板行数：1 = 只留「插件」这一行；想多留几行（任务看板/技能中心…）就调大。 */
    const KEEP_ROWS = 1;

    const CSS = [
      /* ORCA LINK exposes the artwork stage height as an inherited CSS value.
         This is only the pre-measure fallback (JS then moves the row before the
         list container down and marks the list as stacked). It keeps the panel
         rows out of the art until the first frame is measured. */
      'body [class*="panelList"][' + STAGE_ATTR + ']:not([' + STACKED_ATTR + ']) {',
      '  margin-top: max(0px, calc(var(--orca-stage, 116px) - 116px)) !important;',
      '}',
      /* The skin's workspace "frost" sheet is a ::before with backdrop-filter
         and a translucent fill, positioned absolute against the nearest
         positioned ancestor. In this host the region is not positioned, so the
         sheet anchored to the whole sidebar pane and painted over the panel
         list (rows present but invisible). Anchor it to its own region.
         The skin also adds a stage-sized margin-top here (meant for a layout
         whose list is pushed by its own margin); our control stack already sits
         below the stage, so that margin would become a dead band between the
         list and the workspace. */
      '[' + REGION_ATTR + '] {',
      '  position: relative !important;',
      '  margin-top: 0 !important;',
      '}',
      /* 折叠：保留前 KEEP_ROWS 行、隐藏其余行；列表容器与它的 margin-top（皮肤动图舞台的
         留白）都不动，所以动图位置完全不变。 */
      'body[data-dsh-panellist-collapsed] [class*="panelList"] > *:not(.' + ROW_CLASS + '):nth-child(n + ' + (KEEP_ROWS + 1) + '),',
      'body[data-dsh-panellist-collapsed] [data-dsh-surface="sidebar"] nav > *:not(.' + ROW_CLASS + '):nth-child(n + ' + (KEEP_ROWS + 1) + ') {',
      '  display: none !important;',
      '}',
      /* 折叠条：高度/尺寸用内联样式，这里只放交互态。 */
      '.' + BUTTON_CLASS + ':hover { opacity: 1 !important; background: color-mix(in srgb, currentColor 12%, transparent) !important; }',
      '.' + BUTTON_CLASS + ':active { background: color-mix(in srgb, currentColor 22%, transparent) !important; }',
      '.' + BUTTON_CLASS + ':focus-visible { outline: 2px solid color-mix(in srgb, currentColor 45%, transparent); outline-offset: 2px; }',
    ].join('\n');

    return {
      inject: ['locale'],
      apply(ctx) {
        /* 1) 字典：中文/英文各注册一次，其余语言走回退。 */
        ctx.effect(() => {
          const disposers = ['zh', 'zh-CN', 'en', 'en-US'].map((id) =>
            ctx.locale.register(NS, id, id.toLowerCase().startsWith('zh') ? DICTS.zh : DICTS.en));
          return () => { for (const off of disposers) off(); };
        }, 'panellist-collapse.locale');

        /* 2) 样式表：折叠规则 + 折叠条交互态。 */
        ctx.effect(() => {
          const style = document.createElement('style');
          style.setAttribute('data-dsh-panellist-collapse', '');
          style.textContent = CSS;
          document.head.append(style);
          return () => style.remove();
        }, 'panellist-collapse.style');

        /* 3) 折叠条 DOM：作为 nav 的最后一个子项，位于面板行与工作区之间。
           宿主没有「列表末尾」官方槽位，所以用 DOM 维持；放进 nav 内部可避免
           被侧栏 grid 自动放进 4px 滚动留白列。 */
        const row = document.createElement('div');
        row.className = ROW_CLASS;
        row.style.cssText = 'display:flex;align-items:center;justify-content:center;width:100%;height:20px;margin-top:2px;flex:0 0 auto;position:relative;z-index:2;';

        const button = document.createElement('button');
        button.type = 'button';
        button.className = BUTTON_CLASS;
        button.style.cssText = [
          'display:inline-flex', 'align-items:center', 'justify-content:center',
          'width:32px', 'height:18px', 'padding:0', 'border:0', 'border-radius:6px',
          'background:transparent', 'color:inherit', 'cursor:pointer', 'opacity:.55',
          'transition:background-color .15s ease, opacity .15s ease',
        ].join(';');

        const svg = document.createElementNS(SVG_NS, 'svg');
        svg.setAttribute('viewBox', '0 0 16 16');
        svg.setAttribute('width', '14');
        svg.setAttribute('height', '14');
        svg.setAttribute('fill', 'none');
        svg.setAttribute('stroke', 'currentColor');
        svg.setAttribute('stroke-width', '1.6');
        svg.setAttribute('stroke-linecap', 'round');
        svg.setAttribute('stroke-linejoin', 'round');
        svg.setAttribute('aria-hidden', 'true');
        const svgPath = document.createElementNS(SVG_NS, 'path');
        svg.append(svgPath);
        button.append(svg);
        row.append(button);

        const t = (collapsed) => {
          const key = collapsed ? 'expand' : 'collapse';
          const translated = ctx.locale.bind(NS)(key);
          if (translated && translated !== key) return translated;
          const chinese = String(ctx.locale.getLocale().active || '').toLowerCase().startsWith('zh');
          return chinese ? DICTS.zh[key] : DICTS.en[key];
        };

        const render = () => {
          const collapsed = readCollapsed();
          if (collapsed) document.body.setAttribute(BODY_ATTR, '');
          else document.body.removeAttribute(BODY_ATTR);
          const label = t(collapsed);
          button.title = label;
          button.setAttribute('aria-label', label);
          button.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
          svgPath.setAttribute('d', collapsed ? 'M3.5 6 8 10.5 12.5 6' : 'M3.5 10 8 5.5 12.5 10');
        };

        /* A fixed, zero-width probe resolves the inherited --orca-stage token to
           px without reading the skin's artwork nodes. */
        const stageProbe = document.createElement('div');
        stageProbe.className = PROBE_CLASS;
        stageProbe.setAttribute('aria-hidden', 'true');
        stageProbe.style.cssText = 'position:fixed;top:0;left:0;width:0;height:var(--orca-stage,0px);visibility:hidden;pointer-events:none;';
        document.body.append(stageProbe);

        /* 4) Keep the control inside nav, and put every sidebar control below
           the artwork stage: the row immediately above the list container
           (New Session) is moved to the stage edge, so the panel rows, the
           collapse toggle and any host row above them share one clean stack. */
        let observer = null;
        let skinObserver = null;
        let paneObserver = null;
        let observedPane = null;
        let attachedNav = null;
        let stackedRow = null;
        let anchoredRegion = null;
        let syncFrame = 0;

        const stageHeight = () => stageProbe.getBoundingClientRect().height;

        const paneOf = (nav) => {
          const surface = nav.closest('[data-dsh-surface="sidebar"]');
          return surface ? surface.firstElementChild : null;
        };

        const clearStageStack = (nav) => {
          if (stackedRow) {
            stackedRow.style.removeProperty('margin-top');
            stackedRow = null;
          }
          if (anchoredRegion) {
            anchoredRegion.removeAttribute(REGION_ATTR);
            anchoredRegion = null;
          }
          if (nav) {
            nav.removeAttribute(STACKED_ATTR);
            nav.removeAttribute(STAGE_ATTR);
          }
        };

        const observePane = (pane) => {
          if (typeof window.ResizeObserver !== 'function' || observedPane === pane) return;
          if (paneObserver) paneObserver.disconnect();
          observedPane = pane;
          paneObserver = new window.ResizeObserver(() => scheduleSync());
          paneObserver.observe(pane);
        };

        const syncStageStack = () => {
          const nav = attachedNav;
          if (!nav || !nav.isConnected) {
            clearStageStack(nav);
            return;
          }
          const pane = paneOf(nav);
          const stage = stageHeight();
          if (!pane || stage <= 0 || pane.getBoundingClientRect().width <= 40) {
            clearStageStack(nav);
            return;
          }
          let container = nav;
          while (container.parentElement && container.parentElement !== pane) container = container.parentElement;
          const preceding = container.parentElement === pane ? container.previousElementSibling : null;
          if (!preceding) {
            clearStageStack(nav);
            return;
          }
          if (stackedRow && stackedRow !== preceding) {
            stackedRow.style.removeProperty('margin-top');
            stackedRow = null;
          }
          const targetTop = pane.getBoundingClientRect().top + stage;
          const currentMargin = Number.parseFloat(window.getComputedStyle(preceding).marginTop) || 0;
          const delta = targetTop - preceding.getBoundingClientRect().top;
          stackedRow = preceding;
          if (Math.abs(delta) > 1) {
            preceding.style.marginTop = Math.max(0, Math.round(currentMargin + delta)) + 'px';
          }
          if (!nav.hasAttribute(STACKED_ATTR)) nav.setAttribute(STACKED_ATTR, '');
          const region = pane.querySelector('[class*="regionArea"]');
          if (anchoredRegion && anchoredRegion !== region) anchoredRegion.removeAttribute(REGION_ATTR);
          anchoredRegion = region;
          if (region && !region.hasAttribute(REGION_ATTR)) region.setAttribute(REGION_ATTR, '');
          observePane(pane);
        };

        const scheduleSync = () => {
          if (syncFrame) return;
          syncFrame = window.requestAnimationFrame(() => {
            syncFrame = 0;
            syncStageStack();
          });
        };

        const ensureAttached = () => {
          const nav = findNav();
          if (attachedNav && attachedNav !== nav) clearStageStack(attachedNav);
          attachedNav = nav;
          if (!nav || !nav.parentElement) {
            clearStageStack(nav);
            if (row.isConnected) row.remove();
            return;
          }
          const hasStage = Boolean(window.getComputedStyle(nav).getPropertyValue('--orca-stage').trim());
          if (hasStage && !nav.hasAttribute(STAGE_ATTR)) nav.setAttribute(STAGE_ATTR, '');
          else if (!hasStage && nav.hasAttribute(STAGE_ATTR)) nav.removeAttribute(STAGE_ATTR);
          /* The sidebar's scroll area is a CSS grid: a row inserted as a
             sibling of nav is auto-placed into the narrow gutter and renders
             as a 4px sliver. Keep the toggle inside the list instead, as its
             last child, so it sits directly below the visible panel rows and
             participates in the list's own height. */
          if (row.parentElement !== nav || nav.lastElementChild !== row) {
            nav.append(row);
          }
          /* 侧栏收成窄条（rail）时列表不可见，折叠条也隐藏。 */
          const display = nav.offsetWidth > 40 ? 'flex' : 'none';
          if (row.style.display !== display) row.style.display = display;
          scheduleSync();
        };

        button.addEventListener('click', () => {
          writeCollapsed(!readCollapsed());
          render();
        });

        render();
        ensureAttached();
        observer = new MutationObserver(() => ensureAttached());
        observer.observe(document.body, { childList: true, subtree: true });
        // A skin may arrive after this plugin or be switched without navigation.
        // Watch only stylesheet/root lifecycle, not animated overlay attributes.
        skinObserver = new MutationObserver(() => ensureAttached());
        skinObserver.observe(document.head, { childList: true, subtree: true, attributes: true, characterData: true });
        skinObserver.observe(document.documentElement, { attributes: true });
        document.head.addEventListener('load', ensureAttached, true);
        window.addEventListener('resize', ensureAttached);
        const unsubscribeLocale = ctx.locale.subscribe(() => render());

        ctx.effect(() => () => {
          if (observer) observer.disconnect();
          if (skinObserver) skinObserver.disconnect();
          if (paneObserver) paneObserver.disconnect();
          if (syncFrame) window.cancelAnimationFrame(syncFrame);
          clearStageStack(attachedNav);
          stageProbe.remove();
          document.head.removeEventListener('load', ensureAttached, true);
          window.removeEventListener('resize', ensureAttached);
          unsubscribeLocale();
          row.remove();
          document.body.removeAttribute(BODY_ATTR);
        }, 'panellist-collapse.dom');
      },
    };
  },
});
