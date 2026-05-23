/**
 * EditAccel — Periods Tab
 * Phase 1: scan markers, validate, preview, export spec.json + prompt.md.
 */
/* globals EditAccelBridge, EditAccelSettings, escapeHtml */
'use strict';

var PeriodsTab = (function () {
    var _scan = null;          // last scan result
    var _lastSpec = null;       // last built spec object
    var _lastPrompt = '';       // last rendered prompt
    var _captionEntries = [];   // [{startSeconds, endSeconds, text}]
    var _captionSource = '';    // 'sequence' | 'srt' | ''
    var _captionDebug = '';     // debug info from ExtendScript

    function init() {
        var pc = document.getElementById('periods-period-color');
        var ec = document.getElementById('periods-event-color');
        EditAccelBridge.populateMarkerColorSelect(pc);
        EditAccelBridge.populateMarkerColorSelect(ec);
        pc.value = EditAccelSettings.get('periodsPeriodColor');
        ec.value = EditAccelSettings.get('periodsEventColor');

        document.getElementById('periods-scan').addEventListener('click', scan);
        document.getElementById('periods-copy-spec').addEventListener('click', copySpec);
        document.getElementById('periods-copy-prompt').addEventListener('click', copyPrompt);
        document.getElementById('periods-export').addEventListener('click', exportToFolder);
        document.getElementById('periods-srt-browse').addEventListener('click', browseSrt);
        document.getElementById('periods-srt-clear').addEventListener('click', clearSrt);
    }

    function scan() {
        var pColor = parseInt(document.getElementById('periods-period-color').value, 10);
        var eColor = parseInt(document.getElementById('periods-event-color').value, 10);

        EditAccelBridge.getPeriodsAndEvents(pColor, eColor).then(function (result) {
            _scan = result;
            // If we don't have an SRT loaded, try sequence captions
            if (_captionSource !== 'srt') {
                return EditAccelBridge.getSequenceCaptions().then(function (cap) {
                    _captionEntries = (cap && cap.entries) || [];
                    _captionSource = _captionEntries.length > 0 ? 'sequence' : '';
                    _captionDebug = (cap && cap.debug) || '';
                    updateTranscriptStatus();
                    buildPreviewAndArtifacts();
                }).catch(function (err) {
                    _captionEntries = [];
                    _captionSource = '';
                    _captionDebug = 'error: ' + err;
                    updateTranscriptStatus();
                    buildPreviewAndArtifacts();
                });
            } else {
                updateTranscriptStatus();
                buildPreviewAndArtifacts();
            }
        }).catch(function (err) {
            alert('Failed to scan markers: ' + err);
        });
    }

    function browseSrt() {
        var script = 'var f = File.openDialog("Select SRT File", "*.srt"); if (f) { f.fsName } else { "null" }';
        EditAccelBridge.cs.evalScript(script, function (res) {
            if (!res || res === 'null' || res === 'EvalScript error.' ||
                res === 'EvalScript_ErrMessage' || res === 'undefined') return;
            var srtPath = res.replace(/^"|"$/g, '');
            document.getElementById('periods-srt-path').value = srtPath;
            loadSrt(srtPath);
        });
    }

    function loadSrt(srtPath) {
        var fs = require('fs');
        var Exp = EditAccelBridge.getPeriodsExport();
        try {
            var raw = fs.readFileSync(srtPath, 'utf8');
            _captionEntries = Exp.parseSrt(raw);
            _captionSource = 'srt';
            _captionDebug = 'srt: ' + srtPath;
        } catch (e) {
            _captionEntries = [];
            _captionSource = '';
            _captionDebug = 'srt read failed: ' + e.message;
        }
        updateTranscriptStatus();
        if (_scan) {
            buildPreviewAndArtifacts();
        }
    }

    function clearSrt() {
        document.getElementById('periods-srt-path').value = '';
        _captionEntries = [];
        _captionSource = '';
        _captionDebug = '';
        updateTranscriptStatus();
        if (_scan) buildPreviewAndArtifacts();
    }

    function updateTranscriptStatus() {
        var el = document.getElementById('periods-transcript-status');
        if (!el) return;
        if (_captionEntries.length > 0) {
            el.innerHTML = '<span style="color:#66BB6A;">✓ ' + _captionEntries.length +
                ' transcript entries (' + _captionSource + ')</span>';
        } else {
            var msg = '<span style="color:#FFB74D;">No transcript loaded.</span> ' +
                'Try Text panel → ··· → <strong>Export to SRT file</strong>, then click Browse SRT above.';
            if (_captionDebug) msg += '<br><span style="color:#666;">debug: ' + escapeHtml(_captionDebug) + '</span>';
            el.innerHTML = msg;
        }
    }

    function buildPreviewAndArtifacts() {
        rebuildArtifacts();
        renderPreview();
        document.getElementById('periods-preview').style.display = 'block';
        document.getElementById('periods-actions').style.display = 'flex';
    }

    function renderPreview() {
        var list = document.getElementById('periods-list');
        list.innerHTML = '';

        if (!_scan || _scan.periods.length === 0) {
            list.innerHTML = '<div style="color:#999; padding:8px;">No periods found. Add duration markers with the chosen Period color.</div>';
        } else {
            var presets = EditAccelSettings.get('periodsPresets') || [];
            _scan.periods.forEach(function (p, i) {
                var box = document.createElement('div');
                box.style.cssText = 'background:#1A1A1A; border:1px solid #333; border-radius:3px; padding:8px; margin-bottom:6px;';

                // Title (marker name) — prominent
                var titleEl = document.createElement('div');
                titleEl.style.cssText = 'font-size:12px; font-weight:600; color:#E1E1E1; margin-bottom:2px;';
                titleEl.textContent = p.title || '(untitled)';
                box.appendChild(titleEl);

                // Meta line
                var meta = document.createElement('div');
                meta.style.cssText = 'font-size:10px; color:#888; margin-bottom:4px;';
                meta.textContent = p.timecode + ' · ' + p.durationSeconds.toFixed(2) + 's · ' +
                    p.events.length + ' event(s)';
                box.appendChild(meta);

                // Marker comment (notes)
                if (p.notes) {
                    var notesEl = document.createElement('div');
                    notesEl.style.cssText = 'font-size:11px; color:#BBB; background:#0F0F0F; border-left:2px solid #444; padding:4px 6px; margin-bottom:4px; white-space:pre-wrap;';
                    notesEl.textContent = p.notes;
                    box.appendChild(notesEl);
                }

                // Sequence key + preset dropdown row
                var header = document.createElement('div');
                header.style.cssText = 'display:flex; align-items:center; gap:6px; margin-bottom:4px;';

                var keyInput = document.createElement('input');
                keyInput.type = 'text';
                keyInput.value = p.key;
                keyInput.style.cssText = 'flex:1; font-family:monospace; font-size:11px;';
                keyInput.addEventListener('input', function () {
                    _scan.periods[i].key = this.value.trim() || p.key;
                    rebuildArtifacts();
                });

                var presetSel = document.createElement('select');
                presetSel.style.cssText = 'flex:0 0 130px; font-size:11px;';
                var blankOpt = document.createElement('option');
                blankOpt.value = '';
                blankOpt.textContent = '— preset —';
                presetSel.appendChild(blankOpt);
                presets.forEach(function (preset) {
                    if (!preset.name) return;
                    var opt = document.createElement('option');
                    opt.value = preset.name;
                    opt.textContent = preset.name;
                    if (preset.name === p.preset) opt.selected = true;
                    presetSel.appendChild(opt);
                });
                presetSel.addEventListener('change', function () {
                    _scan.periods[i].preset = this.value || null;
                    rebuildArtifacts();
                    renderIssues();
                });

                header.appendChild(keyInput);
                header.appendChild(presetSel);
                box.appendChild(header);

                if (p.events.length > 0) {
                    var evList = document.createElement('div');
                    evList.style.cssText = 'font-size:11px; color:#CCC; padding-left:8px;';
                    p.events.forEach(function (e) {
                        var row = document.createElement('div');
                        row.innerHTML = '<span style="color:#00BFA5;">' + e.timeRelativeSeconds.toFixed(2) + 's</span> ' +
                            escapeHtml(e.label) +
                            (e.payload ? ' <span style="color:#888;">— ' + escapeHtml(e.payload) + '</span>' : '');
                        evList.appendChild(row);
                    });
                    box.appendChild(evList);
                }

                // Transcript for this period (if available)
                var specPeriod = _lastSpec && _lastSpec.periods.find(function (sp) { return sp.key === p.key; });
                var transcript = specPeriod && specPeriod.transcript;
                if (transcript) {
                    var tHeader = document.createElement('div');
                    tHeader.style.cssText = 'font-size:10px; color:#888; margin-top:6px; margin-bottom:2px;';
                    tHeader.textContent = 'TRANSCRIPT (rebased)';
                    box.appendChild(tHeader);

                    var tEl = document.createElement('div');
                    tEl.style.cssText = 'font-size:11px; color:#90CAF9; background:#0F1A26; border-left:2px solid #2E4D6B; padding:4px 6px; white-space:pre-wrap; max-height:120px; overflow-y:auto;';
                    tEl.textContent = transcript;
                    box.appendChild(tEl);
                }

                list.appendChild(box);
            });
        }

        renderIssues();
    }

    function renderIssues() {
        var issuesEl = document.getElementById('periods-issues');
        var msgs = [];
        if (_scan.orphanEvents && _scan.orphanEvents.length > 0) {
            msgs.push('🔴 ' + _scan.orphanEvents.length + ' event(s) outside any period');
        }
        if (_scan.overlaps && _scan.overlaps.length > 0) {
            msgs.push('🟡 ' + _scan.overlaps.length + ' overlapping period(s)');
        }
        var missing = _scan.periods.filter(function (p) { return !p.preset; });
        if (missing.length > 0) {
            msgs.push('🟡 ' + missing.length + ' period(s) missing preset');
        }
        if (msgs.length > 0) {
            issuesEl.innerHTML = msgs.join(' · ');
            issuesEl.style.display = 'block';
        } else {
            issuesEl.style.display = 'none';
        }
    }

    function loadStyleContract() {
        var fs = require('fs');
        var path = require('path');
        var configured = EditAccelSettings.get('periodsContractPath') || '';
        var contractPath;
        if (configured) {
            contractPath = path.isAbsolute(configured) ?
                configured :
                path.join(EditAccelBridge.getExtensionPath(), configured);
        } else {
            contractPath = path.join(EditAccelBridge.getExtensionPath(), 'config', 'style-contract.json');
        }
        try {
            var raw = fs.readFileSync(contractPath, 'utf8');
            return { path: contractPath, data: JSON.parse(raw) };
        } catch (e) {
            return { path: contractPath, data: { channel: '' }, error: e.message };
        }
    }

    function loadPromptTemplate() {
        var fs = require('fs');
        var path = require('path');
        var tplPath = path.join(EditAccelBridge.getExtensionPath(), 'config', 'prompt-template.md');
        try {
            return fs.readFileSync(tplPath, 'utf8');
        } catch (e) {
            return '# (prompt template missing at ' + tplPath + ')\n';
        }
    }

    function rebuildArtifacts() {
        if (!_scan) return;
        var Exp = EditAccelBridge.getPeriodsExport();
        var contract = loadStyleContract();
        var template = loadPromptTemplate();
        var presets = EditAccelSettings.get('periodsPresets') || [];

        var transcriptByKey = Exp.sliceTranscriptByPeriods(_captionEntries, _scan.periods);
        _lastSpec = Exp.buildSpec(_scan, presets, transcriptByKey, contract.data.channel || '');
        _lastPrompt = Exp.renderPrompt(template, _lastSpec, contract.path, '<run folder will be created on export>');
    }

    function copyToClipboard(text, btnId) {
        var ta = document.createElement('textarea');
        ta.value = text;
        document.body.appendChild(ta);
        ta.select();
        try { document.execCommand('copy'); } catch (e) {}
        document.body.removeChild(ta);
        var btn = document.getElementById(btnId);
        var orig = btn.textContent;
        btn.textContent = 'Copied!';
        setTimeout(function () { btn.textContent = orig; }, 1500);
    }

    function copySpec() {
        if (!_lastSpec) return;
        copyToClipboard(JSON.stringify(_lastSpec, null, 2), 'periods-copy-spec');
    }

    function copyPrompt() {
        if (!_lastPrompt) return;
        copyToClipboard(_lastPrompt, 'periods-copy-prompt');
    }

    function exportToFolder() {
        if (!_scan) return;
        var progressEl = document.getElementById('periods-progress');
        progressEl.style.display = 'block';
        progressEl.textContent = 'Resolving project path...';

        EditAccelBridge.getProjectPath().then(function (result) {
            var path = require('path');
            var projectDir = path.dirname(result.path);
            var Exp = EditAccelBridge.getPeriodsExport();
            var contract = loadStyleContract();
            var template = loadPromptTemplate();
            var presets = EditAccelSettings.get('periodsPresets') || [];
            var transcriptByKey = Exp.sliceTranscriptByPeriods(_captionEntries, _scan.periods);

            var run = Exp.writeRun(
                projectDir,
                _scan,
                presets,
                transcriptByKey,
                contract.data.channel || '',
                template,
                contract.path
            );
            // Bake the real run folder into the in-memory prompt so subsequent
            // "Copy prompt.md" produces a prompt with the real path.
            _lastPrompt = Exp.renderPrompt(template, _lastSpec, contract.path, run.runFolder);
            progressEl.innerHTML = 'Exported to <code>' + escapeHtml(run.runFolder) + '</code><br>' +
                '<span style="color:#888;">spec.json + prompt.md · run folder baked into Copy prompt</span>';
        }).catch(function (err) {
            progressEl.innerHTML = '<span style="color:#EF5350;">Export failed: ' + escapeHtml(String(err)) + '</span>';
        });
    }

    return { init: init };
})();
