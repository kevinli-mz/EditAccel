/**
 * EditAccel — CEP Bridge
 * Wraps CSInterface calls and provides Promise-based access
 * to ExtendScript functions + Node.js backend modules.
 */
/* globals CSInterface, SystemPath */
'use strict';

var EditAccelBridge = (function () {
    var cs = new CSInterface();
    var _nodeModulesLoaded = false;
    var _extensionPath = '';
    var Downloader, RembgRunner, StockAPI, DepChecker, PeriodsExport;

    // Load Node.js modules (available in CEP with --enable-nodejs)
    function loadNodeModules() {
        if (_nodeModulesLoaded) return;
        try {
            var extPath = cs.getSystemPath(SystemPath.EXTENSION);
            var nodePath = extPath + '/node/';
            Downloader = require(nodePath + 'downloader.js');
            RembgRunner = require(nodePath + 'rembg-runner.js');
            StockAPI = require(nodePath + 'stock-api.js');
            DepChecker = require(nodePath + 'dep-checker.js');
            PeriodsExport = require(nodePath + 'periods-export.js');
            _extensionPath = extPath;
            _nodeModulesLoaded = true;
        } catch (e) {
            console.error('Failed to load Node modules:', e);
        }
    }

    // ----------------------------------------------------------
    // ExtendScript helpers
    // ----------------------------------------------------------

    /** Call an ExtendScript function by name with arguments. Returns a Promise. */
    function callExtendScript(fnName, args) {
        return new Promise(function (resolve, reject) {
            var argsStr = (args || []).map(function (a) {
                if (a === null || a === undefined) return 'undefined';
                if (typeof a === 'string') return JSON.stringify(a);
                return String(a);
            }).join(', ');

            var script = fnName + '(' + argsStr + ')';

            cs.evalScript(script, function (result) {
                if (!result || result === 'EvalScript_ErrMessage' ||
                    result === 'EvalScript error.' || result === 'undefined') {
                    reject('ExtendScript error calling ' + fnName + ': ' + result);
                    return;
                }
                try {
                    var parsed = JSON.parse(result);
                    if (parsed.error) {
                        reject(parsed.error);
                    } else {
                        resolve(parsed);
                    }
                } catch (e) {
                    // Non-JSON result, return raw
                    resolve(result);
                }
            });
        });
    }

    // ----------------------------------------------------------
    // Marker color definitions (Premiere Pro's 16 colors)
    // ----------------------------------------------------------
    var MARKER_COLORS = [
        { index: 0,  name: 'Green',      hex: '#4CAF50' },
        { index: 1,  name: 'Red',        hex: '#F44336' },
        { index: 2,  name: 'Purple',     hex: '#9C27B0' },
        { index: 3,  name: 'Orange',     hex: '#FF9800' },
        { index: 4,  name: 'Yellow',     hex: '#FFEB3B' },
        { index: 5,  name: 'White',      hex: '#FFFFFF' },
        { index: 6,  name: 'Blue',       hex: '#2196F3' },
        { index: 7,  name: 'Cyan',       hex: '#00BCD4' },
        { index: 8,  name: 'Green 2',    hex: '#8BC34A' },
        { index: 9,  name: 'Fuchsia',    hex: '#E91E63' },
        { index: 10, name: 'Peach',      hex: '#FF8A65' },
        { index: 11, name: 'Lavender',   hex: '#CE93D8' },
        { index: 12, name: 'Sand',       hex: '#D7CCC8' },
        { index: 13, name: 'Seafoam',    hex: '#80CBC4' },
        { index: 14, name: 'Mint Green', hex: '#A5D6A7' },
        { index: 15, name: 'Mango',      hex: '#FFB74D' }
    ];

    // ----------------------------------------------------------
    // Public API
    // ----------------------------------------------------------
    return {
        cs: cs,
        MARKER_COLORS: MARKER_COLORS,
        loadNodeModules: loadNodeModules,

        // ExtendScript wrappers
        healthCheck: function () { return callExtendScript('healthCheck'); },
        getMarkers: function (colorIndex) { return callExtendScript('getMarkers', [colorIndex]); },
        getVideoTracks: function () { return callExtendScript('getVideoTracks'); },
        getSequenceSettings: function () { return callExtendScript('getSequenceSettings'); },
        getProjectPath: function () { return callExtendScript('getProjectPath'); },
        detectMOGRTFields: function (mogrtPath) { return callExtendScript('detectMOGRTFields', [mogrtPath]); },
        insertMOGRTWithText: function (mogrtPath, trackIndex, startTicks, customDuration, textMappings) {
            return callExtendScript('insertMOGRTWithText', [
                mogrtPath, trackIndex, startTicks, customDuration, textMappings
            ]);
        },
        importAndInsertMedia: function (filePath, trackIndex, startTicks, inPoint, outPoint, duration, scaleToFit) {
            return callExtendScript('importAndInsertMedia', [
                filePath, trackIndex, startTicks, inPoint, outPoint, duration, scaleToFit
            ]);
        },
        getPeriodsAndEvents: function (periodColor, eventColor) {
            return callExtendScript('getPeriodsAndEvents', [periodColor, eventColor]);
        },
        getSequenceCaptions: function () { return callExtendScript('getSequenceCaptions'); },
        getSequenceFirstAudioPath: function () { return callExtendScript('getSequenceFirstAudioPath'); },
        getPeriodsAndEvents: function (periodColor, eventColor) {
            return callExtendScript('getPeriodsAndEvents', [periodColor, eventColor]);
        },
        getSequenceCaptions: function () { return callExtendScript('getSequenceCaptions'); },
        getSequenceFirstAudioPath: function () { return callExtendScript('getSequenceFirstAudioPath'); },

        // Node.js module access
        getDownloader: function () { loadNodeModules(); return Downloader; },
        getRembgRunner: function () { loadNodeModules(); return RembgRunner; },
        getStockAPI: function () { loadNodeModules(); return StockAPI; },
        getDepChecker: function () { loadNodeModules(); return DepChecker; },
        getPeriodsExport: function () { loadNodeModules(); return PeriodsExport; },
        getExtensionPath: function () { loadNodeModules(); return _extensionPath; },
        getPeriodsExport: function () { loadNodeModules(); return PeriodsExport; },
        getExtensionPath: function () { loadNodeModules(); return _extensionPath; },

        /** Populate a <select> element with marker color options. */
        populateMarkerColorSelect: function (selectEl) {
            selectEl.innerHTML = '';
            MARKER_COLORS.forEach(function (c) {
                var opt = document.createElement('option');
                opt.value = c.index;
                opt.textContent = c.name;
                opt.style.color = c.hex;
                selectEl.appendChild(opt);
            });
        },

        /** Populate a <select> element with video track options. */
        populateTrackSelect: function (selectEl) {
            return callExtendScript('getVideoTracks').then(function (tracks) {
                selectEl.innerHTML = '';
                tracks.forEach(function (t) {
                    var opt = document.createElement('option');
                    opt.value = t.index;
                    opt.textContent = t.name;
                    selectEl.appendChild(opt);
                });
            }).catch(function () {
                // Fallback: 10 tracks
                selectEl.innerHTML = '';
                for (var i = 0; i < 10; i++) {
                    var opt = document.createElement('option');
                    opt.value = i;
                    opt.textContent = 'V' + (i + 1);
                    selectEl.appendChild(opt);
                }
            });
        },

        /** Resolve a relative path against the project file's directory. */
        resolveProjectPath: function (relativePath) {
            return callExtendScript('getProjectPath').then(function (result) {
                var projectPath = result.path;
                var path = require('path');
                var projectDir = path.dirname(projectPath);
                return path.join(projectDir, relativePath);
            });
        }
    };
})();
