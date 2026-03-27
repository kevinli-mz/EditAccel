/**
 * EditAccel — Image Tab Logic
 */
/* globals EditAccelBridge, EditAccelSettings, escapeHtml, updateProgress, updateRowStatus, finishBatch */
'use strict';

var ImageTab = (function () {
    var _previewData = [];

    function init() {
        EditAccelBridge.populateMarkerColorSelect(document.getElementById('image-marker-color'));
        EditAccelBridge.populateTrackSelect(document.getElementById('image-track'));

        var defTrack = EditAccelSettings.get('defaultTrack');
        var trackSel = document.getElementById('image-track');
        if (trackSel.options[defTrack]) trackSel.value = defTrack;

        document.getElementById('image-save-path').value = EditAccelSettings.get('savePath');
        document.getElementById('image-scan').addEventListener('click', scan);
        document.getElementById('image-download').addEventListener('click', downloadAndInsert);
    }

    function scan() {
        var colorIndex = parseInt(document.getElementById('image-marker-color').value, 10);

        EditAccelBridge.getMarkers(colorIndex).then(function (markers) {
            _previewData = markers.map(function (m) {
                var url = (m.name || '').trim();
                var valid = /^https?:\/\//.test(url);
                return { marker: m, url: url, valid: valid };
            });
            renderPreview();
        }).catch(function (err) {
            alert('Failed to read markers: ' + err);
        });
    }

    function renderPreview() {
        var tbody = document.getElementById('image-preview-body');
        var removeBg = document.getElementById('image-remove-bg').checked;
        tbody.innerHTML = '';

        if (_previewData.length === 0) {
            tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;color:#999;">No markers found.</td></tr>';
            document.getElementById('image-preview-table').style.display = 'block';
            document.getElementById('image-download').disabled = true;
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
                '<td>' + (removeBg ? 'Yes' : 'No') + '</td>' +
                '<td class="' + statusClass + '">' + statusText + '</td>';
            tbody.appendChild(tr);
        });

        document.getElementById('image-preview-table').style.display = 'block';
        document.getElementById('image-download').disabled = !_previewData.some(function (d) { return d.valid; });
    }

    function downloadAndInsert() {
        var trackIndex = parseInt(document.getElementById('image-track').value, 10);
        var savePath = document.getElementById('image-save-path').value.trim();
        var duration = parseFloat(document.getElementById('image-duration').value) || 5;
        var removeBg = document.getElementById('image-remove-bg').checked;
        var progressEl = document.getElementById('image-progress');
        progressEl.style.display = 'block';
        document.getElementById('image-download').disabled = true;

        var Downloader = EditAccelBridge.getDownloader();
        var RembgRunner = EditAccelBridge.getRembgRunner();
        var rembgPath = EditAccelSettings.get('rembgPath');

        EditAccelBridge.resolveProjectPath(savePath).then(function (absSavePath) {
            var errors = [];
            var completed = 0;
            var validItems = _previewData.filter(function (d) { return d.valid; });
            var total = validItems.length;

            function processNext(idx) {
                if (idx >= total) {
                    finishBatch(completed, total, errors, progressEl);
                    document.getElementById('image-download').disabled = false;
                    return;
                }

                var item = validItems[idx];
                var origIdx = _previewData.indexOf(item);
                updateProgress(progressEl, idx + 1, total, 'Downloading image ' + (idx + 1));
                updateRowStatus('image-preview-body', origIdx, 'Downloading...', 'status-pending');

                var ext = getImgExtFromUrl(item.url);
                var filename = Downloader.sanitizeFilename(item.marker.name || ('img_' + idx)) + ext;

                Downloader.downloadFile(item.url, absSavePath, filename, function (err, filePath) {
                    if (err) {
                        errors.push({ index: origIdx + 1, timecode: item.marker.timecode, error: err });
                        updateRowStatus('image-preview-body', origIdx, 'Error', 'status-error');
                        processNext(idx + 1);
                        return;
                    }

                    var insertFile = filePath;

                    function doInsert() {
                        updateRowStatus('image-preview-body', origIdx, 'Inserting...', 'status-pending');
                        EditAccelBridge.importAndInsertMedia(
                            insertFile,
                            trackIndex,
                            item.marker.startTicks,
                            null, null,
                            duration,
                            true  // scale to fit
                        ).then(function () {
                            completed++;
                            updateRowStatus('image-preview-body', origIdx, 'Done', 'status-done');
                            processNext(idx + 1);
                        }).catch(function (insertErr) {
                            errors.push({ index: origIdx + 1, timecode: item.marker.timecode, error: insertErr });
                            updateRowStatus('image-preview-body', origIdx, 'Insert Error', 'status-error');
                            processNext(idx + 1);
                        });
                    }

                    if (removeBg) {
                        updateRowStatus('image-preview-body', origIdx, 'Removing BG...', 'status-pending');
                        RembgRunner.removeBackground(filePath, rembgPath, function (bgErr, bgPath) {
                            if (bgErr) {
                                errors.push({
                                    index: origIdx + 1,
                                    timecode: item.marker.timecode,
                                    error: 'BG removal failed: ' + bgErr + '. Using original.'
                                });
                                // Continue with original file
                            } else {
                                insertFile = bgPath;
                            }
                            doInsert();
                        });
                    } else {
                        doInsert();
                    }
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

    function getImgExtFromUrl(urlStr) {
        try {
            var pathname = new URL(urlStr).pathname;
            var ext = pathname.substring(pathname.lastIndexOf('.'));
            if (['.jpg', '.jpeg', '.png', '.webp', '.bmp', '.tiff', '.gif'].indexOf(ext.toLowerCase()) >= 0) {
                return ext;
            }
        } catch (e) {}
        return '.jpg';
    }

    return { init: init };
})();
