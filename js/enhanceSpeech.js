/* ── Send to Adobe Podcast (Enhance Speech) ───────────────────────────
   O1-Edit-style flow: pull the SELECTED audio clip(s) straight from their
   source files via FFmpeg (no render) and combine them into ONE mp3, each
   clip at its own timeline offset (silence in the gaps) — so the enhanced
   file drops back in sync at the first clip's start. Saved in
   "Enhanced Audio/" beside the source, revealed in Finder, and Adobe Podcast
   Enhance opens for manual upload (it has no public API).
   After Effects comps (.aep via Dynamic Link) cannot be read by FFmpeg: their
   audio is rendered by Premiere instead (other audio tracks muted, only the
   selected comp clips playing, sequence In/Out set to their range, then all of
   that put back) and mixed in at its timeline offset. */
(function () {
    if (typeof document === 'undefined') return;

    // Wavdrop bundles ffmpeg 8.1 which opens cameras the static 7.0 build rejects
    // (e.g. 'infe: version < 2 not supported') — try newest first, fall back down.
    var FFMPEG_PATHS = ['/Applications/Wavdrop.app/Contents/Resources/ffmpeg',
        '/opt/homebrew/bin/ffmpeg', '/usr/local/bin/ffmpeg',
        '/Users/desiremedia/Library/Python/3.9/lib/python/site-packages/static_ffmpeg/bin/darwin_arm64/ffmpeg'];
    var PODCAST_URL = 'https://podcast.adobe.com/enhance';

    function ffmpegCandidates() {
        var out = [];
        try { var b = window.DM_BUNDLED_FFMPEG && window.DM_BUNDLED_FFMPEG(); if (b) out.push(b); } catch (e) {}
        try {
            var fs = require('fs');
            for (var i = 0; i < FFMPEG_PATHS.length; i++) {
                if (fs.existsSync(FFMPEG_PATHS[i]) && out.indexOf(FFMPEG_PATHS[i]) === -1) out.push(FFMPEG_PATHS[i]);
            }
        } catch (e) {}
        return out;
    }

    function openInBrowser(url) {
        try { if (window.cep && window.cep.util) { window.cep.util.openURLInDefaultBrowser(url); return; } } catch (e) {}
        try { require('child_process').execFile('/usr/bin/open', [url]); } catch (e2) {}
    }
    function revealInFinder(path) {
        try { require('child_process').execFile('/usr/bin/open', ['-R', path]); } catch (e) {}
    }

    var btn = document.getElementById('prEnhanceSpeech');
    if (!btn) return;
    btn.addEventListener('click', function () {
        if (HOST !== 'PPRO') { setStatus('Enhance Speech only works in Premiere', 'error'); return; }
        var ffList = ffmpegCandidates();
        if (!ffList.length) { setStatus('FFmpeg not found on this machine', 'error'); return; }
        btn.disabled = true;
        setStatus('Reading selected audio...', 'busy');

        // First line "SEQ\t<name>", then one line per selected audio clip:
        // "path\tinSec\toutSec\tname\tstartSec\ttrack\tstartTicks\tendSec\tspeed\treversed" (no JSON — ES3-safe).
        // inSec/outSec are SOURCE times: with a speed change the timeline length is end-start, not out-in.
        var jsxRead = '(function(){' +
            'var seq=app.project.activeSequence;' +
            'if(!seq)return "ERR:No active sequence";' +
            'function S(t){try{if(t==null)return 0;if(typeof t.seconds==="number"&&!isNaN(t.seconds))return t.seconds;if(t.ticks!=null)return parseFloat(t.ticks)/254016000000;var p=parseFloat(t);return isNaN(p)?0:p;}catch(e){return 0;}}' +
            'var lines=["SEQ\\t"+String(seq.name||"Sequence")];' +
            'for(var a=0;a<seq.audioTracks.numTracks;a++){var tr=seq.audioTracks[a];' +
            'for(var c=0;c<tr.clips.numItems;c++){var cl=tr.clips[c];' +
            'try{if(!cl.isSelected())continue;var p="";try{p=cl.projectItem?cl.projectItem.getMediaPath():"";}catch(ep){}' +
            'if(!p)continue;var sp=1,rv=0;try{rv=cl.isSpeedReversed()?1:0;}catch(er){}try{sp=Number(cl.getSpeed());if(sp<0){rv=1;sp=-sp;}if(!isFinite(sp)||sp<=0)sp=1;}catch(es){}' +
            'lines.push(p+"\\t"+S(cl.inPoint)+"\\t"+S(cl.outPoint)+"\\t"+String(cl.name||"")+"\\t"+S(cl.start)+"\\t"+a+"\\t"+String(cl.start.ticks)+"\\t"+S(cl.end)+"\\t"+sp+"\\t"+rv);}catch(e){}}}' +
            'if(lines.length<2)return "ERR:Select the audio clip(s) on the timeline first";' +
            'return lines.join("\\n");}())';

        evalScript(jsxRead, function (res) {
            if (!res || res.indexOf('ERR:') === 0) {
                setStatus(res ? res.replace('ERR:', '') : 'Could not read selection', 'error');
                btn.disabled = false; return;
            }
            var rows = res.split('\n');
            var seqName = (rows[0].split('\t')[1] || 'Sequence').replace(/[^A-Za-z0-9 _-]/g, '_').trim() || 'Sequence';
            var clips = rows.slice(1).map(function (l) {
                var p = l.split('\t');
                var c = { path: p[0], inSec: parseFloat(p[1]) || 0, outSec: parseFloat(p[2]) || 0, name: p[3] || '', start: parseFloat(p[4]) || 0, track: parseInt(p[5], 10), ticks: p[6] || '',
                    end: parseFloat(p[7]) || 0, speed: parseFloat(p[8]) || 1, reversed: p[9] === '1' };
                c.dur = c.end > c.start ? c.end - c.start : c.outSec - c.inSec;   // length ON THE TIMELINE
                return c;
            }).filter(function (c) { return c.path && c.dur > 0; });

            // A linked camera clip often shows up on 2 audio tracks (ch1 + ch2) —
            // both read the same audio here, so keep one or it plays twice as loud.
            var uniq = [];
            clips.forEach(function (c) {
                var dup = uniq.some(function (u) { return u.path === c.path && Math.abs(u.inSec - c.inSec) < 0.02 && Math.abs(u.start - c.start) < 0.02; });
                if (!dup) uniq.push(c);
            });
            clips = uniq.sort(function (a, b) { return a.start - b.start; });
            if (!clips.length) { setStatus('No valid audio clip selected', 'error'); btn.disabled = false; return; }

            var fs = require('fs'), path = require('path'), cp = require('child_process');
            var t0 = clips[0].start;
            var span = 0;
            clips.forEach(function (c) { span = Math.max(span, (c.start - t0) + c.dur); });

            function mmss(sec) { var m = Math.floor(sec / 60), s = Math.floor(sec - m * 60); return (m < 10 ? '0' : '') + m + 'm' + (s < 10 ? '0' : '') + s + 's'; }
            // ffmpeg reads the source file as-is, so anything Premiere changes in time
            // (speed, reverse) or cannot be read by ffmpeg (After Effects comps) is
            // rendered by Premiere itself, exactly as it plays on the timeline.
            function viaPr(c) { return /\.aep$/i.test(c.path) || Math.abs(c.speed - 1) > 0.0005 || c.reversed; }
            var direct = clips.filter(function (c) { return !viaPr(c); }), viaPremiere = clips.filter(viaPr);
            var outDir = path.join(path.dirname((direct[0] || clips[0]).path), 'Enhanced Audio');
            try { fs.mkdirSync(outDir, { recursive: true }); } catch (e) {}
            var stem = seqName + '_speech_at_' + mmss(t0);
            var outPath = path.join(outDir, stem + '.mp3');
            for (var n = 2; fs.existsSync(outPath); n++) outPath = path.join(outDir, stem + '_' + n + '.mp3');
            var tmpPath = path.join(outDir, '.tmp_speech_' + Date.now() + '.mp3');

            // Inputs: each clip seeked in its own source. Filter: mono 48k, delayed
            // to its timeline offset, then mixed at unity gain (no level drop).
            var inArgs = [], chains = [], labels = '';
            direct.forEach(function (c, i) {
                inArgs.push('-ss', c.inSec.toFixed(3), '-t', (c.outSec - c.inSec).toFixed(3), '-i', c.path);
                var ms = Math.max(0, Math.round((c.start - t0) * 1000));
                chains.push('[' + i + ':a:0]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=mono' +
                    (ms > 0 ? ',adelay=delays=' + ms + ':all=1' : '') + '[a' + i + ']');
                labels += '[a' + i + ']';
            });
            function buildGraph() {
                var n = chains.length;
                return chains.join(';') + ';' + (n > 1 ? labels + 'amix=inputs=' + n + ':duration=longest:normalize=0[out]' : '[a0]anull[out]');
            }
            function failed(msg) { setStatus(msg, 'error'); btn.disabled = false; }

            if (!viaPremiere.length) { combine(); return; }
            renderComps(function (wav, at) {
                var i = direct.length, ms = Math.max(0, Math.round((at - t0) * 1000));
                inArgs.push('-i', wav);
                chains.push('[' + i + ':a:0]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=mono' +
                    (ms > 0 ? ',adelay=delays=' + ms + ':all=1' : '') + '[a' + i + ']');
                labels += '[a' + i + ']';
                combine(function () { try { fs.unlinkSync(wav); fs.rmdirSync(path.dirname(wav)); } catch (e) {} });
            });

            // Premiere renders those clips (audio only, WAV) with every other clip muted.
            function wavPreset() {
                try {
                    var apps = fs.readdirSync('/Applications').filter(function (n) { return /^Adobe Premiere Pro/.test(n); }).sort().reverse();
                    for (var k = 0; k < apps.length; k++) {
                        var pr = '/Applications/' + apps[k] + '/' + apps[k] + '.app/Contents/Settings/EncoderPresets/Wave48mono24.epr';
                        if (fs.existsSync(pr)) return pr;
                    }
                } catch (e) {}
                return '';
            }
            function renderComps(next) {
                var preset = wavPreset();
                if (!preset) { failed('Premiere audio preset (Wave48mono24) not found, needed for clips with speed changes or After Effects comps.'); return; }
                var A = Infinity, B = 0;
                viaPremiere.forEach(function (c) { A = Math.min(A, c.start); B = Math.max(B, c.start + c.dur); });
                var dir = fs.mkdtempSync(path.join(require('os').tmpdir(), 'dm-enhance-')), wav = path.join(dir, 'comps.wav');
                var keep = viaPremiere.map(function (c) { return [c.track, c.ticks]; });
                setStatus('Rendering ' + viaPremiere.length + ' clip' + (viaPremiere.length > 1 ? 's' : '') + ' in Premiere (speed changes / After Effects comps)...', 'busy');
                var jsx = '(function(){var s=app.project.activeSequence;if(!s)return "ERR:No active sequence";' +
                    'var keep=' + JSON.stringify(keep) + ',A=' + A + ',B=' + B + ',TPS=254016000000,aT=A*TPS,bT=B*TPS;' +
                    'var inS=s.getInPoint(),outS=s.getOutPoint(),mutes=[],dis=[],res="",errs=[];' +
                    'if(!isFinite(Number(inS))||!isFinite(Number(outS)))return "ERR:Could not read the sequence In/Out safely.";' +
                    'function kept(t,c){for(var i=0;i<keep.length;i++)if(keep[i][0]===t&&String(c.start.ticks)===keep[i][1])return true;return false;}' +
                    'try{' +
                    'for(var t=0;t<s.audioTracks.numTracks;t++){var tr=s.audioTracks[t],has=false;' +
                    'for(var c=0;c<tr.clips.numItems;c++)if(kept(t,tr.clips[c]))has=true;' +
                    'var m=tr.isMuted();if(!has){if(!m){tr.setMute(1);mutes.push([t,0]);}continue;}' +
                    'if(m){tr.setMute(0);mutes.push([t,1]);}' +
                    'for(var c=0;c<tr.clips.numItems;c++){var x=tr.clips[c],xs=Number(x.start.ticks),xe=Number(x.end.ticks);' +
                    'if(xe<=aT||xs>=bT||kept(t,x))continue;if(!x.disabled){x.disabled=true;dis.push([t,String(x.start.ticks)]);}}}' +
                    's.setInPoint(A);s.setOutPoint(B);' +
                    'res="OK:"+s.exportAsMediaDirect(' + JSON.stringify(wav) + ',' + JSON.stringify(preset) + ',1);' +
                    '}catch(e){res="ERR:"+e;}' +
                    'for(var i=0;i<mutes.length;i++){try{s.audioTracks[mutes[i][0]].setMute(mutes[i][1]);}catch(e1){errs.push("track mute");}}' +
                    'for(var i=0;i<dis.length;i++){try{var dt=s.audioTracks[dis[i][0]];for(var c=0;c<dt.clips.numItems;c++)if(String(dt.clips[c].start.ticks)===dis[i][1]){dt.clips[c].disabled=false;break;}}catch(e2){errs.push("clip enable");}}' +
                    'try{s.setInPoint(Number(inS));s.setOutPoint(Number(outS));if(Math.abs(Number(s.getInPoint())-Number(inS))>0.000001||Math.abs(Number(s.getOutPoint())-Number(outS))>0.000001)errs.push("In/Out");}catch(e3){errs.push("In/Out");}' +
                    'if(errs.length)res+="|RESTORE:"+errs.join(",");return res;}())';
                evalScript(jsx, function (res) {
                    res = String(res || '');
                    var restoreNote = /\|RESTORE:(.*)$/.exec(res);
                    if (restoreNote) { failed('Rendered, but could not put back: ' + restoreNote[1] + '. Check the timeline (Premiere Undo also works).'); return; }
                    if (res.indexOf('OK:') !== 0) { failed('Premiere could not render the timeline audio: ' + (res.replace(/^ERR:/, '') || 'no response')); return; }
                    var tries = 0;
                    (function wait() {
                        var size = 0; try { size = fs.statSync(wav).size; } catch (e) {}
                        if (size > 1000) { next(wav, A); return; }
                        if (++tries > 120) { failed('Premiere did not write the timeline audio.'); return; }
                        setTimeout(wait, 500);
                    })();
                });
            }

            function combine(cleanup) {
            var graph = buildGraph();
            setStatus('Combining ' + clips.length + ' clip' + (clips.length > 1 ? 's' : '') + ' into one mp3...', 'busy');

            (function tryFf(fi) {
                if (fi >= ffList.length) { if (cleanup) cleanup(); setStatus('Audio export failed (see /tmp/dm_enhance.log)', 'error'); btn.disabled = false; return; }
                var args = [ffList[fi], '-y'].concat(inArgs, ['-filter_complex', graph, '-map', '[out]', '-vn',
                    '-ac', '1', '-ar', '48000', '-c:a', 'libmp3lame', '-b:a', '320k', tmpPath]);
                cp.execFile('/usr/bin/nice', ['-n', '10'].concat(args), { timeout: 600000, maxBuffer: 16 * 1024 * 1024 }, function (err, so, se) {
                    if (!err && fs.existsSync(tmpPath) && fs.statSync(tmpPath).size > 1000) {
                        if (cleanup) cleanup();
                        try { fs.renameSync(tmpPath, outPath); }
                        catch (e2) { setStatus('Audio export failed (rename)', 'error'); btn.disabled = false; return; }
                        revealInFinder(outPath);
                        openInBrowser(PODCAST_URL);
                        var msg = '1 mp3 (' + clips.length + ' clip' + (clips.length > 1 ? 's' : '') + ', ' + mmss(span).replace('m', 'm ') +
                            ') → drag into Adobe Podcast · place the enhanced file back at ' + mmss(t0).replace('m', ':').replace('s', '');
                        if (span > 1800) msg += ' ⚠ over 30 min (Adobe Podcast free limit)';
                        setStatus(msg, 'success');
                        btn.disabled = false;
                    } else {
                        try { fs.writeFileSync('/tmp/dm_enhance.log', 'ffmpeg: ' + ffList[fi] + '\nargs: ' + JSON.stringify(args) + '\n\n' + String(se || (err && err.message) || '').slice(-4000)); } catch (e) {}
                        try { fs.unlinkSync(tmpPath); } catch (e) {}
                        tryFf(fi + 1);   // next ffmpeg build
                    }
                });
            })(0);
            }
        });
    });
})();
