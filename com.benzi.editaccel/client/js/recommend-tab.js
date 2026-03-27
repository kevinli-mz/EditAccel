/**
 * EditAccel — Recommend Tab Logic
 * Keyword-based media recommendation using Pexels + Pixabay APIs.
 */
/* globals EditAccelBridge, EditAccelSettings, escapeHtml, updateProgress, updateRowStatus, finishBatch */
'use strict';

var RecommendTab = (function () {
    var _mediaType = 'image'; // 'image' or 'video'
    var _recommendations = [];
    // Each: {marker, keyword, results[], currentIndex, selectedResult, discarded}

    function init() {
        EditAccelBridge.populateMarkerColorSelect(document.getElementById('rec-marker-color'));
        EditAccelBridge.populateTrackSelect(document.getElementById('rec-track'));

        var defTrack = EditAccelSettings.get('defaultTrack');
        var trackSel = document.getElementById('rec-track');
        if (trackSel.options[defTrack]) trackSel.value = defTrack;

        // Media type toggle
        document.getElementById('rec-type-image').addEventListener('click', function () {
            setMediaType('image');
        });
        document.getElementById('rec-type-video').addEventListener('click', function () {
            setMediaType('video');
        });

        document.getElementById('rec-search').addEventListener('click', searchAndMatch);
        document.getElementById('rec-insert').addEventListener('click', downloadAndInsertAll);
    }

    function setMediaType(type) {
        _mediaType = type;
        document.getElementById('rec-type-image').classList.toggle('active', type === 'image');
        document.getElementById('rec-type-video').classList.toggle('active', type === 'video');
        document.getElementById('rec-bg-section').style.display = type === 'image' ? 'flex' : 'none';
    }

    function searchAndMatch() {
        var colorIndex = parseInt(document.getElementById('rec-marker-color').value, 10);
        var keys = EditAccelSettings.getStockKeys();
        if (!keys.pexels && !keys.pixabay) {
            alert('No API keys configured. Go to Settings to add Pexels or Pixabay keys.');
            return;
        }

        var StockAPI = EditAccelBridge.getStockAPI();
        var progressEl = document.getElementById('rec-progress');
        progressEl.style.display = 'block';
        progressEl.innerHTML = 'Scanning markers...';

        EditAccelBridge.getMarkers(colorIndex).then(function (markers) {
            if (markers.length === 0) {
                progressEl.innerHTML = 'No markers found.';
                return;
            }

            _recommendations = markers.map(function (m) {
                return {
                    marker: m,
                    keyword: m.name || '',
                    results: [],
                    currentIndex: 0,
                    selectedResult: null,
                    discarded: false
                };
            });

            var pending = _recommendations.length;
            var searchErrors = [];

            _recommendations.forEach(function (rec, idx) {
                if (!rec.keyword) {
                    rec.discarded = true;
                    pending--;
                    if (pending <= 0) renderRecommendations();
                    return;
                }

                updateProgress(progressEl, idx + 1, _recommendations.length,
                    'Searching "' + rec.keyword + '"');

                StockAPI.search(rec.keyword, _mediaType, keys, 5, function (err, results) {
                    if (err) {
                        searchErrors.push(rec.keyword + ': ' + err);
                        rec.results = [];
                    } else {
                        rec.results = results;
                    }

                    if (rec.results.length > 0) {
                        rec.currentIndex = 0;
                        rec.selectedResult = rec.results[0];
                    } else {
                        rec.discarded = true;
                    }

                    pending--;
                    if (pending <= 0) {
                        progressEl.style.display = 'none';
                        renderRecommendations();
                    }
                });
            });
        }).catch(function (err) {
            progressEl.innerHTML = 'Error: ' + err;
        });
    }

    function renderRecommendations() {
        var tbody = document.getElementById('rec-preview-body');
        tbody.innerHTML = '';

        var activeCount = 0;

        _recommendations.forEach(function (rec, idx) {
            var tr = document.createElement('tr');
            tr.id = 'rec-row-' + idx;

            if (rec.discarded) {
                tr.innerHTML =
                    '<td>' + (idx + 1) + '</td>' +
                    '<td>' + escapeHtml(rec.keyword || '(empty)') + '</td>' +
                    '<td colspan="3" style="color:#999;">Discarded / No results</td>';
                tbody.appendChild(tr);
                return;
            }

            activeCount++;
            var result = rec.selectedResult;
            var desc = result ? (result.source + ' #' + result.id) : 'None';
            // Use medium-res preview URL for better quality thumbnails
            var thumbUrl = result ? (result.previewUrl || result.thumbnailUrl || '') : '';
            var counter = rec.results.length > 0 ?
                ' (' + (rec.currentIndex + 1) + '/' + rec.results.length + ')' : '';

            tr.innerHTML =
                '<td>' + (idx + 1) + '</td>' +
                '<td>' + escapeHtml(rec.keyword) + '</td>' +
                '<td title="' + escapeHtml(desc) + '">' + escapeHtml(desc) + escapeHtml(counter) + '</td>' +
                '<td class="rec-thumb-cell">' +
                    (thumbUrl ?
                        '<img class="thumb-img-lg" src="' + escapeHtml(thumbUrl) + '" alt="preview" ' +
                        'onerror="this.style.display=\'none\'">' :
                        '<span style="color:#666;">No preview</span>') +
                '</td>' +
                '<td class="rec-actions"></td>';

            tbody.appendChild(tr);

            // Action buttons
            var actionsCell = tr.querySelector('.rec-actions');

            var nextBtn = document.createElement('button');
            nextBtn.className = 'btn-small';
            nextBtn.textContent = 'Next';
            nextBtn.setAttribute('data-idx', idx);
            nextBtn.addEventListener('click', function () {
                cycleNext(idx);
            });

            var discardBtn = document.createElement('button');
            discardBtn.className = 'btn-danger';
            discardBtn.textContent = 'Discard';
            discardBtn.style.marginLeft = '4px';
            discardBtn.addEventListener('click', function () {
                _recommendations[idx].discarded = true;
                renderRecommendations();
            });

            actionsCell.appendChild(nextBtn);
            actionsCell.appendChild(discardBtn);
        });

        document.getElementById('rec-preview-table').style.display = 'block';
        document.getElementById('rec-insert').disabled = activeCount === 0;
    }

    function cycleNext(idx) {
        var rec = _recommendations[idx];
        if (rec.results.length === 0) return;
        rec.currentIndex = (rec.currentIndex + 1) % rec.results.length;
        rec.selectedResult = rec.results[rec.currentIndex];
        renderRecommendations();
    }

    function downloadAndInsertAll() {
        var trackIndex = parseInt(document.getElementById('rec-track').value, 10);
        var removeBg = _mediaType === 'image' && document.getElementById('rec-remove-bg').checked;
        var savePath = EditAccelSettings.get('savePath');
        var progressEl = document.getElementById('rec-progress');
        progressEl.style.display = 'block';
        document.getElementById('rec-insert').disabled = true;

        var Downloader = EditAccelBridge.getDownloader();
        var RembgRunner = EditAccelBridge.getRembgRunner();
        var rembgPath = EditAccelSettings.get('rembgPath');
        var duration = _mediaType === 'image' ? 5 : null;

        EditAccelBridge.resolveProjectPath(savePath).then(function (absSavePath) {
            var activeRecs = _recommendations.filter(function (r) { return !r.discarded && r.selectedResult; });
            var total = activeRecs.length;
            var completed = 0;
            var errors = [];

            function processNext(idx) {
                if (idx >= total) {
                    finishBatch(completed, total, errors, progressEl);
                    document.getElementById('rec-insert').disabled = false;
                    return;
                }

                var rec = activeRecs[idx];
                var result = rec.selectedResult;
                updateProgress(progressEl, idx + 1, total, 'Downloading "' + rec.keyword + '"');

                var ext = _mediaType === 'video' ? '.mp4' : '.jpg';
                try {
                    var urlPath = new URL(result.downloadUrl).pathname;
                    var urlExt = urlPath.substring(urlPath.lastIndexOf('.'));
                    if (urlExt && urlExt.length <= 5) ext = urlExt;
                } catch (e) {}

                var filename = Downloader.sanitizeFilename(rec.keyword + '_' + result.source + '_' + result.id) + ext;

                Downloader.downloadFile(result.downloadUrl, absSavePath, filename, function (err, filePath) {
                    if (err) {
                        errors.push({ index: idx + 1, url: result.downloadUrl, error: err });
                        processNext(idx + 1);
                        return;
                    }

                    var insertFile = filePath;

                    function doInsert() {
                        EditAccelBridge.importAndInsertMedia(
                            insertFile,
                            trackIndex,
                            rec.marker.startTicks,
                            null, null,
                            duration,
                            _mediaType === 'image' // scale to fit for images
                        ).then(function () {
                            completed++;
                            processNext(idx + 1);
                        }).catch(function (insertErr) {
                            errors.push({ index: idx + 1, error: insertErr });
                            processNext(idx + 1);
                        });
                    }

                    if (removeBg) {
                        RembgRunner.removeBackground(filePath, rembgPath, function (bgErr, bgPath) {
                            if (!bgErr && bgPath) insertFile = bgPath;
                            doInsert();
                        });
                    } else {
                        doInsert();
                    }
                });
            }

            processNext(0);
        }).catch(function (err) {
            progressEl.innerHTML = 'Error: ' + err;
        });
    }

    return { init: init };
})();
