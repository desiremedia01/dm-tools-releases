/* Premiere panel layout (2026-12-01).
   Rearranges the existing buttons into grouped cards and adds a visible
   result banner. Buttons are MOVED, never recreated, so every listener bound
   by the other modules keeps working. After Effects is left untouched. */
(function () {
    'use strict';

    /* A file dropped on the panel must never navigate the panel away from
       index.html. The AI Video dropzone keeps handling its own drops. */
    function insideDropzone(node) {
        return !!(node && node.closest && node.closest('#vgDropzone, .vg-dropzone'));
    }
    window.addEventListener('dragover', function (e) { if (!insideDropzone(e.target)) e.preventDefault(); });
    window.addEventListener('drop', function (e) { if (!insideDropzone(e.target)) e.preventDefault(); });

    var ICONS = {
        clock: '<circle cx="8" cy="8" r="6"/><path d="M8 4.5V8l2.5 1.5"/>',
        spark: '<path d="M8 1.5l1.6 4.9 4.9 1.6-4.9 1.6L8 14.5l-1.6-4.9L1.5 8l4.9-1.6z"/>',
        grade: '<circle cx="6" cy="6.5" r="3.5"/><circle cx="10" cy="6.5" r="3.5"/><circle cx="8" cy="10" r="3.5"/>',
        sliders: '<path d="M2 4h12M2 8h12M2 12h12"/><circle cx="5" cy="4" r="1.6" fill="#202020"/><circle cx="11" cy="8" r="1.6" fill="#202020"/><circle cx="7" cy="12" r="1.6" fill="#202020"/>',
        wave: '<path d="M2 8h1.5M5 5v6M7.5 3v10M10 5.5v5M12.5 7v2"/>',
        low: '<path d="M2 5h6c2 0 3 6 6 6"/>',
        mic: '<rect x="6" y="2" width="4" height="7" rx="2"/><path d="M3.5 7.5a4.5 4.5 0 009 0M8 12v2"/>',
        stab: '<rect x="3" y="4" width="10" height="8" rx="1"/><path d="M1 6.5v3M15 6.5v3"/>',
        proxy: '<rect x="2" y="3" width="8" height="6" rx="1"/><rect x="6" y="7" width="8" height="6" rx="1"/>',
        reel: '<rect x="5" y="2" width="6" height="12" rx="1"/><path d="M2 5v6M14 5v6"/>',
        exp: '<path d="M8 10V2M5 5l3-3 3 3M3 10v3.5h10V10"/>',
        still: '<rect x="2" y="3.5" width="12" height="9" rx="1"/><circle cx="8" cy="8" r="2.3"/>'
    };
    /* sel = how to find the existing button; hint = what the tool works on,
       taken from each button's approved data-help text. */
    var GROUPS = [
        {title: 'AI Video', tools: [
            {sel: '#vgModeTimelapse', icon: 'clock', hint: 'Source image'},
            {sel: '#vgModeO1Edit', icon: 'spark', hint: 'In to Out'}]},
        {title: 'Color', tools: [
            {sel: '[data-action="prColorGrade"]', icon: 'grade', hint: 'Selected clips'},
            {sel: '#prLumetri', icon: 'sliders', hint: 'Selected clip'}]},
        {title: 'Audio', tools: [
            {sel: '[data-action="soundboard"]', icon: 'wave', hint: 'At playhead'},
            {sel: '[data-action="prLowpass"]', icon: 'low', hint: 'Selected audio'},
            {sel: '#prEnhanceSpeech', icon: 'mic', hint: 'Selected audio'}]},
        {title: 'Clip', tools: [
            {sel: '[data-action="prWarpStabilizer"]', icon: 'stab', hint: 'Selected clips'},
            {sel: '#prMakeProxies', icon: 'proxy', hint: 'Project selection'},
            {sel: '#prReelsFolder', icon: 'reel', hint: 'Selected folder'}]},
        {title: 'Export', wide: true, tools: [
            {sel: '#prQuickExport', icon: 'exp', hint: 'In to Out'},
            {sel: '#prQuickStill', icon: 'still', hint: 'Playhead frame'}]}
    ];

    function el(tag, cls, text) {
        var node = document.createElement(tag);
        if (cls) node.className = cls;
        if (text) node.textContent = text;
        return node;
    }
    function icon(name) {
        return '<svg aria-hidden="true" class="tool-icon" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.4" viewBox="0 0 16 16">' + ICONS[name] + '</svg>';
    }
    function hostName() {
        try { if (typeof HOST !== 'undefined' && HOST) return HOST; } catch (e) {}
        try { return new CSInterface().getHostEnvironment().appName; } catch (e2) {}
        return '';
    }

    var built = false;
    function build() {
        if (built) return true;
        var host = hostName();
        if (!host) return false;
        built = true;
        if (host !== 'PPRO') return true;
        var pr = document.getElementById('prSection');
        if (!pr) return true;
        try { layout(pr); } catch (e) {
            // Never leave a half-built panel: without the class the old CSS applies.
            document.body.classList.remove('dm2');
            try { console.error('DM Tools layout failed', e); } catch (e3) {}
        }
        return true;
    }

    function layout(pr) {
        // Resolve every button first; if one is missing, keep the old layout.
        var missing = [];
        GROUPS.forEach(function (g) {
            g.tools.forEach(function (t) {
                t.node = document.querySelector(t.sel);
                if (!t.node) missing.push(t.sel);
            });
        });
        var shortcuts = pr.querySelector('.framing-shortcuts');
        if (!shortcuts) missing.push('.framing-shortcuts');
        if (missing.length) throw new Error('missing ' + missing.join(', '));

        // Framing row on top.
        var framing = el('div', 'dm2-framing');
        framing.appendChild(el('span', 'dm2-label', 'Framing'));
        framing.appendChild(shortcuts);
        var fill = shortcuts.querySelector('[data-action="prFill"]');
        var align = shortcuts.querySelector('[data-action="prAlign"]');
        if (fill) fill.appendChild(el('span', '', 'Fill'));
        if (align) align.appendChild(el('span', '', 'Centre'));
        var undo = shortcuts.querySelector('#prTransformUndo'); // not in the document yet at this point
        if (undo) { undo.textContent = ''; undo.appendChild(el('span', '', '↶ Undo')); }
        // Reset sits where the Framing undo used to be.
        var reset = el('button', 'btn framing-shortcut');
        reset.type = 'button'; reset.id = 'prTransformReset';
        reset.setAttribute('aria-label', 'Reset Position and Scale');
        reset.setAttribute('data-help', 'Select one video clip to put Position back in the centre and Scale back to 100%.');
        reset.setAttribute('data-dm2-name', 'Reset');
        reset.innerHTML = '<svg aria-hidden="true" fill="none" height="16" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" viewBox="0 0 24 24" width="16"><path d="M4 12a8 8 0 1 0 2.6-5.9"></path><path d="M4 4v5h5"></path></svg><span>Reset</span>';
        reset.addEventListener('click', function () { if (window.DmClipPosition && window.DmClipPosition.reset) window.DmClipPosition.reset(); });
        var position = shortcuts.querySelector('#prPosition');
        (position || shortcuts).appendChild(reset);
        pr.insertBefore(framing, pr.firstChild);
        var note = document.getElementById('prPositionNote');
        if (note) pr.insertBefore(note, framing.nextSibling);

        // Tool cards.
        var grid = el('div', 'dm2-grid');
        GROUPS.forEach(function (g) {
            var card = el('div', 'dm2-card' + (g.wide ? ' dm2-card--wide' : ''));
            card.appendChild(el('div', 'dm2-card-title', g.title));
            var list = el('div', 'dm2-list');
            g.tools.forEach(function (t) {
                var name = (t.node.textContent || '').replace(/\s+/g, ' ').replace(/^\s+|\s+$/g, '');
                t.node.textContent = '';
                t.node.insertAdjacentHTML('beforeend', icon(t.icon));
                t.node.appendChild(el('span', 'dm2-name', name));
                t.node.appendChild(el('span', 'dm2-hint', t.hint));
                t.node.classList.add('dm2-tool');
                t.node.setAttribute('data-dm2-name', name);
                list.appendChild(t.node);
            });
            card.appendChild(list);
            grid.appendChild(card);
        });
        pr.appendChild(grid);

        // Collect Files beside Report bug.
        var collect = document.querySelector('#collectBar .collect-btn');
        var bug = document.getElementById('reportBugBtn');
        if (collect && bug && bug.parentNode) {
            collect.setAttribute('data-dm2-name', 'Collect Files');
            bug.parentNode.insertBefore(collect, bug);
        }
        var dl = document.getElementById('prMusicDownload');
        if (dl) dl.setAttribute('data-dm2-name', 'Download Audio');
        if (fill) fill.setAttribute('data-dm2-name', 'Fill');
        if (align) align.setAttribute('data-dm2-name', 'Centre');

        document.body.classList.add('dm2');
        banner();
        labelHeaderUndo();
        tagDialogs();
    }

    /* Result banner: every success or error already goes through setStatus,
       so wrapping it shows the outcome at the top of the panel and marks the
       button that was clicked. */
    function banner() {
        var header = document.querySelector('.header');
        if (!header || typeof window.setStatus !== 'function') return;
        var box = el('div', 'dm2-banner');
        box.setAttribute('role', 'status');
        box.innerHTML = '<svg aria-hidden="true" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.4" viewBox="0 0 16 16"></svg>' +
            '<div class="dm2-banner-text"><b></b><span></span></div>' +
            '<button aria-label="Dismiss" class="dm2-banner-x" type="button">×</button>';
        header.parentNode.insertBefore(box, header.nextSibling);
        var glyph = box.querySelector('svg'), title = box.querySelector('b'), text = box.querySelector('span');
        var last = null, lastAt = 0, hideTimer = null, flashTimer = null;

        function clearFlash() {
            if (flashTimer) { clearTimeout(flashTimer); flashTimer = null; }
            var marked = document.querySelectorAll('.dm2-flash-err,.dm2-flash-ok');
            for (var i = 0; i < marked.length; i++) marked[i].classList.remove('dm2-flash-err', 'dm2-flash-ok');
        }
        function hide() {
            if (hideTimer) { clearTimeout(hideTimer); hideTimer = null; }
            box.classList.remove('is-on', 'is-err', 'is-ok');
            clearFlash();
        }
        function show(msg, bad) {
            hide();
            var recent = last && (Date.now() - lastAt) < 10 * 60 * 1000;
            title.textContent = recent ? last.getAttribute('data-dm2-name') : 'DM Tools';
            text.textContent = String(msg).replace(/^Error:\s*/i, '');
            glyph.innerHTML = bad ? '<circle cx="8" cy="8" r="6.2"/><path d="M8 4.6v4M8 11.2v.2"/>' : '<circle cx="8" cy="8" r="6.2"/><path d="M5.2 8.2l2 2 3.6-4"/>';
            box.classList.add('is-on', bad ? 'is-err' : 'is-ok');
            if (recent && last.isConnected) {
                last.classList.add(bad ? 'dm2-flash-err' : 'dm2-flash-ok');
                flashTimer = setTimeout(clearFlash, 2400);
            }
            // A success leaves by itself; an error stays until dismissed or the next action.
            if (!bad) hideTimer = setTimeout(hide, 2600);
        }
        box.querySelector('.dm2-banner-x').addEventListener('click', hide);
        document.addEventListener('click', function (e) {
            var btn = e.target && e.target.closest ? e.target.closest('[data-dm2-name]') : null;
            if (!btn) return;
            last = btn; lastAt = Date.now();
            hide();
        }, true);

        var original = window.setStatus;
        window.setStatus = function (msg, type) {
            var result = original.apply(this, arguments);
            try {
                if (type === 'error') show(msg, true);
                else if (type === 'success') show(msg, false);
            } catch (e) {}
            return result;
        };
    }

    /* Quick Export, Quick Still and Report bug build their dialogs with inline
       styles and no classes. Tag them as they appear so the stylesheet can
       give them the same look as the rest of the panel. */
    function tagDialogs() {
        if (typeof MutationObserver !== 'function') return;
        function tag(node) {
            if (!node || node.nodeType !== 1 || node.tagName !== 'DIV' || node.parentNode !== document.body) return;
            var style = node.getAttribute('style') || '';
            if (!/position:\s*fixed/.test(style) || !/z-index:\s*9999/.test(style)) return;
            var box = node.firstElementChild;
            if (!box) return;
            node.classList.add('dm2-dialog');
            box.classList.add('dm2-dialog-box');
            var title = box.firstElementChild;
            if (title && title.tagName === 'DIV' && !title.children.length) {
                title.classList.add('dm2-dialog-title');
                title.textContent = title.textContent.replace(/^[^A-Za-z0-9]+/, '');
            }
        }
        new MutationObserver(function (changes) {
            changes.forEach(function (change) { [].forEach.call(change.addedNodes, tag); });
        }).observe(document.body, { childList: true });
    }

    /* Single undo for the panel: the header button names what it will undo.
       The Framing row's own undo button is hidden by the stylesheet. */
    function labelHeaderUndo() {
        var btn = document.getElementById('undoBtn');
        if (!btn || typeof MutationObserver !== 'function') return;
        btn.classList.add('dm2-header-undo');
        btn.setAttribute('data-help', 'Undo the last tool you ran from this panel.');
        var writing = false;
        function update() {
            if (writing) return;
            var type = '';
            try { type = (typeof _lastEffect !== 'undefined' && _lastEffect && _lastEffect.type) || ''; } catch (e) {}
            if (type === 'Position') type = 'Framing';
            var label = '\u21B6 Undo' + (type ? ' ' + type : '');
            if (btn.textContent === label) return;
            writing = true; btn.textContent = label; writing = false;
        }
        new MutationObserver(update).observe(btn, { attributes: true, attributeFilter: ['style', 'title'] });
        update();
    }

    function start() {
        if (build()) return;
        var tries = 0, timer = setInterval(function () {
            if (build() || ++tries > 40) clearInterval(timer);
        }, 100);
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
    else start();
}());
