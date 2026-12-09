/* ── CSInterface Init ─────────────────────────────── */
var cs = (typeof CSInterface !== 'undefined') ? new CSInterface() : null;

/* ── Host Detection ───────────────────────────────── */
var HOST = 'unknown';

function detectHost() {
    if (!cs) return;
    var env = cs.getHostEnvironment();
    HOST = env.appName; // "AEFT" or "PPRO"

    var badge = document.getElementById('hostBadge');
    var aeSection = document.getElementById('aeSection');
    var speedRampSection = document.getElementById('speedRampSection');
    var prSection = document.getElementById('prSection');

    if (HOST === 'AEFT') {
        badge.textContent = 'AE';
        badge.style.color = ''; 
        aeSection.style.display = '';
        speedRampSection.style.display = '';
        prSection.style.display = 'none';
        document.getElementById('collectBar').style.display = '';
    } else if (HOST === 'PPRO') {
        badge.textContent = 'PR';
        badge.style.color = ''; 
        badge.style.background = ''; 
        badge.style.borderColor = ''; 
        aeSection.style.display = 'none';
        speedRampSection.style.display = 'none';
        prSection.style.display = '';
        var dlSection = document.getElementById('downloadSection');
        if (dlSection) dlSection.style.display = '';
        document.getElementById('collectBar').style.display = '';
    }
    document.getElementById("aeSettingsFields").style.display = HOST === "PPRO" ? "none" : "";

}

/* ── Auto Collect on new items ────────────────────── */
var _autoCollectTimer = null;
var _lastItemCount    = -1;

/* ── Undo tracking ────────────────────────────────── */
var _lastEffect = null; // { type, compName, layerName, timestamp }

function trackEffect(type, compName, layerName) {
    _lastEffect = { type, compName, layerName, timestamp: Date.now() };
    var undoBtn = document.getElementById('undoBtn');
    if (undoBtn) undoBtn.style.display = '';
}

function _itemCountScript() {
    if (HOST === 'PPRO') {
        // Recursively count all items in the project bin tree
        return '(function(){var n=0;function c(i){n++;if(i.children&&i.children.numItems>0)for(var j=0;j<i.children.numItems;j++)c(i.children[j]);}var r=app.project.rootItem;if(r.children)for(var j=0;j<r.children.numItems;j++)c(r.children[j]);return String(n);})()';
    } else {
        return 'String(app.project.numItems)';
    }
}

function startAutoCollect() {
    if (_autoCollectTimer) return;
    _autoCollectTimer = setInterval(function() {
        if (HOST !== 'AEFT' && HOST !== 'PPRO') return;
        evalScript(_itemCountScript(), function(res) {
            var count = parseInt(res, 10);
            if (isNaN(count)) return;
            if (_lastItemCount < 0) { _lastItemCount = count; return; } // baseline
            if (count > _lastItemCount) {
                _lastItemCount = count;
                var script = HOST === 'PPRO'
                    ? dmPrJsxLoad() + ' prCollectFiles();'
                    : '$.evalFile(' + JSON.stringify(getJsxPath()) + '); aeCollectFiles();';
                evalScript(script, function(collectRes) {
                    if (collectRes && collectRes.indexOf('Error') === -1 && collectRes !== '__dev__') {
                        setStatus('Auto-collect: ' + collectRes, 'success');
                    }
                });
            } else {
                _lastItemCount = count;
            }
        });
    }, 30 * 60 * 1000); // check every 30min — lightweight, no file I/O unless count grew
}

/* ── evalScript Helper ────────────────────────────── */
function evalScript(script, callback) {
    if (cs) {
        cs.evalScript(script, callback || function() {});
    } else {
        console.log('[DEV] evalScript:', script);
        if (callback) callback('__dev__');
    }
}

/* ── Status ───────────────────────────────────────── */
var statusTimeout = null;

function setStatus(msg, type) {
    // type: 'idle' | 'busy' | 'success' | 'error'
    var dot = document.getElementById('statusDot');
    var msgEl = document.getElementById('statusMsg');

    dot.className = 'status-dot' + (type ? ' status-dot--' + type : '');
    msgEl.className = 'status-msg' + (type ? ' status-msg--' + type : '');
    msgEl.textContent = msg;

    if (statusTimeout) clearTimeout(statusTimeout);
    if (type === 'success' || type === 'error') {
        statusTimeout = setTimeout(function() {
            setStatus('Ready', 'idle');
        }, 3500);
    }
}

/* ── Slider ───────────────────────────────────────── */
var intensitySlider = document.getElementById('intensitySlider'); // removed from UI

function getIntensity() {
    return 100;
}

// Update slider track fill
if (intensitySlider) intensitySlider.addEventListener('input', function() {
    var pct = (this.value / 100) * 100;
    this.style.background = 'linear-gradient(to right, #0693e3 ' + pct + '%, #2a2a2a ' + pct + '%)';
});

// Init slider fill
(function() {
    if (!intensitySlider) return;
    var pct = (intensitySlider.value / 100) * 100;
    intensitySlider.style.background = 'linear-gradient(to right, #0693e3 ' + pct + '%, #2a2a2a ' + pct + '%)';
})();


/* ── Button Actions ───────────────────────────────── */
var actions = {
    // ── Tools ────────────────────────────────────────
    warpComp: function() {
        setStatus('Applying Warp / Comp...', 'busy');
        evalScript('$.evalFile(' + JSON.stringify(getJsxPath()) + '); warpComp();', function(res) {
            if (!res || res === 'undefined' || res === '__dev__' || (res && res.indexOf('Error') !== 0 && res.indexOf('error') !== 0)) {
                trackEffect('Warp / Comp', null, null);
            }
            handleResult(res);
        });
    },
    motionBlur: function() {
        setStatus('Applying Motion Blur...', 'busy');
        evalScript('$.evalFile(' + JSON.stringify(getJsxPath()) + '); motionBlur();', function(res) {
            if (!res || res === 'undefined' || res === '__dev__' || (res && res.indexOf('Error') !== 0 && res.indexOf('error') !== 0)) {
                trackEffect('Motion Blur', null, null);
            }
            handleResult(res);
        });
    },
    dayToNight: function() {
        setStatus('Applying Day to Night...', 'busy');
        evalScript('$.evalFile(' + JSON.stringify(getJsxPath()) + '); dayToNight();', function(res) {
            if (!res || res === 'undefined' || res === '__dev__' || (res && res.indexOf('Error') !== 0 && res.indexOf('error') !== 0)) {
                trackEffect('Day to Night', null, null);
            }
            handleResult(res);
        });
    },
    pinDrop: function() {
        dmStartTracked("pin");
    },
    trackCamera: function() {
        setStatus('Tracking Camera...', 'busy');
        evalScript('$.evalFile(' + JSON.stringify(getJsxPath()) + '); trackCamera();', function(res) {
            handleResult(res);
        });
    },
    stabilize: function() {
        setStatus('Stabilizing...', 'busy');
        evalScript('$.evalFile(' + JSON.stringify(getJsxPath()) + '); stabilizeMotion();', function(res) {
            handleResult(res);
        });
    },
    underwaterText: function() {
        setStatus('Applying Underwater Text...', 'busy');
        evalScript('$.evalFile(' + JSON.stringify(getJsxPath()) + '); underwaterText();', function(res) {
            handleResult(res);
        });
    },
    ccRepetile: function() {
        setStatus('Applying CC RepeTile...', 'busy');
        evalScript('$.evalFile(' + JSON.stringify(getJsxPath()) + '); ccRepetile();', function(res) {
            handleResult(res);
        });
    },
    keyStroke: function() {
        dmStartTracked("stroke");
    },

    // ── Premiere Tools ───────────────────────────────
    prFill: function() {
        var button = document.querySelector('[data-action="prFill"]');
        if (button && button.disabled) return;
        if (button) button.disabled = true;
        setStatus('Filling selected clips...', 'busy');
        evalScript(dmPrJsxLoad() + ' prFrameSelected("fill");', function(res) {
            if (button) button.disabled = false;
            handleResult(res);
        });
    },
    prAlign: function() {
        if (window.DmClipPosition && window.DmClipPosition.align) { window.DmClipPosition.align(); return; }
        setStatus('Centring clips...', 'busy');
        evalScript(dmPrJsxLoad() + ' prFrameSelected("align");', function(res) { handleResult(res); if (window.DmClipPosition) window.DmClipPosition.refresh(); });
    },
    prLowpass: function() {
        var button = document.querySelector('[data-action="prLowpass"]');
        if (button && button.disabled) return;
        if (button) button.disabled = true;
        setStatus('Adding Lowpass to selected audio...', 'busy');
        evalScript(dmPrJsxLoad() + ' prLowpassSelected();', function(res) {
            if (button) button.disabled = false;
            handleResult(res);
        });
    },
    prWarpStabilizer: function() {
        setStatus('Applying Warp Stabilizer...', 'busy');
        evalScript(dmPrJsxLoad() + ' prWarpStabilizer();', function(res) {
            handleResult(res, 'Warp Stabilizer applied!');
        });
    },
    collectFiles: function() {
        setStatus('Collecting files...', 'busy');
        if (HOST === 'PPRO') {
            evalScript(dmPrJsxLoad() + ' prCollectFiles();', function(res) {
                handleResult(res, 'Files collected!');
            });
        } else {
            evalScript('$.evalFile(' + JSON.stringify(getJsxPath()) + '); aeCollectFiles();', function(res) {
                handleResult(res, 'Files collected!');
            });
        }
    },
    soundboard: function() {
        sbOpen();
    },
    prColorGrade: function() {
        if (window.dmGradeSetupBusy) return;
        window.dmGradeSetupBusy = true;
        setStatus('Loading LUTs...', 'busy');
        var gradeDir;
        try { gradeDir = dmPrepareGradeAssets(); }
        catch (e) { window.dmGradeSetupBusy = false; setStatus('Error: Color Grade assets: ' + e.message, 'error'); return; }
        evalScript(dmPrJsxLoad() + ' prEnsureAGItems(' + JSON.stringify(gradeDir) + ');', function(res) {
            window.dmGradeSetupBusy = false;
            if (!res || res.indexOf('Error') === 0) { setStatus(res || 'Error scanning project', 'error'); return; }
            if (res === 'EMPTY') { setStatus('No AG items found in project', 'error'); return; }
            if (res.indexOf('DEBUG|') === 0) { setStatus('Found: ' + res.replace('DEBUG|','').split('|').join(', '), 'error'); return; }
            try {
                var data = JSON.parse(res);
                cgPopulateSelects(data.drone, data.camera, data.creative);
                colorGradeOverlay.classList.add('visible');
                setStatus('Ready', 'idle');
            } catch(e) { setStatus('Error: ' + e, 'error'); }
        });
    },

    // ── Speed Ramp ────────────────────────────────────
    autoRamp: function() {
        var btn = document.querySelector('[data-action="autoRamp"]');
        if (btn) btn.disabled = true;
        setStatus('Auto Ramp: Warp / Comp, ramps and Motion Blur...', 'busy');
        evalScript('$.evalFile(' + JSON.stringify(getJsxPath()) + '); autoRamp(' + JSON.stringify(DmSettings.get()) + ');', function(res) {
            if (btn) btn.disabled = false;
            if (!res || res.indexOf('Auto Ramp:') !== 0) {
                setStatus(res || 'Error: Auto Ramp returned no result.', 'error');
                return;
            }
            setStatus(res, 'success');
        });
    },
    introRamp: function() {
        setStatus('Applying Intro Ramp...', 'busy');
        var intensity = DmSettings.get().intro;
        evalScript('$.evalFile(' + JSON.stringify(getJsxPath()) + '); introRamp(' + intensity + ');', function(res) {
            if (!res || res === 'undefined' || res === '__dev__' || (res && res.indexOf('Error') !== 0 && res.indexOf('error') !== 0)) {
                trackEffect('Intro Ramp', null, null);
            }
            handleResult(res, 'Intro Ramp applied!');
        });
    },
    middleRamp: function() {
        setStatus('Applying Middle Ramp...', 'busy');
        var intensity = DmSettings.get().middle;
        evalScript('$.evalFile(' + JSON.stringify(getJsxPath()) + '); middleRamp(' + intensity + ');', function(res) {
            if (!res || res === 'undefined' || res === '__dev__' || (res && res.indexOf('Error') !== 0 && res.indexOf('error') !== 0)) {
                trackEffect('Middle Ramp', null, null);
            }
            handleResult(res, 'Middle Ramp applied!');
        });
    },
    outroRamp: function() {
        setStatus('Applying Outro Ramp...', 'busy');
        var intensity = DmSettings.get().outro;
        evalScript('$.evalFile(' + JSON.stringify(getJsxPath()) + '); outroRamp(' + intensity + ');', function(res) {
            if (!res || res === 'undefined' || res === '__dev__' || (res && res.indexOf('Error') !== 0 && res.indexOf('error') !== 0)) {
                trackEffect('Outro Ramp', null, null);
            }
            handleResult(res, 'Outro Ramp applied!');
        });
    },


    // ── Direction Shake ───────────────────────────────
    directionShake: function() {
        setStatus('Applying Direction Shake...', 'busy');
        evalScript('$.evalFile(' + JSON.stringify(getJsxPath()) + '); applyDirectionShake(' + DmSettings.get().shakeIntensity + ',' + DmSettings.get().shakeDuration + ');', function(res) {
            if (!res || res === 'undefined' || res === '__dev__' || (res && res.indexOf('Error') !== 0 && res.indexOf('error') !== 0)) {
                trackEffect('Direction Shake', null, 'DM Shake');
            }
            handleResult(res, 'Direction Shake applied!');
        });
    }
};

/* ── Result Handler ───────────────────────────────── */
function handleResult(res, successMsg) {
    if (!res || res === 'undefined' || res === '__dev__') {
        setStatus(successMsg || 'Done!', 'success');
        return;
    }
    if (res.indexOf('Error') === 0 || res.indexOf('error') === 0) {
        setStatus(res, 'error');
    } else {
        setStatus(res || successMsg || 'Done!', 'success');
    }
}

/* ── JSX Paths ────────────────────────────────────── */
function getJsxPath() {
    if (cs) {
        return cs.getSystemPath('extension') + '/jsx/ae-tools.jsx';
    }
    return './jsx/ae-tools.jsx';
}

function getPrJsxPath() {
    if (cs) {
        return cs.getSystemPath('extension') + '/jsx/pr-tools.jsx';
    }
    return './jsx/pr-tools.jsx';
}

/* Loading pr-tools.jsx (base64 + eval) costs about 0.75 s in Premiere, measured
   2026-12-01. Reload it only when the file on disk changed, so an edited JSX is
   still picked up on the next click. Shares the stamp with clip-position.js. */
function dmPrJsxLoad() {
    var path = getPrJsxPath(), load = '$.evalFile(' + JSON.stringify(path) + ');', stamp = '';
    try { var st = require('fs').statSync(path); stamp = String(st.mtimeMs) + ':' + st.size; } catch (e) {}
    if (!stamp) return load;
    return 'if($.global.__dmPrJsxStamp!==' + JSON.stringify(stamp) + '||typeof prWarpStabilizer!=="function"||typeof prTransformSelected!=="function"){' +
        load + '$.global.__dmPrJsxStamp=' + JSON.stringify(stamp) + ';}';
}

function getLutsPath(subfolder) {
    var base = cs ? cs.getSystemPath('extension') : '.';
    return base + '/assets/luts/' + subfolder + '/';
}

/* ── Event Listeners ──────────────────────────────── */
document.querySelectorAll('[data-action]').forEach(function(btn) {
    btn.addEventListener('click', function() {
        var action = this.getAttribute('data-action');
        if (actions[action]) {
            actions[action]();
        }
    });
});

/* ── Undo Button ──────────────────────────────────── */
document.getElementById('undoBtn').addEventListener('click', function() {
    if (!_lastEffect) return;
    if (HOST === 'PPRO' && _lastEffect.type === 'Position' && window.DmClipPosition) {
        window.DmClipPosition.undo();
        return;
    }
    if (HOST === 'PPRO' && _lastEffect.type === 'Color Grade') {
        setStatus('Undoing Color Grade...', 'busy');
        evalScript(dmPrJsxLoad() + ' prColorGradeUndo();', function (res) {
            var p = String(res || '').split('|');
            if (p[0] !== 'OK') { setStatus(res || 'Premiere did not respond.', 'error'); return; }
            _lastEffect = null;
            var ub = document.getElementById('undoBtn');
            if (ub) { ub.style.display = 'none'; ub.title = 'Undo last effect'; }
            var steps = Number(p[1]), removed = Number(p[2]);
            if (steps) setStatus('Color Grade undone.', 'success');
            else setStatus('Color Grade undone: removed ' + removed + ' layer' + (removed === 1 ? '' : 's') + '. Other edits came after it, so layers it had replaced were not brought back.', 'success');
        });
        return;
    }
    setStatus('Undoing ' + _lastEffect.type + '...', 'busy');
    var undoScript = HOST === 'PPRO'
        ? dmPrJsxLoad() + ' undoLastEffect("' + (_lastEffect.compName || '').replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '", "' + (_lastEffect.layerName || '').replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '");'
        : '$.evalFile(' + JSON.stringify(getJsxPath()) + '); undoLastEffect("' + (_lastEffect.compName || '').replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '", "' + (_lastEffect.layerName || '').replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '");';
    evalScript(undoScript, function(res) {
        if (!res || res === 'undefined' || res === '__dev__') {
            setStatus('Effect undone!', 'success');
            _lastEffect = null;
            document.getElementById('undoBtn').style.display = 'none';
        } else if (res.indexOf('Error') === 0 || res.indexOf('error') === 0) {
            setStatus(res, 'error');
        } else {
            setStatus(res || 'Effect undone!', 'success');
            _lastEffect = null;
            document.getElementById('undoBtn').style.display = 'none';
        }
    });
});

/* ── Pin Drop Form ────────────────────────────────── */
var pinDropOverlay    = document.getElementById('pinDropOverlay');
var pinDropAddressEl  = document.getElementById('pinDropAddress');
var pinDropFontSearch = document.getElementById('pinDropFontSearch');
var pinDropFontEl     = document.getElementById('pinDropFont');
var pinDropCreateBtn  = document.getElementById('pinDropCreateBtn');
var pinDropCancelBtn  = document.getElementById('pinDropCancelBtn');
var pdModeAddress     = document.getElementById('pdModeAddress');
var pdModeKollosche   = document.getElementById('pdModeKollosche');
var pdModeTown        = document.getElementById('pdModeTown');
var pdAddressFields   = document.getElementById('pdAddressFields');
var pdLogoFields      = document.getElementById('pdLogoFields');
var pdTownFields      = document.getElementById('pdTownFields');
var pdMode = 'address'; // 'address' | 'kollosche' | 'town'

var pdAllFonts = [
    'Montserrat-Thin','Montserrat-ThinItalic','Montserrat-ExtraLight','Montserrat-ExtraLightItalic',
    'Montserrat-Light','Montserrat-LightItalic','Montserrat-Regular','Montserrat-Italic',
    'Montserrat-Medium','Montserrat-MediumItalic','Montserrat-SemiBold','Montserrat-SemiBoldItalic',
    'Montserrat-Bold','Montserrat-BoldItalic','Montserrat-ExtraBold','Montserrat-ExtraBoldItalic',
    'Montserrat-Black','Montserrat-BlackItalic',
    'Gellix-Thin','Gellix-ThinItalic','Gellix-Light','Gellix-LightItalic',
    'Gellix-Regular','Gellix-RegularItalic','Gellix-Medium','Gellix-MediumItalic',
    'Gellix-SemiBold','Gellix-SemiBoldItalic','Gellix-Bold','Gellix-BoldItalic',
    'Gellix-ExtraBold','Gellix-ExtraBoldItalic','Gellix-Black','Gellix-BlackItalic',
    'FuturaPT-Light','FuturaPT-LightObl','FuturaPT-Book','FuturaPT-BookObl',
    'FuturaPT-Medium','FuturaPT-MediumObl','FuturaPT-Demi','FuturaPT-DemiObl',
    'FuturaPT-Heavy','FuturaPT-HeavyObl','FuturaPT-Bold','FuturaPT-BoldObl',
    'FuturaPT-ExtraBold','FuturaPT-ExtraBoldObl',
    'Avenir-Light','Avenir-LightOblique','Avenir-Book','Avenir-BookOblique',
    'Avenir-Roman','Avenir-Oblique','Avenir-Medium','Avenir-MediumOblique',
    'Avenir-Heavy','Avenir-HeavyOblique','Avenir-Black','Avenir-BlackOblique',
    'AvenirNext-Regular','AvenirNext-Italic','AvenirNext-Medium','AvenirNext-MediumItalic',
    'AvenirNext-DemiBold','AvenirNext-DemiBoldItalic','AvenirNext-Bold','AvenirNext-BoldItalic',
    'AvenirNext-Heavy','AvenirNext-HeavyItalic'
];

function pdPopulateSelect(query, selectedFont) {
    var q = (query || '').toLowerCase();
    var prev = selectedFont || pinDropFontEl.value || 'FuturaPT-Book';
    pinDropFontEl.innerHTML = '';
    var firstOpt = null;
    for (var i = 0; i < pdAllFonts.length; i++) {
        var f = pdAllFonts[i];
        if (q && f.toLowerCase().indexOf(q) === -1) continue;
        var opt = document.createElement('option');
        opt.value = f;
        opt.textContent = f;
        pinDropFontEl.appendChild(opt);
        if (!firstOpt) firstOpt = opt;
    }
    // Restore selection or fall back to first visible
    pinDropFontEl.value = prev;
    if (!pinDropFontEl.value && firstOpt) pinDropFontEl.value = firstOpt.value;
}

// Initial populate
pdPopulateSelect('', 'FuturaPT-Book');

pinDropFontSearch.addEventListener('input', function() {
    pdPopulateSelect(this.value);
});

function pdSetMode(mode) {
    pdMode = mode;
    pdModeAddress.classList.toggle('active',   mode === 'address');
    pdModeKollosche.classList.toggle('active', mode === 'kollosche');
    pdModeTown.classList.toggle('active',      mode === 'town');
    pdAddressFields.style.display = mode === 'address'   ? 'flex' : 'none';
    pdLogoFields.style.display    = mode === 'kollosche' ? ''     : 'none';
    pdTownFields.style.display    = mode === 'town'      ? ''     : 'none';
    if (mode === 'address') setTimeout(function() { pinDropAddressEl.focus(); }, 50);
}

pdModeAddress.addEventListener('click',   function() { pdSetMode('address'); });
pdModeKollosche.addEventListener('click', function() { pdSetMode('kollosche'); });
pdModeTown.addEventListener('click',      function() { pdSetMode('town'); });

function pinDropOpen() {
    pinDropAddressEl.value = '';
    pinDropFontSearch.value = '';
    pdPopulateSelect('', 'FuturaPT-Book');
    pdSetMode('address');
    pinDropOverlay.classList.add('visible');
}

pinDropCancelBtn.addEventListener('click', function() {
    pinDropOverlay.classList.remove('visible');
    dmTrackedTarget = null;
});

pinDropCreateBtn.addEventListener('click', function() {
    if (pdMode === 'kollosche') {
        pinDropOverlay.classList.remove('visible');
        setStatus('Creating Kollosche Pin Drop...', 'busy');
        var logoPath = (cs ? cs.getSystemPath('extension') : '.') + '/assets/kollosche-pin.png';
        evalScript(dmTrackedPinScript('$.evalFile(' + JSON.stringify(getJsxPath()) + '); pinDropLogo("' + logoPath + '");'), function(res) {
            handleResult(res, 'Kollosche Pin Drop created!');
        });
        return;
    }
    if (pdMode === 'town') {
        pinDropOverlay.classList.remove('visible');
        setStatus('Creating Town Pin Drop...', 'busy');
        var townMp4 = '/Volumes/SSD NAS - WIP/Media Resources/Assets_icons and logos/Real Estate and Developers/Town Real Estate/Drone Pin.mp4';
        evalScript(dmTrackedPinScript('$.evalFile(' + JSON.stringify(getJsxPath()) + '); pinDropTown("' + townMp4.replace(/\\/g, '\\\\') + '");'), function(res) {
            handleResult(res, 'Town Pin Drop created!');
        });
        return;
    }
    var address = pinDropAddressEl.value.trim();
    if (!address) { pinDropAddressEl.focus(); return; }
    var font = pinDropFontEl.value;
    pinDropOverlay.classList.remove('visible');
    setStatus('Creating Pin Drop...', 'busy');
    var safeAddress = address.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
    evalScript(dmTrackedPinScript('$.evalFile(' + JSON.stringify(getJsxPath()) + '); pinDrop(' + JSON.stringify(address) + ', ' + JSON.stringify(font) + ');'), function(res) {
        handleResult(res, 'Pin Drop created!');
    });
});

pinDropAddressEl.addEventListener('keydown', function(e) {
    if (e.keyCode === 13) pinDropCreateBtn.click();
    if (e.keyCode === 27) pinDropCancelBtn.click();
});


/* ── Color Grade Overlay ──────────────────────────── */
var colorGradeOverlay = document.getElementById('colorGradeOverlay');
var cgDroneSelect     = document.getElementById('cgDroneSelect');
var cgCameraSelect    = document.getElementById('cgCameraSelect');
var cgCreativeSelect  = document.getElementById('cgCreativeSelect');
var cgCancelBtn       = document.getElementById('cgCancelBtn');
var cgApplyBtn        = document.getElementById('cgApplyBtn');

function cgPopulateSelects(droneList, cameraList, creativeList) {
    cgDroneSelect.innerHTML    = '';
    cgCameraSelect.innerHTML   = '';
    cgCreativeSelect.innerHTML = '';

    for (var i = 0; i < droneList.length; i++) {
        var opt = document.createElement('option');
        opt.value = droneList[i];
        opt.textContent = droneList[i].replace('AG_Conversion_Drone_', '').replace('AG_Conversion_', '');
        cgDroneSelect.appendChild(opt);
    }
    var sortedCamera = cameraList.slice().sort(function(a, b) {
        var aS = a.indexOf('Slog3') !== -1 ? 0 : 1;
        var bS = b.indexOf('Slog3') !== -1 ? 0 : 1;
        return aS - bS;
    });
    for (var i = 0; i < sortedCamera.length; i++) {
        var opt = document.createElement('option');
        opt.value = sortedCamera[i];
        opt.textContent = sortedCamera[i].replace('AG_Conversion_Camera_', '').replace('AG_Conversion_', '');
        cgCameraSelect.appendChild(opt);
    }
    for (var i = 0; i < creativeList.length; i++) {
        var opt = document.createElement('option');
        opt.value = creativeList[i];
        opt.textContent = creativeList[i].replace('AG_Creative_', '');
        cgCreativeSelect.appendChild(opt);
    }

    if (cgDroneSelect.options.length    > 0) cgDroneSelect.selectedIndex    = 0;
    if (cgCameraSelect.options.length   > 0) cgCameraSelect.selectedIndex   = 0;
    if (cgCreativeSelect.options.length > 0) cgCreativeSelect.selectedIndex = 0;
}

cgCancelBtn.addEventListener('click', function() {
    colorGradeOverlay.classList.remove('visible');
});

// Mavic 3 / Mavic 4 footage is graded with the same D-Log M conversion as Dlog:
// apply the existing AG_Conversion_Dlog item (always present after
// prEnsureAGItems), so projects need no re-import.
var CG_CONVERSION_ALIAS = { AG_Conversion_Mavic3: 'AG_Conversion_Dlog', AG_Conversion_Mavic4: 'AG_Conversion_Dlog' };
function cgResolveConversion(name) { return CG_CONVERSION_ALIAS[name] || name; }
cgApplyBtn.addEventListener('click', function() {
    var drone    = cgResolveConversion(cgDroneSelect.value);
    var camera   = cgResolveConversion(cgCameraSelect.value);
    var creative = cgCreativeSelect.value;
    if (!drone || !camera || !creative) { setStatus('Select all three LUTs', 'error'); return; }
    colorGradeOverlay.classList.remove('visible');
    setStatus('Applying Color Grade...', 'busy');
    // colorGrade.js le os comps .aep e cobre eles na track de conversao;
    // sem o modulo, cai no caminho antigo (comps pulados)
    if (window.DM_applyColorGrade) { window.DM_applyColorGrade(drone, camera, creative); return; }
    evalScript(dmPrJsxLoad() + ' prColorGrade(' + JSON.stringify(drone) + ', ' + JSON.stringify(camera) + ', ' + JSON.stringify(creative) + ');', function(res) {
        if (res && /^error/i.test(res)) handleResult(res);
                else DM_colorGradeStatus(res);
    });
});

/* Color Grade result line: layers per AG track for the selected clips, and Lumetri coverage. */
function DM_colorGradeStatus(res) {
    var r = String(res || '');
    var sm = /SEL:(\d+) LAYERS:(\d+)\/(\d+)\/(\d+)/.exec(r), lm = /Lumetri no AG_Grade: (\d+)\/(\d+)/.exec(r);
    if (/UNDO:1/.test(r)) { trackEffect('Color Grade', null, null); var ub = document.getElementById('undoBtn'); if (ub) ub.title = 'Undo Color Grade'; }
    var problems = [];
    if (sm && (sm[2] === '0' || sm[3] === '0' || sm[4] === '0')) problems.push('placed Conversion ' + sm[2] + ', Grade ' + sm[3] + ', Creative ' + sm[4]);
    if (lm && lm[1] !== lm[2]) problems.push('Lumetri Color added to only ' + lm[1] + ' of ' + lm[2] + ' AG_Grade clips');
    if (problems.length) { setStatus('Color grade applied, but ' + problems.join('; ') + '.', 'error'); return; }
    if (sm) setStatus('Color grade applied to ' + sm[1] + ' selected clip' + (sm[1] === '1' ? '' : 's') + '.', 'success');
    else setStatus('Color grade applied.', 'success');
}

/* ── Soundboard Data ──────────────────────────────── */
var SOUND_LIBRARY = [
    {
        id: "transitions",
        label: "Transitions",
        sounds: [
            { id: "day_to_night_long",  label: "Day to Night (Long)",  file: "assets/sounds/transitions/day_to_night_long.mp3" },
            { id: "day_to_night_short", label: "Day to Night (Short)", file: "assets/sounds/transitions/day_to_night_short.mp3" },
            { id: "metallic_riser",     label: "Metallic Riser",       file: "assets/sounds/transitions/metallic_riser.mp3" },
            { id: "reverse_cymbal_riser", label: "Reverse Cymbal Riser", file: "assets/sounds/transitions/reverse_cymbal_riser.mp3" },
            { id: "riser_to_sub_drop",  label: "Riser to Sub Drop",    file: "assets/sounds/transitions/riser_to_sub_drop.mp3" },
            { id: "shake",              label: "Shake",                file: "assets/sounds/transitions/shake.mp3" },
            { id: "sunlight",           label: "Sunlight",             file: "assets/sounds/transitions/sunlight.mp3" },
            { id: "whoosh_long",        label: "Whoosh (Long)",        file: "assets/sounds/transitions/whoosh_long.mp3" },
            { id: "whoosh_short",       label: "Whoosh (Short)",       file: "assets/sounds/transitions/whoosh_short.mp3" }
        ]
    },
    {
        id: "nature",
        label: "Nature & Ambience",
        sounds: [
            { id: "beach",          label: "Beach",          file: "assets/sounds/nature/beach.mp3" },
            { id: "birds",          label: "Birds",          file: "assets/sounds/nature/birds.mp3" },
            { id: "construction",   label: "Construction",   file: "assets/sounds/nature/construction.mp3" },
            { id: "crackling_fire", label: "Crackling Fire", file: "assets/sounds/nature/crackling_fire.mp3" },
            { id: "crickets",       label: "Crickets",       file: "assets/sounds/nature/crickets.mp3" },
            { id: "pool",           label: "Pool",           file: "assets/sounds/nature/pool.mp3" },
            { id: "nature_timelapse", label: "Nature Timelapse", file: "assets/sounds/nature/nature_timelapse.mp3" },
            { id: "timelapse",      label: "Timelapse",      file: "assets/sounds/nature/timelapse.mp3" },
            { id: "winds",          label: "Winds",          file: "assets/sounds/nature/winds.mp3" }
        ]
    },
    {
        id: "sold-reel",
        label: "Sold Reel",
        sounds: [
            { id: "cash_register",  label: "Cash Register",  file: "assets/sounds/sold-reel/cash_register.mp3" },
            { id: "number_counter", label: "Number Counter", file: "assets/sounds/sold-reel/number_counter.mp3" }
        ]
    },
    {
        id: "others",
        label: "Others",
        sounds: [
            { id: "camera_shutter", label: "Camera Shutter", file: "assets/sounds/others/camera_shutter.mp3" },
            { id: "click",          label: "Click",          file: "assets/sounds/others/click.mp3" },
            { id: "door_open",      label: "Door Open",      file: "assets/sounds/others/door_open.mp3" },
            { id: "light_switch",   label: "Light Switch",   file: "assets/sounds/others/light_switch.mp3" },
            { id: "plop",           label: "Plop",           file: "assets/sounds/others/plop.mp3" }
        ]
    }
];

/* ── Soundboard Overlay ───────────────────────────── */
var sbOverlay = document.getElementById('sbOverlay');
var sbContent = document.getElementById('sbContent');
var sbBackBtn = document.getElementById('sbBackBtn');

function sbOpen() {
    sbBuildUI();
    sbPreload();
    sbOverlay.classList.add('visible');
}

function sbClose() {
    sbOverlay.classList.remove('visible');
}

sbBackBtn.addEventListener('click', sbClose);

function sbBuildUI() {
    sbContent.innerHTML = '';
    SOUND_LIBRARY.forEach(function(category) {
        var catEl = document.createElement('div');
        catEl.className = 'sb-category';
        catEl.innerHTML =
            '<div class="sb-category-header">' +
                '<span class="section-title">' + category.label + '</span>' +
                '<span class="sb-category-chevron">&#9662;</span>' +
            '</div>' +
            '<div class="btn-grid"></div>';

        var grid = catEl.querySelector('.btn-grid');
        category.sounds.forEach(function(sound) {
            var btn = document.createElement('button');
            btn.className = 'btn';
            btn.textContent = sound.label;
            btn.title = 'Click to place at playhead, or drag to the timeline';
            var extensionRoot = cs ? cs.getSystemPath('extension') : '.';
            var filePath = (extensionRoot + '/' + sound.file).replace(/\\/g, '/');
            btn.style.cursor = 'grab';
            btn.setAttribute('draggable', 'true');
            btn._dragged = false;
            btn.addEventListener('dragstart', function(e) {
                btn._dragged = true;
                try {
                    e.dataTransfer.effectAllowed = 'copy';
                    e.dataTransfer.setData('com.adobe.cep.dnd.file.0', filePath);
                } catch (err) {}
            });
            btn.addEventListener('click', function() {
                if (btn._dragged) { btn._dragged = false; return; }   // click fired after a drag — ignore
                sbPlaceSound(sound, btn);
            });
            grid.appendChild(btn);
        });

        catEl.querySelector('.sb-category-header').addEventListener('click', function() {
            catEl.classList.toggle('collapsed');
        });

        sbContent.appendChild(catEl);
    });
}

function sbPlaceSound(sound, btn) {
    var extensionRoot = cs ? cs.getSystemPath('extension') : '.';
    var safePath = (extensionRoot + '/' + sound.file).replace(/\\/g, '/');
    var safeLabel = sound.label.replace(/"/g, '\\"');
    setStatus('Placing ' + sound.label + '...', 'busy');
    evalScript(
        dmPrJsxLoad() + ' placeSoundAtPlayhead("' + safePath + '", "' + safeLabel + '");',
        function(res) {
            if (!res || res === 'false' || res === 'EvalScript error.') {
                handleResult('Error: could not place clip — check timeline');
            } else {
                handleResult(res, sound.label + ' placed');
            }
        }
    );
}

function sbPreload() {
    var extensionRoot = cs ? cs.getSystemPath('extension') : '.';
    var paths = [];
    SOUND_LIBRARY.forEach(function(cat) {
        cat.sounds.forEach(function(sound) {
            paths.push((extensionRoot + '/' + sound.file).replace(/\\/g, '/'));
        });
    });
    var escapedJSON = JSON.stringify(paths).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
    evalScript(dmPrJsxLoad() + ' preloadSounds(\'' + escapedJSON + '\');');
}


/* ── Auth ─────────────────────────────────────────── */
var authOverlay   = document.getElementById('authOverlay');
var authLoginBtn  = document.getElementById('authLoginBtn');
var authStatus    = document.getElementById('authStatus');
var authLogoutBtn = document.getElementById('authLogoutBtn');

function authShowLogin() {
    authOverlay.classList.add('visible');
    authLogoutBtn.classList.remove('visible');
    authStatus.textContent = '';
}

function authShowApp(email) {
    authOverlay.classList.remove('visible');
    authLogoutBtn.classList.add('visible');
    authLogoutBtn.title = 'Sign out (' + email + ')';
}

authLoginBtn.addEventListener('click', function() {
    authLoginBtn.disabled = true;
    authStatus.style.color = 'var(--text-2)';
    authStatus.textContent = 'Opening Google sign-in...';

    DmAuth.login(function(email) {
        authShowApp(email);
        setStatus('Welcome, ' + email.split('@')[0] + '!', 'success');
    }, function(err) {
        authLoginBtn.disabled = false;
        authStatus.style.color = 'var(--error)';
        authStatus.textContent = err;
    });
});

authLogoutBtn.addEventListener('click', function() {
    DmAuth.logout();
    authShowLogin();
    setStatus('Ready', 'idle');
});

/* Security edition: no unattended downloads or remote code writes. */
/* Color Grade assets ship as .prproj.b64. prEnsureAGItems decoded them in
   ExtendScript one character at a time with string +=, which is quadratic and
   never finished on Macs that only have the .b64 copies (every Mac except the
   dev one): "Loading LUTs..." forever. Decode them here with Node (instant),
   into a per-user cache, and hand that folder to the JSX, which then finds the
   .prproj files and skips its own decoder. Written atomically, gzip-checked. */
function dmPrepareGradeAssets() {
    var fs=require('fs'),path=require('path'),os=require('os');
    var src=cs.getSystemPath('extension')+'/assets/grade';
    var out=path.join(os.homedir(),'Library','Application Support','DM Tools','grade-assets');
    fs.mkdirSync(out,{recursive:true});
    var count=0;
    fs.readdirSync(src).forEach(function(f){
        var m=f.match(/^(.+\.prproj)(\.b64)?$/); if(!m)return;
        if(m[2]&&fs.existsSync(path.join(src,m[1])))return;      // plain copy present: use it instead
        var buf=m[2]?Buffer.from(fs.readFileSync(path.join(src,f),'utf8').replace(/\s/g,''),'base64'):fs.readFileSync(path.join(src,f));
        if(buf.length<2||buf[0]!==0x1f||buf[1]!==0x8b)throw new Error('invalid asset '+m[1]);
        var dest=path.join(out,m[1]),same=false;
        try{same=fs.readFileSync(dest).equals(buf);}catch(_){}
        if(!same){var tmp=dest+'.tmp-'+process.pid;fs.writeFileSync(tmp,buf);fs.renameSync(tmp,dest);}
        count++;
    });
    if(count<15)throw new Error('only '+count+' of 15 grade assets found');
    return out;
}

/* Native ffmpeg first on Apple Silicon: the Intel build (bin/ffmpeg) needs
   Rosetta, which macOS is phasing out; without it spawn fails with
   EBADARCH ("Unknown system error -86"). Intel Macs keep using bin/ffmpeg. */
window.DM_BUNDLED_FFMPEG = function () {
    try {
        var fs=require('fs'),base=cs.getSystemPath('extension')+'/bin/';
        var order=process.arch==='arm64'?['ffmpeg-arm64','ffmpeg']:['ffmpeg'];
        for(var i=0;i<order.length;i++){if(fs.existsSync(base+order[i]))return base+order[i];}
    } catch (_) {}
    return null;
};
document.addEventListener('DOMContentLoaded', function () {
    detectHost();
    var vb=document.getElementById('versionBadge');if(vb)vb.textContent=DmUpdater.version;
    DmUpdater.check(function(version,failed,notes){
        var ov=document.createElement('div');ov.className='dm-update-overlay';
        var card=document.createElement('div');card.className='dm-update-card';card.setAttribute('role','dialog');card.setAttribute('aria-modal','true');card.setAttribute('aria-labelledby','dmUpdateTitle');ov.appendChild(card);
        var eyebrow=document.createElement('span');eyebrow.className='dm-update-eyebrow';eyebrow.textContent='UPDATE INSTALLED';card.appendChild(eyebrow);
        var title=document.createElement('h3');title.id='dmUpdateTitle';title.textContent='DM Tools '+version;card.appendChild(title);
        var content=document.createElement('div');content.className='dm-update-notes';card.appendChild(content);
        notes.forEach(function(note){var plain=note.replace(/<[^>]*>/g,'');if(plain==='DM Tools '+version)return;var p=document.createElement('p');p.textContent=plain;content.appendChild(p);});
        var hint=document.createElement('p');hint.className='dm-update-hint';hint.textContent='Close and reopen DM Tools to load the new version.';card.appendChild(hint);
        var close=document.createElement('button');close.type='button';close.className='dm-update-close';close.textContent='Got it';close.onclick=function(){ov.remove();};card.appendChild(close);document.body.appendChild(ov);close.focus();
    },function(){},function(message){setStatus(message,'error');});
    DmAuth.checkAuth(function(email){authShowApp(email);setStatus('Ready','idle');},authShowLogin);
});

/* Guided preparation for Pin Drop and Key + Stroke. */
var dmTrackedMode = null, dmTrackedComp = 0, dmTrackedTarget = null, dmTrackedBusy = false;
function dmStartTracked(mode) {
    if (dmTrackedBusy) return;
    dmTrackedMode=mode; dmTrackedComp=0; dmTrackedTarget=null;
    document.getElementById('trackedGuide').style.display='';
    document.getElementById('trackedGuideTitle').textContent=mode==='pin'?'Pin Drop setup':'Key + Stroke setup';
    dmContinueTracked(true);
}
function dmContinueTracked(start) {
    if (!dmTrackedMode || dmTrackedBusy) return;
    dmTrackedBusy=true;
    var btn=document.getElementById('trackedGuideContinue');
    btn.disabled=true;
    var mode=dmTrackedMode;
    document.getElementById('trackedGuideText').textContent='Checking selected layer...';
    evalScript('$.evalFile("'+getJsxPath()+'"); dmTrackedStep("'+mode+'",'+(start?'true':'false')+','+dmTrackedComp+');',function(res) {
        dmTrackedBusy=false; btn.disabled=false;
        if (dmTrackedMode!==mode) return;
        var parts=String(res||'').split('|'), message='';
        if(parts[0]==='READY') {
            dmTrackedComp=Number(parts[1]);
            dmTrackedTarget={comp:dmTrackedComp,index:Number(parts[2]),name:parts[3]};
            if(mode==='pin') {
                document.getElementById('trackedGuide').style.display='none'; dmTrackedMode=null; pinDropOpen();
            } else {
                dmTrackedBusy=true;btn.disabled=true;
                evalScript(dmTrackedGuard('stroke')+'keyStroke();})()',function(result) {
                    dmTrackedBusy=false;btn.disabled=false;
                    if(result && result.indexOf('Error')===0) {document.getElementById('trackedGuideText').textContent=result;return;}
                    document.getElementById('trackedGuide').style.display='none';dmTrackedMode=null;dmTrackedTarget=null;
                    handleResult(result,'Key + Stroke applied!');
                });
            }
            return;
        }
        if(parts[0]==='TRACK') {
            dmTrackedComp=Number(parts[1]);
            message=mode==='pin'?'Wait for camera tracking to finish. In the composition, select the house point, right-click and choose Create Null and Camera (or Create Null if the tracked camera already exists). Select that null, then Continue.':'Wait for camera tracking to finish. Select points on the same ground plane, right-click and choose Create Solid and Camera (or Create Solid if the tracked camera already exists). Draw a closed mask around the boundary on that solid, select it, then Apply.';
        } else if(parts[0]==='MASK') {
            dmTrackedComp=Number(parts[1]);message='Draw a closed mask around the property boundary on the selected tracked solid. Keep that solid selected, then Apply.';
        } else message=parts[0]==='ERROR'?parts.slice(1).join('|'):'Could not read the selection. Open a composition in After Effects and try again.';
        document.getElementById('trackedGuideText').textContent=message;
        btn.textContent=mode==='pin'?'Continue':'Apply';
    });
}
function dmTrackedGuard(mode) {
    var t=dmTrackedTarget;
    if(!t) return '(function(){return "Error: Start the tracked setup again.";';
    return '$.evalFile("'+getJsxPath()+'"); (function(){var error=dmTrackedValidate("'+mode+'",'+t.comp+','+t.index+','+JSON.stringify(t.name)+'); if(error)return error; return ';
}
function dmTrackedPinScript(script) {
    return dmTrackedGuard('pin')+script.slice(script.indexOf(';')+1)+'})()';
}
document.getElementById('trackedGuideContinue').addEventListener('click',function(){dmContinueTracked(false);});
document.getElementById('trackedGuideCancel').addEventListener('click',function(){
    if(dmTrackedBusy)return;
    dmTrackedMode=null;dmTrackedComp=0;dmTrackedTarget=null;
    document.getElementById('trackedGuide').style.display='none';
});
