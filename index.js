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

function fontPanel(host, prefs, save) {
    const fields = [
        ['chat','聊天正文',16,12,32], ['input','输入框',16,12,28],
        ['ui','界面控件',14,11,21], ['role','角色列表',14,11,24],
        ['note','辅助文字',12,10,20]
    ];
    const box = document.createElement('dialog');
    box.id='ls-fonts';
    box.innerHTML='<div class="ls-font-heading"><strong>字号设置</strong><button type="button" aria-label="关闭" id="ls-font-close">×</button></div>'+
        fields.map(([key,name,,min,max])=>'<label>'+name+'<input id="ls-size-'+key+'" type="range" min="'+min+'" max="'+max+'" step="1"><output id="ls-val-'+key+'"></output></label>').join('')+
        '<div class="ls-font-heading"><button type="button" id="ls-reset">恢复默认</button><button type="button" id="ls-done">完成</button></div>';
    host.append(box);
    const get=id=>document.getElementById(id);
    function sync(reset=false){
        for(const [key,,base,min,max] of fields){
            const range=get('ls-size-'+key);
            const value=reset || !Number.isInteger(prefs[key]) ? base : Math.min(max,Math.max(min,prefs[key]));
            range.value=value;
            function update(){
                prefs[key]=Number(range.value);
                host.style.setProperty('--ls-size-'+key,range.value+'px');
                get('ls-val-'+key).textContent=range.value+' px';
            }
            range.oninput=()=>{update();save()};
            update();
        }
    }
    sync();
    get('ls-reset').onclick=()=>{sync(true);save()};
    get('ls-font-close').onclick=get('ls-done').onclick=()=>box.close();
    get('ls-aa').onclick=()=>box.open?box.close():box.show();
    document.addEventListener('pointerdown',e=>{
        if(box.open && !box.contains(e.target) && !get('ls-aa').contains(e.target))box.close();
    });
    document.addEventListener('keydown',e=>{if(box.open && e.key==='Escape')box.close()});
}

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
        <button id="ls-mask" aria-label="收起侧栏"></button>
        <aside id="ls-aside">
          <div id="ls-title"><small>CHAPTER　01　───</small><div>湖畔来信</div></div>
          <div id="ls-dock">
            <div class="ls-tabs"><button id="ls-cards">角色卡</button><button id="ls-history">聊天</button>
              <button id="ls-admin">管理</button><button id="ls-plus" title="新建聊天" aria-label="新建聊天">＋</button><button id="ls-collapse" title="收起角色栏">‹</button></div>
            <input id="ls-filter" type="search" aria-label="搜索角色或聊天" autocomplete="off">
            <div id="ls-controls"><div id="ls-sortbar"><button id="ls-tag-toggle">标签筛选 ⌄</button>
            <select id="ls-sort" aria-label="角色排序"><option value="recent">最近聊天</option><option value="sessions">最常使用</option><option value="messages">消息最多</option><option value="added">最新添加</option><option value="favorite">收藏优先</option><option value="name">名称排序</option></select></div><div id="ls-tags" hidden></div></div>
            <div id="ls-list"></div><div id="ls-foot"></div>
          </div>
        </aside>`;
    const header = node('div');
    header.id = 'ls-head';
    header.innerHTML = `<button id="ls-menu" aria-label="展开角色侧栏">☰</button>
      <div id="ls-face"></div><div id="ls-identity"><strong></strong><small></small></div>
      <button id="ls-aa" title="字号设置" aria-label="字号设置">Aa</button><button id="ls-profile" title="角色管理"><i class="fa-regular fa-user"></i></button>
      <button id="ls-records" title="管理聊天"><i class="fa-regular fa-comments"></i></button>
      <button id="ls-exit" title="恢复酒馆原界面">原界面</button>`;
    document.body.append(panel);
    sheld.insertBefore(header, byId('chat'));
    const switcher = node('button', '湖畔来信 · 启用 V2', 'menu_button');
    switcher.id = 'ls-enable';
    const settings=node('details');
    settings.id='ls-settings';
    settings.innerHTML='<summary>湖畔来信 · V2.3</summary><div id="ls-switch"><button data-mode="0">☾ 01 极简毛玻璃</button><button data-mode="1">☀ 03 日系清透</button></div>';
    settings.append(switcher);
    (byId('extensions_settings') || byId('extensions_settings2') || document.body).prepend(settings);
    const list = byId('ls-list'), search = byId('ls-filter');
    let history = false, token = 0, busy = false, chats = [], status = '';
    let previousMedia, suspended;
    const root = document.body;
    const close = () => root.classList.remove('ls-open');
    const validChar = c => !c.groupId && c.characters[c.characterId];
    const controls = byId('ls-controls'), sort = byId('ls-sort'), tags = byId('ls-tags');
    cfg.sort ??= 'recent';
    cfg.filters ??= [];
    sort.value = cfg.sort;
    const stats = new Map(), activity = new Map();
    let scan = 0, progress = '';
    const time = value => Number(value) || Date.parse(value) || 0;
    const favorite = ch => ch.fav === true || ch.fav === 'true';
    function library(c) {
        const map = new Map((c.tags || []).map(t => [String(t.id), t.name]));
        return c.characters.map((char, id) => {
            if (!char?.name) return null;
            const key = char.avatar;
            const labels = (c.tagMap?.[key] || []).map(x => map.get(String(x))).filter(Boolean);
            const info = stats.get(key);
            const recent = Math.max(time(char.date_last_chat),activity.get(key)||0,info?.recent||0);
            return { char,id,labels,recent,added:time(char.date_added)||time(char.create_date),
                sessions:info?.sessions ?? -1, messages:info?.messages ?? -1, favorite:Number(favorite(char)) };
        }).filter(Boolean);
    }
    function sorted(c) {
        const rows = library(c);
        const names = [...new Set(rows.flatMap(r => r.labels))].sort((a,b)=>a.localeCompare(b,'zh'));
        const selected = new Set(cfg.filters.filter(v => v === '@fav' || names.includes(v)));
        tags.replaceChildren();
        for (const key of ['', '@fav', ...names]) {
            const b = node('button',key === '@fav' ? '★ 收藏' : key || '全部');
            b.setAttribute('aria-pressed', String(key ? selected.has(key) : !selected.size));
            b.onclick = () => {
                if (!key) selected.clear();
                else if (selected.has(key)) selected.delete(key);
                else selected.add(key);
                cfg.filters = [...selected];
                context().saveSettingsDebounced();
                render();
            };
            tags.append(b);
        }
        byId('ls-tag-toggle').textContent = '标签筛选' + (selected.size ? ' · '+selected.size : '') + ' ⌄';
        const normal = [...selected].filter(v=>v!=='@fav');
        return rows.filter(r=>(!selected.has('@fav') || r.favorite) && (!normal.length || normal.some(t=>r.labels.includes(t))))
            .sort((a,b)=>(cfg.sort==='name' ? a.char.name.localeCompare(b.char.name,'zh') : b[cfg.sort]-a[cfg.sort]) || b.recent-a.recent || a.id-b.id);
    }
    async function loadCounts() {
        const generation = ++scan;
        progress = '';
        if (!cfg.active || history || !['messages','sessions'].includes(cfg.sort)) return;
        const pending = library(context()).filter(r => r.char.avatar && !stats.has(r.char.avatar));
        if (!pending.length) return;
        let done = 0;
        progress = ' · 统计中';
        try {
            const { getPastCharacterChats } = await import('../../../../script.js');
            async function worker() {
                while (generation===scan && pending.length) {
                    const {char,id} = pending.shift();
                    const key = char.avatar;
                    if (context().characters[id]?.avatar !== key) continue;
                    const data = await getPastCharacterChats(id);
                    if (generation !== scan || context().characters[id]?.avatar !== key) return;
                    stats.set(key,{sessions:data.length,messages:data.reduce((sum,x)=>sum+(Number(x.chat_items)||0),0),
                        recent:data.reduce((v,x)=>Math.max(v,time(x.last_mes)),0)});
                    if (++done % 10 === 0) { progress=' · 剩余 '+pending.length; render(); }
                }
            }
            await Promise.all([worker(),worker()]);
            if (generation===scan) {progress='';render();}
        } catch { if(generation===scan){++scan;progress=' · 统计未完成';render();} }
    }
    sort.onchange=()=>{cfg.sort=sort.value;context().saveSettingsDebounced();loadCounts();render();};
    byId('ls-tag-toggle').onclick=()=>{tags.hidden=!tags.hidden;};
    fontPanel(root,cfg.fonts ??= {},()=>context().saveSettingsDebounced());
    const bar=byId('top-settings-holder');
    const expand=node('button');
    expand.id='ls-expand';
    expand.innerHTML='<i class="fa-solid fa-bars"></i><span>收起菜单</span>';
    expand.title='展开或收起菜单';
    header.prepend(expand);
    cfg.wide=false;
    const mobile=()=>matchMedia('(max-width:1070px)').matches;
    function navState(){
        root.classList.toggle('ls-wide',!!cfg.wide && cfg.active);
        root.classList.toggle('ls-folded',!!cfg.folded && cfg.active);
        expand.setAttribute('aria-expanded',String(!!cfg.wide));
    }
    function labelBar(){
        for(const toggle of bar.querySelectorAll(':scope > .drawer > .drawer-toggle')){
            const icon=toggle.querySelector('.drawer-icon');
            const name=icon?.title || toggle.title || icon?.getAttribute('aria-label');
            if(name) toggle.dataset.lsLabel=name;
        }
    }
    labelBar();
    new MutationObserver(labelBar).observe(bar,{childList:true});
    expand.onclick=()=>{cfg.wide=!cfg.wide;close();navState();context().saveSettingsDebounced();};
    bar.addEventListener('click',e=>{
        if(cfg.active && mobile() && e.target.closest('.drawer-toggle')){cfg.wide=false;close();navState();}
    });
    function toggleLibrary(){
        if(mobile()){cfg.wide=false;root.classList.toggle('ls-open');}
        else cfg.folded=!cfg.folded;
        navState();context().saveSettingsDebounced();refresh();
    }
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
        navState();
        root.classList.toggle('ls-active', cfg.active);
        syncTools();
        if(!cfg.active && byId('ls-fonts').open)byId('ls-fonts').close();
        root.classList.toggle('ls-day', cfg.active && cfg.day);
        switcher.textContent = cfg.active ? '湖畔来信 · 恢复原界面' : '湖畔来信 · 启用 V2';
        if (cfg.active) {
            suspend();
            if (!byId('ls-scene').childElementCount) drawScene(byId('ls-scene'));
            settings.querySelectorAll('[data-mode]').forEach(b => b.setAttribute('aria-pressed', String(Boolean(+b.dataset.mode) === !!cfg.day)));
            loadCounts();refresh();
        } else {
            ++token; ++scan;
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
        controls.hidden=history;
        const rows = history ? chats : sorted(c);
        const results = rows.filter(r => String(history ? r.file_name : r.char.name).toLowerCase().includes(q));
        let page = 0;
        function more() {
            for (const row of results.slice(page, page + 50)) {
                const char = history ? active : row.char;
                const title = history ? row.file_name.replace(/\.jsonl$/i, '') : char.name;
                const btn = node('button', '', 'ls-row');
                const labels = node('span');
                const sub = history ? (row.chat_items ?? '–') + ' 条消息' : [favorite(char)?'★':'',row.labels.slice(0,2).join(' / '),cfg.sort==='sessions' ? (row.sessions<0?'…':row.sessions+' 段聊天') : cfg.sort==='messages' ? (row.messages<0?'…':row.messages+' 条消息') : row.recent ? new Date(row.recent).toLocaleDateString() : '暂无聊天'].filter(Boolean).join(' · ');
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
        if (!results.length) list.append(node('p', status || (q || (!history && cfg.filters.length) ? '没有匹配结果' : '暂无记录')));
        byId('ls-foot').textContent = history ? '聊天记录 · ' + results.length : '角色库 · ' + results.length + progress;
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
    byId('ls-menu').onclick = byId('ls-collapse').onclick = toggleLibrary;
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
        loadCounts();
        refresh();
    };
    search.oninput = render;
    settings.querySelectorAll('[data-mode]').forEach(btn => btn.onclick = () => {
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
    for(const name of ['MESSAGE_SENT','MESSAGE_RECEIVED','MESSAGE_DELETED','CHAT_DELETED','CHAT_CREATED']){
        const event=ctx.eventTypes[name];
        if(event) ctx.eventSource.on(event,()=>{
            const c=context(), ch=validChar(c);
            if(!cfg.active || !ch) return;
            if(name==='MESSAGE_SENT'||name==='MESSAGE_RECEIVED') activity.set(ch.avatar,Date.now());
            stats.delete(ch.avatar);
            if(!history){loadCounts();render();}
        });
    }
    // Keep injected tools in their original DOM order so their listeners survive.
    // Mark the plugin wrappers without cloning controls or losing their listeners.
    function sizeTools() {
        const left=byId('leftSendForm');
        for(const id of ['options_button','extensionsMenuButton']){
            const control=byId(id);
            if(left && control && control.parentElement===byId('rightSendForm') && control.parentElement){
                const origin=document.createComment('lakeside-control');
                control.before(origin);
                toolOrigins.set(control,origin);
                left.append(control);
            }
        }
        const groups=new Set();
        for(const item of form.querySelectorAll('button, .menu_button, [role=button], div, span, a')){
            if(item.closest('#ls-tools, #qr--bar, #leftSendForm, #rightSendForm, [hidden]')) continue;
            if(!/^(格式补全|梦鲸思客设置)$/.test(item.textContent.replace(/\s/g,'')))continue;
            let wrapper=item;
            while(wrapper.parentElement!==form && wrapper.parentElement.id!=='nonQRFormItems'){
                wrapper=wrapper.parentElement;
            }
            if(!wrapper.querySelector('textarea,form,#send_but')) groups.add(wrapper);
        }
        if(!groups.size)return;
        let strip=byId('ls-tools');
        if(!strip){
            strip=node('div');
            strip.id='ls-tools';
            form.insertBefore(strip,byId('nonQRFormItems')?.parentElement===form?byId('nonQRFormItems'):null);
        }
        for(const group of groups){
            const marker=document.createComment('lakeside');
            group.before(marker);
            toolOrigins.set(group,marker);
            strip.append(group);
        }
    }
    function syncTools(){
        if(!form)return;
        if(cfg.active){sizeTools();return;}
        for(const [group,marker] of toolOrigins){
            if(group.isConnected && marker.isConnected)marker.replaceWith(group);
            else marker.remove();
        }
        toolOrigins.clear();
        byId('ls-tools')?.remove();
    }
    const form=byId('send_form'), toolOrigins=new Map();
    if(form)new MutationObserver(()=>{if(cfg.active)sizeTools()}).observe(form,{childList:true,subtree:true});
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
