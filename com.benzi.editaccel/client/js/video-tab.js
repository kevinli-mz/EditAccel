/**
 * EditAccel — Video Tab Logic
 */
/* globals EditAccelBridge, EditAccelSettings, escapeHtml, updateProgress, updateRowStatus, finishBatch */
'use strict';

var VideoTab = (function () {
    var _previewData = []; // [{marker, url, trim, valid}]

    function init() {
        EditAccelBridge.populateMarkerColorSelect(document.getElementById('video-marker-color'));
        EditAccelBridge.populateTrackSelect(document.getElementById('video-track'));

        var defTrack = EditAccelSettings.get('defaultTrack');
        var trackSel = document.getElementById('video-track');
        if (trackSel.options[defTrack]) trackSel.value = defTrack;

        document.getElementById('video-save-path').value = EditAccelSettings.get('savePath');
        document.getElementById('video-scan').addEventListener('click', scan);
        document.getElementById('video-download').addEventListener('click', downloadAndInsert);
    }

    function scan() {
        var colorIndex = parseInt(document.getElementById('video-marker-color').value, 10);

        EditAccelBridge.getMarkers(colorIndex).then(function (markers) {
            var Downloader = EditAccelBridge.getDownloader();
            _previewData = markers.map(function (m) {
                var url = (m.name || '').trim();
                var trimRange = Downloader.parseTrimRange(m.comments || '');
                var valid = /^https?:\/\//.test(url);
                return {
                    marker: m,
                    url: url,
                    trimStr: m.comments || '',
                    inPoint: trimRange.inPoint,
                    outPoint: trimRange.outPoint,
                    valid: valid
                };
            });

            renderPreview();
        }).catch(function (err) {
            alert('Failed to read markers: ' + err);
        });
    }

    function renderPreview() {
        var tbody = document.getElementById('video-preview-body');
        tbody.innerHTML = '';

        if (_previewData.length === 0) {
            tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;color:#999;">No markers found.</td></tr>';
            document.getElementById('video-preview-table').style.display = 'block';
            document.getElementById('video-download').disabled = true;
            return;
        }

        _previewData.forEach(function (item, i) {
            var tr = document.createElement('tr');
            var statusClass = item.valid ? 'status-pending' : 'status-error';
            var statusText = item.valid ? 'Pending' : 'Invalid URL';
            tr.innerHTML =
                '<td>' + (i + 1) + '</td>' +
                '<td>' + item.marker.timecode + '</td>' +
                '<td title="' + escapeHtml(item.url) + '">' + escapeHtml(truncate(item.url, 30)) + '</td>' +
                '<td>' + escapeHtml(item.trimStr || 'Full') + '</td>' +
                '<td class="' + statusClass + '">' + statusText + '</td>';
            tbody.appendChild(tr);
        });

        document.getElementById('video-preview-table').style.display = 'block';
        document.getElementById('video-download').disabled = !_previewData.some(function (d) { return d.valid; });
    }

    function downloadAndInsert() {
        var trackIndex = parseInt(document.getElementById('video-track').value, 10);
        var savePath = document.getElementById('video-save-path').value.trim();
        var progressEl = document.getElementById('video-progress');
        progressEl.style.display = 'block';
        document.getElementById('video-download').disabled = true;

        var Downloader = EditAccelBridge.getDownloader();
        var ytdlpPath = EditAccelSettings.get('ytdlpPath');

        // Resolve save path relative to project
        EditAccelBridge.resolveProjectPath(savePath).then(function (absSavePath) {
            var errors = [];
            var completed = 0;
            var validItems = _previewData.filter(function (d) { return d.valid; });
            var total = validItems.length;

            function processNext(idx) {
                if (idx >= total) {
                    finishBatch(completed, total, errors, progressEl);
                    document.getElementById('video-download').disabled = false;
                    return;
                }

                var item = validItems[idx];
                var origIdx = _previewData.indexOf(item);
                updateProgress(progressEl, idx + 1, total, 'Downloading ' + truncate(item.url, 40));
                updateRowStatus('video-preview-body', origIdx, 'Downloading...', 'status-pending');

                var filename = Downloader.sanitizeFilename(item.marker.name || ('video_' + idx));

                var downloadFn;
                if (Downloader.isYouTubeUrl(item.url)) {
                    downloadFn = function (cb) {
                        Downloader.downloadYouTube(item.url, absSavePath, filename, ytdlpPath, cb);
                    };
                } else {
                    var ext = getExtFromUrl(item.url) || '.mp4';
                    downloadFn = function (cb) {
                        Downloader.downloadFile(item.url, absSavePath, filename + ext, cb);
                    };
                }

                downloadFn(function (err, filePath) {
                    if (err) {
                        errors.push({ index: origIdx + 1, timecode: item.marker.timecode, url: item.url, error: err });
                        updateRowStatus('video-preview-body', origIdx, 'Error', 'status-error');
                        processNext(idx + 1);
                        return;
                    }

                    updateRowStatus('video-preview-body', origIdx, 'Inserting...', 'status-pending');

                    EditAccelBridge.importAndInsertMedia(
                        filePath,
                        trackIndex,
                        item.marker.startTicks,
                        item.inPoint,
                        item.outPoint,
                        null,  // no forced duration for video
                        false  // no scale to fit for video
                    ).then(function () {
                        completed++;
                        updateRowStatus('video-preview-body', origIdx, 'Done', 'status-done');
                        processNext(idx + 1);
                    }).catch(function (insertErr) {
                        errors.push({ index: origIdx + 1, timecode: item.marker.timecode, error: insertErr });
                        updateRowStatus('video-preview-body', origIdx, 'Insert Error', 'status-error');
                        processNext(idx + 1);
                    });
                });
            }

            processNext(0);
        }).catch(function (err) {
            progressEl.innerHTML = 'Error resolving project path: ' + err;
        });
    }

    function truncate(str, len) {
        return str.length > len ? str.substring(0, len) + '...' : str;
    }

    function getExtFromUrl(urlStr) {
        try {
            var pathname = new URL(urlStr).pathname;
            var ext = pathname.substring(pathname.lastIndexOf('.'));
            if (ext && ext.length <= 5) return ext;
        } catch (e) {}
        return '.mp4';
    }

    return { init: init };
})();
