/**
 * EditAccel — Dependency Checker
 * Verifies that required external binaries are available.
 */
'use strict';

var spawnHelper = require('./spawn-helper');

var DepChecker = {

    /**
     * Check if yt-dlp is available and return its version.
     *
     * @param {string} ytdlpPath - Path to yt-dlp binary
     * @param {function} callback - callback(ok: boolean, message: string)
     */
    checkYtdlp: function (ytdlpPath) {
        ytdlpPath = ytdlpPath || spawnHelper.bundledBin('yt-dlp');
        return new Promise(function (resolve) {
            var stdout = '';
            var proc = spawnHelper.spawn(ytdlpPath, ['--version'], {
                stdio: ['ignore', 'pipe', 'pipe']
            });
            proc.stdout.on('data', function (data) {
                stdout += data.toString();
            });
            proc.on('close', function (code) {
                if (code === 0 && stdout.trim()) {
                    resolve({ ok: true, message: 'yt-dlp ' + stdout.trim() });
                } else {
                    resolve({ ok: false, message: 'yt-dlp not found at: ' + ytdlpPath });
                }
            });
            proc.on('error', function () {
                resolve({ ok: false, message: 'yt-dlp not found at: ' + ytdlpPath });
            });
        });
    },

    /**
     * Check if rembg-cli is available.
     *
     * @param {string} rembgPath - Path to rembg-cli binary
     */
    checkRembg: function (rembgPath) {
        rembgPath = rembgPath || spawnHelper.bundledBin('rembg-cli');
        return new Promise(function (resolve) {
            var proc = spawnHelper.spawn(rembgPath, ['--help'], {
                stdio: ['ignore', 'pipe', 'pipe']
            });
            proc.on('close', function (code) {
                // rembg-cli with wrong args exits with 1 but still means it's found
                resolve({ ok: true, message: 'rembg-cli is available' });
            });
            proc.on('error', function () {
                resolve({ ok: false, message: 'rembg-cli not found at: ' + rembgPath });
            });
        });
    },

    /**
     * Run all dependency checks.
     *
     * @param {Object} settings - { ytdlpPath, rembgPath, pexelsKey, pixabayKey }
     * @returns {Promise<Array>} Array of { name, ok, message, critical }
     */
    checkAll: function (settings) {
        settings = settings || {};
        return Promise.all([
            DepChecker.checkYtdlp(settings.ytdlpPath),
            DepChecker.checkRembg(settings.rembgPath)
        ]).then(function (results) {
            var checks = [
                { name: 'yt-dlp', ok: results[0].ok, message: results[0].message, critical: true },
                { name: 'rembg-cli', ok: results[1].ok, message: results[1].message, critical: false }
            ];

            // API key checks (soft warnings)
            checks.push({
                name: 'Pexels API Key',
                ok: !!(settings.pexelsKey && settings.pexelsKey.trim()),
                message: settings.pexelsKey ? 'Key configured' : 'Not set (needed for Recommend tab)',
                critical: false
            });
            checks.push({
                name: 'Pixabay API Key',
                ok: !!(settings.pixabayKey && settings.pixabayKey.trim()),
                message: settings.pixabayKey ? 'Key configured' : 'Not set (needed for Recommend tab)',
                critical: false
            });

            return checks;
        });
    }
};

module.exports = DepChecker;
