// Linux.do 帖子筛选器 - Content Script
(function() {
  'use strict';

  // 配置：要筛选的关键词和标签
  const CONFIG = {
    // 预设筛选标签分类
    presetCategories: {
      '💰 福利羊毛': ['福利', '羊毛', '白嫖', '免费', '0元', '白送', '薅', '领取'],
      '📚 教程资源': ['教程', '分享', '资源', '攻略', '指南', '入门', '进阶'],
      '🎁 优惠活动': ['优惠', '活动', '限时', '特价', '折扣', '促销', '赠送'],
      '💻 技术开发': ['开源', 'GitHub', '工具', '软件', '插件', '脚本', 'API'],
      '☁️ 服务器VPS': ['服务器', 'VPS', '主机', '云服务', '域名', 'CDN'],
      '🤖 AI相关': ['AI', 'ChatGPT', 'Claude', 'GPT', '人工智能', '大模型'],
      '🎮 娱乐影音': ['影视', '音乐', '游戏', '电影', '追剧', '网盘']
    },
    // 默认排除关键词
    defaultExcludeKeywords: ['推广', '抽奖', '抽签', '开奖', '中奖', '转盘', '刮刮乐', '公益', '公益站', '赞助', '捐赠', '众筹', '广告'],
    // 筛选天数（过去多少天的帖子）
    daysLimit: 7,
    // 自动滚动次数
    maxScrolls: 15,
    // 滚动间隔（毫秒）
    scrollDelay: 1500
  };

  // 用户选择的关键词
  let selectedKeywords = new Set();
  let excludeKeywords = new Set(CONFIG.defaultExcludeKeywords);
  // 用户自定义关键词
  let customIncludeKeywords = [];
  let customExcludeKeywords = [];

  // 加载用户设置
  async function loadCustomKeywords() {
    try {
      const result = await chrome.storage.local.get(['customInclude', 'customExclude', 'selectedKeywords', 'excludeKeywords']);
      customIncludeKeywords = result.customInclude || [];
      customExcludeKeywords = result.customExclude || [];

      // 加载已选择的关键词，默认选择福利羊毛和教程资源
      if (result.selectedKeywords) {
        selectedKeywords = new Set(result.selectedKeywords);
      } else {
        // 默认选择前两个分类
        const defaultCategories = ['💰 福利羊毛', '📚 教程资源'];
        defaultCategories.forEach(cat => {
          CONFIG.presetCategories[cat]?.forEach(kw => selectedKeywords.add(kw));
        });
      }

      if (result.excludeKeywords) {
        excludeKeywords = new Set(result.excludeKeywords);
      }
    } catch (e) {
      console.log('加载自定义关键词失败:', e);
      // 设置默认值
      const defaultCategories = ['💰 福利羊毛', '📚 教程资源'];
      defaultCategories.forEach(cat => {
        CONFIG.presetCategories[cat]?.forEach(kw => selectedKeywords.add(kw));
      });
    }
  }

  // 保存用户设置
  async function saveCustomKeywords() {
    try {
      await chrome.storage.local.set({
        customInclude: customIncludeKeywords,
        customExclude: customExcludeKeywords,
        selectedKeywords: Array.from(selectedKeywords),
        excludeKeywords: Array.from(excludeKeywords)
      });
    } catch (e) {
      console.log('保存自定义关键词失败:', e);
    }
  }

  // 存储筛选后的帖子
  let filteredPosts = [];
  let isCollecting = false;
  let isPaused = false;
  let panelVisible = false;

  // 创建悬浮按钮
  function createFloatButton() {
    const btn = document.createElement('div');
    btn.id = 'linuxdo-filter-btn';
    btn.innerHTML = `
      <div class="filter-btn-inner">
        <span class="filter-icon">🎯</span>
        <span class="filter-text">筛选帖子</span>
      </div>
    `;
    btn.onclick = togglePanel;
    document.body.appendChild(btn);
  }

  // 创建筛选结果面板
  function createPanel() {
    const panel = document.createElement('div');
    panel.id = 'linuxdo-filter-panel';
    panel.innerHTML = `
      <div class="filter-panel-header">
        <h3>🎯 帖子筛选器</h3>
        <div class="filter-panel-actions">
          <button id="filter-start-btn" class="filter-action-btn">开始筛选</button>
          <button id="filter-pause-btn" class="filter-action-btn" style="display:none;">暂停</button>
          <button id="filter-close-btn" class="filter-close-btn">✕</button>
        </div>
      </div>
      <div class="filter-panel-body">
        <div class="filter-panel-config">
          <div class="config-row">
            <label>筛选天数：</label>
            <select id="filter-days">
              <option value="1">1天</option>
              <option value="3">3天</option>
              <option value="7" selected>7天（一周）</option>
              <option value="14">14天</option>
              <option value="30">30天</option>
            </select>
          </div>
          <div class="config-row">
            <label>滚动次数：</label>
            <select id="filter-scrolls">
              <option value="5">5次（快速）</option>
              <option value="10">10次</option>
              <option value="15" selected>15次（推荐）</option>
              <option value="25">25次（深度）</option>
              <option value="50">50次（全面）</option>
            </select>
          </div>
        </div>
        <div class="filter-panel-status" id="filter-status">
          点击"开始筛选"自动收集帖子
        </div>

        <div class="filter-tabs">
          <button class="filter-tab active" data-tab="results">📋 筛选结果</button>
          <button class="filter-tab" data-tab="keywords">🏷️ 关键词设置</button>
        </div>

        <div class="filter-tab-content" id="tab-results">
          <div class="filter-panel-content" id="filter-results">
            <div class="filter-empty">暂无筛选结果，点击上方按钮开始</div>
          </div>
        </div>

        <div class="filter-tab-content" id="tab-keywords" style="display:none;">
          <div class="filter-panel-tags">
            <div class="tags-header">
              <span class="tag-label">🏷️ 选择筛选关键词：</span>
              <div class="tags-actions">
                <button id="select-all-btn" class="tags-action-btn">全选</button>
                <button id="clear-all-btn" class="tags-action-btn">清空</button>
              </div>
            </div>
            <div class="preset-categories" id="preset-categories"></div>
          </div>
          <div class="filter-panel-exclude">
            <div class="tags-header">
              <span class="tag-label">🚫 排除关键词：</span>
            </div>
            <div class="exclude-tags" id="exclude-tags"></div>
          </div>
          <div class="filter-custom-keywords">
            <div class="keyword-section">
              <label>➕ 自定义包含关键词：</label>
              <div class="keyword-input-row">
                <input type="text" id="custom-include-input" placeholder="输入关键词后按回车添加">
                <button id="add-include-btn" class="keyword-add-btn">添加</button>
              </div>
              <div class="keyword-tags" id="custom-include-tags"></div>
            </div>
            <div class="keyword-section">
              <label>➕ 自定义排除关键词：</label>
              <div class="keyword-input-row">
                <input type="text" id="custom-exclude-input" placeholder="输入关键词后按回车添加">
                <button id="add-exclude-btn" class="keyword-add-btn">添加</button>
              </div>
              <div class="keyword-tags" id="custom-exclude-tags"></div>
            </div>
          </div>
        </div>
      </div>
      <div class="filter-panel-footer">
        <span id="filter-count">共 0 条结果</span>
        <button id="filter-export-btn" class="filter-export-btn">导出结果</button>
      </div>
    `;
    document.body.appendChild(panel);

    // 绑定事件
    document.getElementById('filter-start-btn').onclick = startCollecting;
    document.getElementById('filter-pause-btn').onclick = togglePause;
    document.getElementById('filter-close-btn').onclick = togglePanel;
    document.getElementById('filter-export-btn').onclick = exportResults;

    // 标签页切换
    document.querySelectorAll('.filter-tab').forEach(tab => {
      tab.onclick = () => switchTab(tab.dataset.tab);
    });

    // 全选/清空按钮
    document.getElementById('select-all-btn').onclick = selectAllKeywords;
    document.getElementById('clear-all-btn').onclick = clearAllKeywords;

    // 自定义关键词事件
    document.getElementById('add-include-btn').onclick = () => addCustomKeyword('include');
    document.getElementById('add-exclude-btn').onclick = () => addCustomKeyword('exclude');
    document.getElementById('custom-include-input').onkeypress = (e) => {
      if (e.key === 'Enter') addCustomKeyword('include');
    };
    document.getElementById('custom-exclude-input').onkeypress = (e) => {
      if (e.key === 'Enter') addCustomKeyword('exclude');
    };

    // 渲染预设关键词和自定义关键词
    renderPresetCategories();
    renderExcludeKeywords();
    renderCustomKeywords();
  }

  // 渲染预设分类关键词
  function renderPresetCategories() {
    const container = document.getElementById('preset-categories');
    if (!container) return;

    let html = '';
    for (const [category, keywords] of Object.entries(CONFIG.presetCategories)) {
      html += `
        <div class="preset-category">
          <div class="category-header" data-category="${category}">
            <span class="category-name">${category}</span>
            <span class="category-toggle">▼</span>
          </div>
          <div class="category-keywords">
            ${keywords.map(kw => `
              <span class="selectable-tag ${selectedKeywords.has(kw) ? 'selected' : ''}" data-keyword="${kw}">
                ${kw}
              </span>
            `).join('')}
          </div>
        </div>
      `;
    }
    container.innerHTML = html;

    // 绑定点击事件
    container.querySelectorAll('.selectable-tag').forEach(tag => {
      tag.onclick = () => toggleKeyword(tag.dataset.keyword, tag);
    });

    // 绑定分类折叠事件
    container.querySelectorAll('.category-header').forEach(header => {
      header.onclick = () => {
        const category = header.parentElement;
        category.classList.toggle('collapsed');
      };
    });
  }

  // 渲染排除关键词
  function renderExcludeKeywords() {
    const container = document.getElementById('exclude-tags');
    if (!container) return;

    const allExclude = [...CONFIG.defaultExcludeKeywords];
    container.innerHTML = allExclude.map(kw => `
      <span class="exclude-tag ${excludeKeywords.has(kw) ? 'active' : ''}" data-keyword="${kw}">
        ${kw}
      </span>
    `).join('');

    // 绑定点击事件
    container.querySelectorAll('.exclude-tag').forEach(tag => {
      tag.onclick = () => toggleExcludeKeyword(tag.dataset.keyword, tag);
    });
  }

  // 切换筛选关键词
  function toggleKeyword(keyword, element) {
    if (selectedKeywords.has(keyword)) {
      selectedKeywords.delete(keyword);
      element.classList.remove('selected');
    } else {
      selectedKeywords.add(keyword);
      element.classList.add('selected');
    }
    saveCustomKeywords();
    updateSelectedCount();
  }

  // 切换排除关键词
  function toggleExcludeKeyword(keyword, element) {
    if (excludeKeywords.has(keyword)) {
      excludeKeywords.delete(keyword);
      element.classList.remove('active');
    } else {
      excludeKeywords.add(keyword);
      element.classList.add('active');
    }
    saveCustomKeywords();
  }

  // 全选关键词
  function selectAllKeywords() {
    for (const keywords of Object.values(CONFIG.presetCategories)) {
      keywords.forEach(kw => selectedKeywords.add(kw));
    }
    renderPresetCategories();
    saveCustomKeywords();
    updateSelectedCount();
  }

  // 清空关键词
  function clearAllKeywords() {
    selectedKeywords.clear();
    renderPresetCategories();
    saveCustomKeywords();
    updateSelectedCount();
  }

  // 更新已选数量显示
  function updateSelectedCount() {
    const total = selectedKeywords.size + customIncludeKeywords.length;
    updateStatus(`已选择 ${total} 个筛选关键词`);
  }

  // 添加自定义关键词
  function addCustomKeyword(type) {
    const inputId = type === 'include' ? 'custom-include-input' : 'custom-exclude-input';
    const input = document.getElementById(inputId);
    const keyword = input.value.trim();

    if (!keyword) return;

    if (type === 'include') {
      if (!customIncludeKeywords.includes(keyword)) {
        customIncludeKeywords.push(keyword);
      }
    } else {
      if (!customExcludeKeywords.includes(keyword)) {
        customExcludeKeywords.push(keyword);
      }
    }

    input.value = '';
    saveCustomKeywords();
    renderCustomKeywords();
  }

  // 删除自定义关键词
  function removeCustomKeyword(type, keyword) {
    if (type === 'include') {
      customIncludeKeywords = customIncludeKeywords.filter(k => k !== keyword);
    } else {
      customExcludeKeywords = customExcludeKeywords.filter(k => k !== keyword);
    }
    saveCustomKeywords();
    renderCustomKeywords();
  }

  // 渲染自定义关键词标签
  function renderCustomKeywords() {
    const includeContainer = document.getElementById('custom-include-tags');
    const excludeContainer = document.getElementById('custom-exclude-tags');

    if (includeContainer) {
      includeContainer.innerHTML = customIncludeKeywords.map(k =>
        `<span class="custom-tag include-tag">${escapeHtml(k)}<span class="tag-remove" data-type="include" data-keyword="${escapeHtml(k)}">×</span></span>`
      ).join('');

      // 绑定删除事件
      includeContainer.querySelectorAll('.tag-remove').forEach(el => {
        el.onclick = () => removeCustomKeyword('include', el.dataset.keyword);
      });
    }

    if (excludeContainer) {
      excludeContainer.innerHTML = customExcludeKeywords.map(k =>
        `<span class="custom-tag exclude-tag">${escapeHtml(k)}<span class="tag-remove" data-type="exclude" data-keyword="${escapeHtml(k)}">×</span></span>`
      ).join('');

      // 绑定删除事件
      excludeContainer.querySelectorAll('.tag-remove').forEach(el => {
        el.onclick = () => removeCustomKeyword('exclude', el.dataset.keyword);
      });
    }
  }

  // 切换标签页
  function switchTab(tabName) {
    // 更新标签按钮状态
    document.querySelectorAll('.filter-tab').forEach(tab => {
      tab.classList.toggle('active', tab.dataset.tab === tabName);
    });
    // 显示对应内容
    document.getElementById('tab-results').style.display = tabName === 'results' ? 'block' : 'none';
    document.getElementById('tab-keywords').style.display = tabName === 'keywords' ? 'block' : 'none';
  }

  // 切换暂停状态
  function togglePause() {
    isPaused = !isPaused;
    const pauseBtn = document.getElementById('filter-pause-btn');
    if (isPaused) {
      pauseBtn.textContent = '继续';
      updateStatus('⏸️ 已暂停，点击继续按钮恢复');
    } else {
      pauseBtn.textContent = '暂停';
      updateStatus('▶️ 继续收集中...', true);
    }
  }

  // 切换面板显示
  function togglePanel() {
    const panel = document.getElementById('linuxdo-filter-panel');
    panelVisible = !panelVisible;
    panel.style.display = panelVisible ? 'flex' : 'none';
  }

  // 更新状态
  function updateStatus(text, isLoading = false) {
    const status = document.getElementById('filter-status');
    status.innerHTML = isLoading ? `<span class="loading-spinner"></span> ${text}` : text;
  }

  // 判断帖子是否在时间范围内
  function isWithinDays(dateStr, days) {
    if (!dateStr) return false;
    const postDate = new Date(dateStr);
    const now = new Date();
    const diffTime = now - postDate;
    const diffDays = diffTime / (1000 * 60 * 60 * 24);
    return diffDays <= days;
  }

  // 解析相对时间
  function parseRelativeTime(text) {
    if (!text) return null;
    const now = new Date();

    if (text.includes('分钟') || text.includes('min')) {
      const mins = parseInt(text) || 1;
      return new Date(now - mins * 60 * 1000);
    }
    if (text.includes('小时') || text.includes('hour') || text.includes('h')) {
      const hours = parseInt(text) || 1;
      return new Date(now - hours * 60 * 60 * 1000);
    }
    if (text.includes('天') || text.includes('day') || text.includes('d')) {
      const days = parseInt(text) || 1;
      return new Date(now - days * 24 * 60 * 60 * 1000);
    }
    if (text.includes('周') || text.includes('week') || text.includes('w')) {
      const weeks = parseInt(text) || 1;
      return new Date(now - weeks * 7 * 24 * 60 * 60 * 1000);
    }
    if (text.includes('月') || text.includes('month') || text.includes('mon')) {
      const months = parseInt(text) || 1;
      return new Date(now - months * 30 * 24 * 60 * 60 * 1000);
    }

    // 尝试直接解析日期
    const parsed = new Date(text);
    return isNaN(parsed) ? null : parsed;
  }

  // 检查是否匹配关键词
  function matchesKeywords(text, keywords) {
    if (!text) return false;
    const lowerText = text.toLowerCase();
    return keywords.some(keyword => lowerText.includes(keyword.toLowerCase()));
  }

  // 收集页面上的帖子
  function collectPosts() {
    const posts = [];
    const daysLimit = parseInt(document.getElementById('filter-days')?.value || CONFIG.daysLimit);

    // Discourse 论坛的帖子选择器
    const topicRows = document.querySelectorAll('tr.topic-list-item, .topic-list-item, .latest-topic-list-item');

    topicRows.forEach(row => {
      try {
        // 获取标题
        const titleEl = row.querySelector('.title, .topic-title, a.title, .link-top-line a');
        const title = titleEl?.textContent?.trim() || '';
        const link = titleEl?.href || '';

        // 获取标签
        const tagEls = row.querySelectorAll('.discourse-tag, .badge-category, .category-name, .badge-wrapper');
        const tags = Array.from(tagEls).map(el => el.textContent.trim()).filter(Boolean);

        // 获取分类
        const categoryEl = row.querySelector('.category-name, .badge-category__name');
        const category = categoryEl?.textContent?.trim() || '';

        // 获取时间
        const timeEl = row.querySelector('.relative-date, time, .age, .post-activity');
        const timeText = timeEl?.textContent?.trim() || timeEl?.getAttribute('title') || '';
        const postDate = parseRelativeTime(timeText);

        // 获取回复数和浏览数
        const repliesEl = row.querySelector('.posts, .replies');
        const viewsEl = row.querySelector('.views, .num.views');
        const replies = repliesEl?.textContent?.trim() || '0';
        const views = viewsEl?.textContent?.trim() || '0';

        // 获取作者
        const authorEl = row.querySelector('.creator a, .posters a:first-child, .topic-creator');
        const author = authorEl?.textContent?.trim() || '';

        // 判断是否符合条件
        const allIncludeKeywords = [...selectedKeywords, ...customIncludeKeywords];
        const allExcludeKeywords = [...excludeKeywords, ...customExcludeKeywords];

        const matchesTags = matchesKeywords(tags.join(' ') + ' ' + category, allIncludeKeywords);
        const matchesTitle = matchesKeywords(title, allIncludeKeywords);
        const withinTime = postDate ? isWithinDays(postDate, daysLimit) : true; // 如果无法解析时间，默认包含

        // 检查是否包含排除关键词
        const shouldExclude = matchesKeywords(title + ' ' + tags.join(' '), allExcludeKeywords);

        if ((matchesTags || matchesTitle) && withinTime && title && link && !shouldExclude) {
          posts.push({
            title,
            link,
            tags: tags.length > 0 ? tags : [category].filter(Boolean),
            category,
            time: timeText,
            date: postDate,
            replies,
            views,
            author,
            matchType: matchesTags ? 'tag' : 'title'
          });
        }
      } catch (e) {
        console.error('解析帖子出错:', e);
      }
    });

    return posts;
  }

  // 自动滚动页面
  async function autoScroll(times) {
    for (let i = 0; i < times; i++) {
      if (!isCollecting) break;

      // 暂停检测
      while (isPaused && isCollecting) {
        await new Promise(resolve => setTimeout(resolve, 300));
      }
      if (!isCollecting) break;

      updateStatus(`正在滚动加载... (${i + 1}/${times})`, true);

      window.scrollTo({
        top: document.body.scrollHeight,
        behavior: 'smooth'
      });

      await new Promise(resolve => setTimeout(resolve, CONFIG.scrollDelay));
    }
  }

  // 开始收集
  async function startCollecting() {
    if (isCollecting) return;

    isCollecting = true;
    isPaused = false;
    filteredPosts = [];

    const startBtn = document.getElementById('filter-start-btn');
    const pauseBtn = document.getElementById('filter-pause-btn');
    startBtn.textContent = '收集中...';
    startBtn.disabled = true;
    pauseBtn.style.display = 'inline-block';
    pauseBtn.textContent = '暂停';

    const scrollTimes = parseInt(document.getElementById('filter-scrolls')?.value || CONFIG.maxScrolls);

    try {
      // 先收集当前页面的帖子
      updateStatus('正在分析当前页面...', true);
      let posts = collectPosts();
      filteredPosts = [...posts];
      renderResults();

      // 自动滚动加载更多
      await autoScroll(scrollTimes);

      // 再次收集
      updateStatus('正在整理结果...', true);
      posts = collectPosts();

      // 合并去重
      const seen = new Set(filteredPosts.map(p => p.link));
      posts.forEach(p => {
        if (!seen.has(p.link)) {
          filteredPosts.push(p);
          seen.add(p.link);
        }
      });

      // 按时间排序
      filteredPosts.sort((a, b) => {
        if (a.date && b.date) return b.date - a.date;
        return 0;
      });

      renderResults();
      updateStatus(`✅ 筛选完成！共找到 ${filteredPosts.length} 条符合条件的帖子`);

    } catch (e) {
      console.error('收集出错:', e);
      updateStatus('❌ 收集出错，请刷新页面重试');
    } finally {
      isCollecting = false;
      isPaused = false;
      startBtn.textContent = '重新筛选';
      startBtn.disabled = false;
      pauseBtn.style.display = 'none';
    }
  }

  // 渲染结果
  function renderResults() {
    const container = document.getElementById('filter-results');
    const countEl = document.getElementById('filter-count');

    if (filteredPosts.length === 0) {
      container.innerHTML = '<div class="filter-empty">暂无符合条件的帖子</div>';
      countEl.textContent = '共 0 条结果';
      return;
    }

    countEl.textContent = `共 ${filteredPosts.length} 条结果`;

    container.innerHTML = filteredPosts.map((post, index) => `
      <div class="filter-post-item">
        <div class="post-index">${index + 1}</div>
        <div class="post-content">
          <a href="${post.link}" target="_blank" class="post-title">${escapeHtml(post.title)}</a>
          <div class="post-meta">
            <span class="post-tags">${post.tags.map(t => `<span class="post-tag">${escapeHtml(t)}</span>`).join('')}</span>
            <span class="post-time">📅 ${escapeHtml(post.time)}</span>
            <span class="post-stats">💬 ${post.replies} | 👁 ${post.views}</span>
          </div>
        </div>
      </div>
    `).join('');
  }

  // HTML转义
  function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }

  // 导出结果
  function exportResults() {
    if (filteredPosts.length === 0) {
      alert('暂无结果可导出');
      return;
    }

    const markdown = `# Linux.do 精选帖子\n\n筛选时间：${new Date().toLocaleString()}\n共 ${filteredPosts.length} 条结果\n\n---\n\n` +
      filteredPosts.map((post, i) =>
        `### ${i + 1}. ${post.title}\n- 链接：${post.link}\n- 标签：${post.tags.join(', ')}\n- 时间：${post.time}\n- 回复/浏览：${post.replies}/${post.views}\n`
      ).join('\n');

    const blob = new Blob([markdown], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `linuxdo-精选帖子-${new Date().toISOString().split('T')[0]}.md`;
    a.click();
    URL.revokeObjectURL(url);
  }

  // 初始化
  async function init() {
    // 确保只在主页面运行
    if (window.self !== window.top) return;

    // 加载自定义关键词
    await loadCustomKeywords();

    createFloatButton();
    createPanel();

    console.log('🎯 Linux.do 帖子筛选器已加载');
  }

  // 等待页面加载完成
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
