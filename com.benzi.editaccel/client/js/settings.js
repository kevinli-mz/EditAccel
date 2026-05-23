/**
 * EditAccel — Settings Module
 * Persists settings in CEP localStorage.
 */
/* globals EditAccelBridge */
'use strict';

var EditAccelSettings = (function () {
    var STORAGE_KEY = 'editaccel_settings';

    var defaults = {
        savePath: 'media/editaccel/',
        durationMode: 'default',
        customDuration: 5,
        defaultTrack: 1,
        pexelsKey: '',
        pixabayKey: '',
        ytdlpPath: '',
        rembgPath: '',
        setupComplete: false,
        // Periods tab
        periodsPeriodColor: 6,   // Blue
        periodsEventColor: 4,    // Yellow
        periodsContractPath: '', // blank → default <ext>/config/style-contract.json
        periodsPresets: [
            { name: 'quote',    prompt: 'A spoken quote rendered as a brand-styled text card.' },
            { name: 'concept',  prompt: 'A sequence of concept cards revealing key ideas one beat at a time.' },
            { name: 'workflow', prompt: 'A step-by-step workflow / process reveal.' }
        ],
        whisperLang: 'zh',
        whisperModel: 'large-v3',
        whisperEngine: 'whisper-cpp',
        claudePath: ''
    };

    var _settings = {};

    function load() {
        try {
            var stored = localStorage.getItem(STORAGE_KEY);
            if (stored) {
                _settings = JSON.parse(stored);
            }
        } catch (e) {
            _settings = {};
        }
        // Migrate old pythonPath key
        if (_settings.pythonPath !== undefined) {
            delete _settings.pythonPath;
        }
        // Merge defaults for missing keys
        Object.keys(defaults).forEach(function (key) {
            if (_settings[key] === undefined) {
                _settings[key] = defaults[key];
            }
        });
    }

    function save() {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(_settings));
        } catch (e) {
            console.error('Failed to save settings:', e);
        }
    }

    function get(key) {
        return _settings[key];
    }

    function set(key, value) {
        _settings[key] = value;
    }

    function getAll() {
        return Object.assign({}, _settings);
    }

    /** Populate Settings panel UI from stored values. */
    function populateUI() {
        document.getElementById('set-save-path').value = _settings.savePath || defaults.savePath;
        document.getElementById('set-duration-mode').value = _settings.durationMode || defaults.durationMode;
        document.getElementById('set-custom-duration').value = _settings.customDuration || defaults.customDuration;
        document.getElementById('set-default-track').value = (_settings.defaultTrack || defaults.defaultTrack) + 1;
        document.getElementById('set-pexels-key').value = _settings.pexelsKey || '';
        document.getElementById('set-pixabay-key').value = _settings.pixabayKey || '';
        document.getElementById('set-ytdlp-path').value = _settings.ytdlpPath || '';
        document.getElementById('set-rembg-path').value = _settings.rembgPath || '';
        // Periods
        if (typeof EditAccelBridge !== 'undefined') {
            var pc = document.getElementById('set-periods-period-color');
            var ec = document.getElementById('set-periods-event-color');
            if (pc && pc.options.length === 0) EditAccelBridge.populateMarkerColorSelect(pc);
            if (ec && ec.options.length === 0) EditAccelBridge.populateMarkerColorSelect(ec);
            if (pc) pc.value = _settings.periodsPeriodColor;
            if (ec) ec.value = _settings.periodsEventColor;
        }
        var cp = document.getElementById('set-periods-contract-path');
        if (cp) cp.value = _settings.periodsContractPath || '';
        var wl = document.getElementById('set-whisper-lang');
        if (wl) wl.value = _settings.whisperLang || 'zh';
        var wm = document.getElementById('set-whisper-model');
        if (wm) wm.value = _settings.whisperModel || 'large-v3';
        var we = document.getElementById('set-whisper-engine');
        if (we) we.value = _settings.whisperEngine || 'whisper-cpp';
        var cl = document.getElementById('set-claude-path');
        if (cl) cl.value = _settings.claudePath || '';
        renderPresetsList();
        loadPromptTemplateIntoUI();
    }

    function getExtPath() {
        // Avoid dependency on EditAccelBridge for path resolution
        try {
            var cs = new CSInterface();
            return cs.getSystemPath(SystemPath.EXTENSION);
        } catch (e) { return ''; }
    }

    function loadPromptTemplateIntoUI() {
        var ta = document.getElementById('set-prompt-template');
        if (!ta) return;
        var fs = require('fs');
        var path = require('path');
        var p = path.join(getExtPath(), 'config', 'prompt-template.md');
        try {
            ta.value = fs.readFileSync(p, 'utf8');
            var status = document.getElementById('set-prompt-status');
            if (status) status.textContent = 'loaded from ' + p;
        } catch (e) {
            ta.value = '';
            var s2 = document.getElementById('set-prompt-status');
            if (s2) s2.textContent = 'failed to load: ' + e.message;
        }
    }

    function savePromptTemplateFromUI() {
        var ta = document.getElementById('set-prompt-template');
        if (!ta) return;
        var fs = require('fs');
        var path = require('path');
        var p = path.join(getExtPath(), 'config', 'prompt-template.md');
        try {
            fs.writeFileSync(p, ta.value, 'utf8');
        } catch (e) {
            console.error('Failed to save prompt template:', e);
        }
    }

    function resetPromptTemplate() {
        var fs = require('fs');
        var path = require('path');
        var defaultPath = path.join(getExtPath(), 'config', 'prompt-template.default.md');
        var targetPath = path.join(getExtPath(), 'config', 'prompt-template.md');
        try {
            var def = fs.readFileSync(defaultPath, 'utf8');
            fs.writeFileSync(targetPath, def, 'utf8');
            var ta = document.getElementById('set-prompt-template');
            if (ta) ta.value = def;
            var status = document.getElementById('set-prompt-status');
            if (status) status.textContent = 'reset from default';
        } catch (e) {
            var s2 = document.getElementById('set-prompt-status');
            if (s2) s2.textContent = 'reset failed: ' + e.message;
        }
    }

    function renderPresetsList() {
        var container = document.getElementById('set-presets-list');
        if (!container) return;
        container.innerHTML = '';
        var presets = _settings.periodsPresets || [];
        presets.forEach(function (p, idx) {
            var row = document.createElement('div');
            row.className = 'field-mapping-row';
            row.style.flexWrap = 'wrap';
            var nameInput = document.createElement('input');
            nameInput.type = 'text';
            nameInput.value = p.name;
            nameInput.placeholder = 'name';
            nameInput.className = 'field-name';
            nameInput.style.flex = '0 0 90px';
            nameInput.addEventListener('input', function () { _settings.periodsPresets[idx].name = this.value; });

            var promptInput = document.createElement('input');
            promptInput.type = 'text';
            promptInput.value = p.prompt;
            promptInput.placeholder = 'prompt description';
            promptInput.className = 'field-source';
            promptInput.style.flex = '1';
            promptInput.addEventListener('input', function () { _settings.periodsPresets[idx].prompt = this.value; });

            var remove = document.createElement('button');
            remove.className = 'field-remove';
            remove.textContent = '×';
            remove.addEventListener('click', function () {
                _settings.periodsPresets.splice(idx, 1);
                renderPresetsList();
            });

            row.appendChild(nameInput);
            row.appendChild(promptInput);
            row.appendChild(remove);
            container.appendChild(row);
        });
    }

    /** Read values from Settings panel UI and save. */
    function saveFromUI() {
        _settings.savePath = document.getElementById('set-save-path').value.trim() || defaults.savePath;
        _settings.durationMode = document.getElementById('set-duration-mode').value;
        _settings.customDuration = parseFloat(document.getElementById('set-custom-duration').value) || defaults.customDuration;
        _settings.defaultTrack = Math.max(0, parseInt(document.getElementById('set-default-track').value, 10) - 1);
        _settings.pexelsKey = document.getElementById('set-pexels-key').value.trim();
        _settings.pixabayKey = document.getElementById('set-pixabay-key').value.trim();
        _settings.ytdlpPath = document.getElementById('set-ytdlp-path').value.trim();
        _settings.rembgPath = document.getElementById('set-rembg-path').value.trim();
        var pc = document.getElementById('set-periods-period-color');
        var ec = document.getElementById('set-periods-event-color');
        if (pc) _settings.periodsPeriodColor = parseInt(pc.value, 10);
        if (ec) _settings.periodsEventColor = parseInt(ec.value, 10);
        var cp = document.getElementById('set-periods-contract-path');
        if (cp) _settings.periodsContractPath = cp.value.trim();
        var wl = document.getElementById('set-whisper-lang');
        if (wl) _settings.whisperLang = wl.value.trim() || 'zh';
        var wm = document.getElementById('set-whisper-model');
        if (wm) _settings.whisperModel = wm.value;
        var we = document.getElementById('set-whisper-engine');
        if (we) _settings.whisperEngine = we.value;
        var cl = document.getElementById('set-claude-path');
        if (cl) _settings.claudePath = cl.value.trim();
        save();
        savePromptTemplateFromUI();
    }

    /** Get stock API keys. */
    function getStockKeys() {
        return {
            pexels: _settings.pexelsKey || '',
            pixabay: _settings.pixabayKey || ''
        };
    }

    /** Check if first-run setup has been completed. */
    function isSetupComplete() {
        return _settings.setupComplete === true;
    }

    /** Mark first-run setup as complete. */
    function markSetupComplete() {
        _settings.setupComplete = true;
        save();
    }

    // Initialize on load
    load();

    return {
        load: load,
        save: save,
        get: get,
        set: set,
        getAll: getAll,
        populateUI: populateUI,
        saveFromUI: saveFromUI,
        getStockKeys: getStockKeys,
        isSetupComplete: isSetupComplete,
        markSetupComplete: markSetupComplete,
        resetPromptTemplate: resetPromptTemplate,
        defaults: defaults
    };
})();
