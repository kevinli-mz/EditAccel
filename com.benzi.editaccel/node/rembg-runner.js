/**
 * EditAccel — Background Removal Module
 * Wraps the bundled rembg-cli binary for AI-driven background removal.
 */
'use strict';

var path = require('path');
var fs = require('fs');
var spawnHelper = require('./spawn-helper');

var RembgRunner = {

    /**
     * Remove the background from an image using rembg-cli.
     *
     * @param {string} inputPath - Absolute path to the input image
     * @param {string} rembgPath - Path to rembg-cli binary (defaults to bundled)
     * @param {function} callback - callback(err, outputPath)
     */
    removeBackground: function (inputPath, rembgPath, callback) {
        rembgPath = rembgPath || spawnHelper.bundledBin('rembg-cli');

        // Output path: same directory, same name with _nobg.png
        var ext = path.extname(inputPath);
        var baseName = path.basename(inputPath, ext);
        var dir = path.dirname(inputPath);
        var outputPath = path.join(dir, baseName + '_nobg.png');

        // If already processed, reuse
        if (fs.existsSync(outputPath)) {
            return callback(null, outputPath);
        }

        var proc = spawnHelper.spawn(rembgPath, [inputPath, outputPath], {
            stdio: ['ignore', 'pipe', 'pipe']
        });

        var stderr = '';
        proc.stderr.on('data', function (data) {
            stderr += data.toString();
        });

        proc.on('close', function (code) {
            if (code !== 0) {
                return callback('rembg-cli exited with code ' + code + ': ' + stderr);
            }
            if (!fs.existsSync(outputPath)) {
                return callback('rembg-cli completed but output file not found');
            }
            callback(null, outputPath);
        });

        proc.on('error', function (err) {
            callback('Failed to launch rembg-cli: ' + err.message +
                '. Ensure the bundled binary is intact or reinstall EditAccel.');
        });
    },

    /**
     * Check if rembg-cli is available.
     *
     * @param {string} rembgPath - Path to rembg-cli binary
     * @param {function} callback - callback(available: boolean, message: string)
     */
    checkAvailable: function (rembgPath, callback) {
        rembgPath = rembgPath || spawnHelper.bundledBin('rembg-cli');
        var proc = spawnHelper.spawn(rembgPath, ['--help'], {
            stdio: ['ignore', 'pipe', 'pipe']
        });

        proc.on('close', function (code) {
            callback(true, 'rembg-cli is available');
        });

        proc.on('error', function () {
            callback(false, 'rembg-cli not found at: ' + rembgPath);
        });
    }
};

module.exports = RembgRunner;
