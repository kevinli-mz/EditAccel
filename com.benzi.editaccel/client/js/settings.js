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
        setupComplete: false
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
        save();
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
        defaults: defaults
    };
})();
