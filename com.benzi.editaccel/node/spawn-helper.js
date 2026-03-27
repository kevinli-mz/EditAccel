/**
 * EditAccel — Spawn Helper
 * Centralised child_process.spawn wrapper that augments PATH
 * so external binaries can be found in CEP's restricted environment.
 */
'use strict';

var childProcess = require('child_process');
var path = require('path');

var EXTRA_PATHS = [
    '/usr/local/bin',
    '/opt/homebrew/bin',
    '/Library/Frameworks/Python.framework/Versions/Current/bin',
    path.join(__dirname, '..', 'bin')
];

/**
 * Spawn a child process with an augmented PATH.
 *
 * @param {string} command - Binary to execute
 * @param {Array} args - Arguments array
 * @param {Object} [options] - Standard spawn options (stdio, cwd, etc.)
 * @returns {ChildProcess}
 */
function spawnWithPath(command, args, options) {
    options = options || {};
    var env = Object.assign({}, process.env, options.env || {});
    var existing = env.PATH || '';
    env.PATH = existing + ':' + EXTRA_PATHS.join(':');
    options.env = env;
    return childProcess.spawn(command, args, options);
}

/**
 * Get the absolute path to a bundled binary in the extension's bin/ folder.
 *
 * @param {string} name - Binary filename (e.g. 'yt-dlp', 'rembg-cli')
 * @returns {string}
 */
function bundledBin(name) {
    return path.join(__dirname, '..', 'bin', name);
}

module.exports = {
    spawn: spawnWithPath,
    bundledBin: bundledBin
};
