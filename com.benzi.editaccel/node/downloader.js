/**
 * EditAccel — Downloader Module
 * Handles downloading videos (via yt-dlp) and images (via HTTPS).
 * Runs inside CEP's Node.js context.
 */
'use strict';

var fs = require('fs');
var path = require('path');
var https = require('https');
var http = require('http');
var spawnHelper = require('./spawn-helper');

var Downloader = {

    /**
     * Download a video from YouTube using yt-dlp.
     *
     * @param {string} videoUrl - YouTube URL
     * @param {string} savePath - Absolute directory to save into
     * @param {string} filename - Desired filename (without extension)
     * @param {string} ytdlpPath - Path to yt-dlp binary (defaults to bundled)
     * @param {function} callback - callback(err, filePath)
     */
    downloadYouTube: function (videoUrl, savePath, filename, ytdlpPath, callback) {
        ytdlpPath = ytdlpPath || spawnHelper.bundledBin('yt-dlp');
        var outputTemplate = path.join(savePath, filename + '.%(ext)s');

        // Ensure save directory exists
        try {
            if (!fs.existsSync(savePath)) {
                fs.mkdirSync(savePath, { recursive: true });
            }
        } catch (e) {
            return callback('Failed to create save directory: ' + e.message);
        }

        var args = [
            '-f', 'bestvideo[ext=mp4]+bestaudio[ext=m4a]/best[ext=mp4]/best',
            '--merge-output-format', 'mp4',
            '-o', outputTemplate,
            '--no-playlist',
            videoUrl
        ];

        var proc = spawnHelper.spawn(ytdlpPath, args, {
            stdio: ['ignore', 'pipe', 'pipe']
        });

        var stderr = '';
        proc.stderr.on('data', function (data) {
            stderr += data.toString();
        });

        proc.on('close', function (code) {
            if (code !== 0) {
                return callback('yt-dlp exited with code ' + code + ': ' + stderr);
            }
            // Find the downloaded file
            var files = fs.readdirSync(savePath).filter(function (f) {
                return f.startsWith(filename + '.');
            });
            if (files.length === 0) {
                return callback('yt-dlp completed but no file found');
            }
            callback(null, path.join(savePath, files[0]));
        });

        proc.on('error', function (err) {
            callback('Failed to launch yt-dlp: ' + err.message +
                '. Ensure yt-dlp is installed and the path is correct.');
        });
    },

    /**
     * Download a file via HTTP/HTTPS.
     *
     * @param {string} fileUrl - URL to download
     * @param {string} savePath - Absolute directory to save into
     * @param {string} filename - Desired filename (with extension)
     * @param {function} callback - callback(err, filePath)
     */
    downloadFile: function (fileUrl, savePath, filename, callback) {
        // Ensure save directory exists
        try {
            if (!fs.existsSync(savePath)) {
                fs.mkdirSync(savePath, { recursive: true });
            }
        } catch (e) {
            return callback('Failed to create save directory: ' + e.message);
        }

        var destPath = path.join(savePath, filename);

        // If file already exists, reuse it
        if (fs.existsSync(destPath)) {
            return callback(null, destPath);
        }

        var protocol = fileUrl.startsWith('https') ? https : http;

        var request = protocol.get(fileUrl, function (response) {
            // Handle redirects
            if (response.statusCode >= 300 && response.statusCode < 400 && response.headers.location) {
                return Downloader.downloadFile(response.headers.location, savePath, filename, callback);
            }

            if (response.statusCode !== 200) {
                return callback('HTTP ' + response.statusCode + ' downloading ' + fileUrl);
            }

            var fileStream = fs.createWriteStream(destPath);
            response.pipe(fileStream);
            fileStream.on('finish', function () {
                fileStream.close();
                callback(null, destPath);
            });
            fileStream.on('error', function (err) {
                fs.unlink(destPath, function () {});
                callback('Write error: ' + err.message);
            });
        });

        request.on('error', function (err) {
            callback('Download error: ' + err.message);
        });

        request.setTimeout(30000, function () {
            request.abort();
            callback('Download timed out: ' + fileUrl);
        });
    },

    /**
     * Determine if a URL is a YouTube link.
     */
    isYouTubeUrl: function (urlStr) {
        return /(?:youtube\.com|youtu\.be)/i.test(urlStr);
    },

    /**
     * Generate a safe filename from a string.
     */
    sanitizeFilename: function (name) {
        return name.replace(/[^a-zA-Z0-9_\-]/g, '_').substring(0, 80);
    },

    /**
     * Parse a timestamp string like "1:23" or "01:23" or "83" into seconds.
     */
    parseTimestamp: function (ts) {
        if (!ts || ts.trim() === '') return null;
        ts = ts.trim();
        var parts = ts.split(':');
        if (parts.length === 1) {
            return parseFloat(parts[0]);
        } else if (parts.length === 2) {
            return parseInt(parts[0], 10) * 60 + parseFloat(parts[1]);
        } else if (parts.length === 3) {
            return parseInt(parts[0], 10) * 3600 + parseInt(parts[1], 10) * 60 + parseFloat(parts[2]);
        }
        return null;
    },

    /**
     * Parse a trim range like "1:23-2:45" into { inPoint, outPoint } in seconds.
     */
    parseTrimRange: function (rangeStr) {
        if (!rangeStr || rangeStr.trim() === '') return { inPoint: null, outPoint: null };
        var parts = rangeStr.trim().split('-');
        if (parts.length !== 2) return { inPoint: null, outPoint: null };
        return {
            inPoint: Downloader.parseTimestamp(parts[0]),
            outPoint: Downloader.parseTimestamp(parts[1])
        };
    }
};

module.exports = Downloader;
