import { drawScene } from './scene.js';

const context = () => SillyTavern.getContext();
const byId = id => document.getElementById(id);
const node = (tag, text, cls) => {
    const item = document.createElement(tag);
    if (text) item.textContent = text;
    if (cls) item.className = cls;
    return item;
};
const notify = msg => window.toastr?.info(msg, '湖畔来信');

function mount() {
    if (byId('ls-panel')) return;
    const ctx = context();
    const sheld = byId('sheld');
    if (!sheld || !byId('chat') || !byId('top-settings-holder')) return;
    const cfg = ctx.extensionSettings.lakesideV2 ??= { active: true, day: false };
    const panel = node('div');
    panel.id = 'ls-panel';
    panel.innerHTML = `
        <div id="ls-scene" aria-hidden="true"></div>
        <div id="ls-brand"><i class="fa-solid fa-wine-glass"></i> SillyTavern</div>
        <div id="ls-switch"><button data-mode="0">☾　01 极简毛玻璃</button><button data-mode="1">☀　03 日系清透</button></div>
        <button id="ls-mask" aria-label="收起侧栏"></button>
        <aside id="ls-aside">
          <div id="ls-title"><small>CHAPTER　01　───</small><div>湖畔来信</div></div>
          <div id="ls-dock">
            <div class="ls-tabs"><button id="ls-cards">角色卡</button><button id="ls-history">聊天</button>
              <button id="ls-admin">管理</button><button id="ls-plus" title="新建聊天" aria-label="新建聊天">＋</button></div>
            <input id="ls-filter" type="search" aria-label="搜索角色或聊天" autocomplete="off">
            <div id="ls-list"></div><div id="ls-foot"></div>
          </div>
        </aside>`;
    const header = node('div');
    header.id = 'ls-head';
    header.innerHTML = `<button id="ls-menu" aria-label="展开角色侧栏">☰</button>
      <div id="ls-face"></div><div id="ls-identity"><strong></strong><small></small></div>
      <button id="ls-profile" title="角色管理"><i class="fa-regular fa-user"></i></button>
      <button id="ls-records" title="管理聊天"><i class="fa-regular fa-comments"></i></button>
      <button id="ls-exit" title="恢复酒馆原界面">原界面</button>`;
    document.body.append(panel);
    sheld.insertBefore(header, byId('chat'));
    const switcher = node('button', '湖畔来信 · 启用 V2', 'menu_button');
    switcher.id = 'ls-enable';
    (byId('extensions_settings') || byId('extensions_settings2') || document.body).prepend(switcher);
    const list = byId('ls-list'), search = byId('ls-filter');
    let history = false, token = 0, busy = false, chats = [], status = '';
    let previousMedia, suspended;
    const root = document.body;
    const close = () => root.classList.remove('ls-open');
    const validChar = c => !c.groupId && c.characters[c.characterId];
    function suspend() {
        const style = byId('custom-style');
        if (!style || suspended === style) return;
        previousMedia = style.getAttribute('media');
        suspended = style;
        style.media = 'not all';
    }
    function restore() {
        if (suspended) {
            if (previousMedia === null) suspended.removeAttribute('media');
            else suspended.media = previousMedia;
            suspended = null;
        }
    }
    function apply(save = true) {
        close();
        root.classList.toggle('ls-active', cfg.active);
        root.classList.toggle('ls-day', cfg.active && cfg.day);
        switcher.textContent = cfg.active ? '湖畔来信 · 恢复原界面' : '湖畔来信 · 启用 V2';
        if (cfg.active) {
            suspend();
            if (!byId('ls-scene').childElementCount) drawScene(byId('ls-scene'));
            panel.querySelectorAll('[data-mode]').forEach(b => b.setAttribute('aria-pressed', String(Boolean(+b.dataset.mode) === !!cfg.day)));
            refresh();
        } else {
            ++token;
            restore();
            list.replaceChildren();
        }
        if (save) context().saveSettingsDebounced();
    }
    function avatar(c) {
        if (!c?.avatar || c.avatar === 'none') return node('span', '✧', 'ls-initial');
        const img = node('img');
        img.alt = '';
        img.loading = 'lazy';
        img.onerror = () => img.replaceWith(node('span', '✧', 'ls-initial'));
        img.src = context().getThumbnailUrl('avatar', c.avatar);
        return img;
    }
    async function select(action) {
        const c = context();
        if (busy || (typeof c.isGenerating === 'function' ? c.isGenerating() : c.isGenerating)) {
            notify('请等待当前回复或切换完成。');
            return;
        }
        busy = true;
        try {
            await action(c);
            close();
            refresh();
        } catch {
            notify('打开失败，请使用顶部的原生角色管理。');
        } finally { busy = false; }
    }
    function render() {
        const c = context();
        const active = validChar(c);
        const q = search.value.trim().toLowerCase();
        list.replaceChildren();
        const rows = history ? chats : c.characters.map((char, id) => ({ char, id }))
            .filter(r => r.char?.name)
            .sort((a,b) => Number(!!b.char.fav) - Number(!!a.char.fav));
        const results = rows.filter(r => String(history ? r.file_name : r.char.name).toLowerCase().includes(q));
        let page = 0;
        function more() {
            for (const row of results.slice(page, page + 50)) {
                const char = history ? active : row.char;
                const title = history ? row.file_name.replace(/\.jsonl$/i, '') : char.name;
                const btn = node('button', '', 'ls-row');
                const labels = node('span');
                const sub = history ? (row.chat_items ?? '–') + ' 条消息' : (char.fav ? '★ 收藏' : '角色卡');
                labels.append(node('b', title), node('small', sub));
                btn.title = title;
                btn.append(avatar(char), labels);
                btn.classList.toggle('ls-picked', history ? title === c.getCurrentChatId() : char === active);
                btn.onclick = () => select(async live => {
                    if (live.characters[row.id] !== char && !row.file_name) return refresh();
                    if (row.file_name) {
                        if (validChar(live) !== char) return refresh();
                        if (title !== live.getCurrentChatId()) await live.openCharacterChat(title);
                    } else if (validChar(live) !== char) await live.selectCharacterById(row.id);
                });
                list.append(btn);
            }
            page += 50;
            if (page < results.length) {
                const next = node('button', '加载更多');
                next.onclick = () => { next.remove(); more(); };
                list.append(next);
            }
        }
        more();
        if (!results.length) list.append(node('p', status || (q ? '没有匹配结果' : '暂无记录')));
        byId('ls-foot').textContent = history ? '聊天记录 · ' + results.length : '角色库 · ' + results.length;
    }
    async function refresh() {
        const run = ++token;
        if (!cfg.active) return;
        const c = context(), char = validChar(c);
        byId('ls-face').replaceChildren(avatar(char));
        header.querySelector('strong').textContent = char?.name || (c.groupId ? c.name2 : '湖畔来信');
        header.querySelector('small').textContent = c.getCurrentChatId() || '选择角色，开始聊天';
        byId('ls-cards').setAttribute('aria-pressed', String(!history));
        byId('ls-history').setAttribute('aria-pressed', String(history));
        search.placeholder = history ? '搜索当前角色的聊天…' : '搜索角色…';
        chats = [];
        status = '';
        if (history) {
            status = char ? '正在读取聊天…' : c.groupId ? '群聊请点击管理' : '请先选择一张角色卡';
            render();
            if (!char) return;
            try {
                const { getPastCharacterChats } = await import('../../../../script.js');
                const data = await getPastCharacterChats(c.characterId);
                if (run !== token || validChar(context()) !== char) return;
                chats = data.filter(x => typeof x?.file_name === 'string');
                status = '还没有历史聊天';
            } catch {
                if (run !== token) return;
                status = '请点「管理」打开原生聊天记录';
            }
        }
        render();
    }
    function native(selector) {
        close();
        const el = document.querySelector(selector);
        if (el) el.click();
        else notify('请从酒馆原生菜单打开此功能。');
    }
    const profile = () => native('#rightNavDrawerIcon, #rightNavHolder .drawer-icon, #rightNavHolder .drawer-toggle');
    const records = () => native('#option_select_chat');
    const toggle = () => { cfg.active = !cfg.active; apply(); };
    switcher.onclick = byId('ls-exit').onclick = toggle;
    byId('ls-mask').onclick = close;
    byId('ls-menu').onclick = () => { root.classList.toggle('ls-open'); refresh(); };
    byId('ls-profile').onclick = profile;
    byId('ls-records').onclick = records;
    byId('ls-admin').onclick = () => history ? records() : profile();
    byId('ls-plus').onclick = () => {
        const c = context();
        if (!validChar(c) && !c.groupId) return notify('请先选择角色。');
        native('#option_start_new_chat');
    };
    for (const id of ['ls-history','ls-cards']) byId(id).onclick = () => {
        history = id === 'ls-history';
        search.value = '';
        refresh();
    };
    search.oninput = render;
    panel.querySelectorAll('[data-mode]').forEach(btn => btn.onclick = () => {
        cfg.day = !!+btn.dataset.mode;
        apply();
    });
    document.addEventListener('keydown', e => {
        if (e.key === 'Escape') close();
        if (e.altKey && e.shiftKey && e.code === 'KeyL' && !e.repeat) toggle();
    });
    for (const name of ['CHAT_CHANGED','CHARACTER_DELETED','CHARACTER_EDITED','CHARACTER_CREATED','CHAT_DELETED','CHAT_RENAMED']) {
        const event = ctx.eventTypes[name];
        if (event) ctx.eventSource.on(event, () => { if (cfg.active) refresh(); });
    }
    // Keep injected tools in their original DOM order so their listeners survive.
    function sizeTools() {
        const form = byId('send_form');
        if (!form) return;
        for (const item of form.children) {
            if (item.id === 'nonQRFormItems' || item.id === 'qr--bar') continue;
            const label = item.textContent.trim();
            if (label.length && label.length < 28 && !item.querySelector('textarea,input,select,form')) {
                item.classList.add('ls-plugin-row');
            }
        }
    }
    const form = byId('send_form');
    if (form) {
        sizeTools();
        new MutationObserver(sizeTools).observe(form, {childList:true});
    }
    // Let the welcome panel start at its heading. Never reset a real conversation.
    const chat = byId('chat');
    let welcome = null;
    function checkHome() {
        if (!cfg.active) return;
        if (welcome?.isConnected) return;
        const page = chat.querySelector('.welcomePanel');
        if (!page || page === welcome) return;
        welcome = page;
        const position = () => {
            const c = context();
            if (cfg.active && !validChar(c) && !c.groupId && page.isConnected && !c.chat.some(m => m.is_user)) chat.scrollTop = 0;
        };
        requestAnimationFrame(position);
        setTimeout(position, 250);
    }
    new MutationObserver(checkHome).observe(chat, {childList:true,subtree:true});
    apply(false);
    checkHome();
}
const initial = context();
initial.eventSource.on(initial.eventTypes.APP_READY, () => { setTimeout(mount, 0); });
