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
    }

    function scan() {
        var pColor = parseInt(document.getElementById('periods-period-color').value, 10);
        var eColor = parseInt(document.getElementById('periods-event-color').value, 10);

        EditAccelBridge.getPeriodsAndEvents(pColor, eColor).then(function (result) {
            _scan = result;
            buildPreviewAndArtifacts();
        }).catch(function (err) {
            alert('Failed to scan markers: ' + err);
        });
    }

    function buildPreviewAndArtifacts() {
        renderPreview();
        rebuildArtifacts();
        document.getElementById('periods-preview').style.display = 'block';
        document.getElementById('periods-actions').style.display = 'flex';
    }

    function renderPreview() {
        var list = document.getElementById('periods-list');
        list.innerHTML = '';

        if (!_scan || _scan.periods.length === 0) {
            list.innerHTML = '<div style="color:#999; padding:8px;">No periods found. Add duration markers with the chosen Period color.</div>';
        } else {
            _scan.periods.forEach(function (p, i) {
                var box = document.createElement('div');
                box.style.cssText = 'background:#1A1A1A; border:1px solid #333; border-radius:3px; padding:8px; margin-bottom:6px;';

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

                var presetBadge = document.createElement('span');
                var presetText = p.preset ? 'preset: ' + p.preset : 'no preset';
                presetBadge.textContent = presetText;
                presetBadge.style.cssText = 'font-size:10px; padding:2px 6px; border-radius:2px; background:' +
                    (p.preset ? '#1A3A2F' : '#3A2F1A') + '; color:' +
                    (p.preset ? '#66BB6A' : '#FFB74D') + ';';

                header.appendChild(keyInput);
                header.appendChild(presetBadge);
                box.appendChild(header);

                var meta = document.createElement('div');
                meta.style.cssText = 'font-size:10px; color:#888; margin-bottom:4px;';
                meta.textContent = p.timecode + ' · ' + p.durationSeconds.toFixed(2) + 's · ' +
                    p.events.length + ' event(s)';
                box.appendChild(meta);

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

        // Phase 1: no transcript yet — empty transcript object
        _lastSpec = Exp.buildSpec(_scan, presets, {}, contract.data.channel || '');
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

            var run = Exp.writeRun(
                projectDir,
                _scan,
                presets,
                {},  // Phase 1: no transcript
                contract.data.channel || '',
                template,
                contract.path
            );
            progressEl.innerHTML = 'Exported to <code>' + escapeHtml(run.runFolder) + '</code><br>' +
                '<span style="color:#888;">spec.json + prompt.md</span>';
        }).catch(function (err) {
            progressEl.innerHTML = '<span style="color:#EF5350;">Export failed: ' + escapeHtml(String(err)) + '</span>';
        });
    }

    return { init: init };
})();
