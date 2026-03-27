/**
 * EditAccel — MOGRT Tab Logic
 */
/* globals EditAccelBridge, EditAccelSettings, EditAccelUI */
'use strict';

var MOGRTTab = (function () {
    var _mogrtPath = '';
    var _detectedFields = [];
    var _fieldMappings = [];   // [{fieldIndex, fieldName, source: 'name'|'comment'|'custom', customValue}]
    var _previewData = [];     // markers to insert

    function init() {
        // Populate dropdowns
        EditAccelBridge.populateMarkerColorSelect(document.getElementById('mogrt-marker-color'));
        EditAccelBridge.populateTrackSelect(document.getElementById('mogrt-track'));

        // Set default track from settings
        var defTrack = EditAccelSettings.get('defaultTrack');
        var trackSel = document.getElementById('mogrt-track');
        if (trackSel.options[defTrack]) trackSel.value = defTrack;

        // Browse MOGRT
        document.getElementById('mogrt-browse').addEventListener('click', browseMOGRT);

        // Duration mode toggle
        document.getElementById('mogrt-duration-mode').addEventListener('change', function () {
            document.getElementById('mogrt-duration-custom').style.display =
                this.value === 'custom' ? 'inline-block' : 'none';
        });

        // Add field mapping
        document.getElementById('mogrt-add-field').addEventListener('click', addFieldMappingRow);

        // Preview & Insert
        document.getElementById('mogrt-preview').addEventListener('click', preview);
        document.getElementById('mogrt-insert').addEventListener('click', insertAll);
    }

    function browseMOGRT() {
        try {
            // File.openDialog returns a File object; we get its fsName (OS path)
            // The script returns the fsName string directly, or "null" if cancelled.
            var script = 'var f = File.openDialog("Select MOGRT File", "MOGRT files:*.mogrt"); ' +
                         'if (f) { f.fsName } else { "null" }';
            EditAccelBridge.cs.evalScript(script, function (res) {
                if (res && res !== 'null' && res !== 'EvalScript error.' &&
                    res !== 'EvalScript_ErrMessage' && res !== 'undefined') {
                    _mogrtPath = res.replace(/"/g, '');
                    document.getElementById('mogrt-path').value = _mogrtPath;
                    detectFields();
                }
            });
        } catch (e) {
            console.error('Browse failed:', e);
        }
    }

    function detectFields() {
        if (!_mogrtPath) return;
        document.getElementById('mogrt-fields-section').style.display = 'none';

        EditAccelBridge.detectMOGRTFields(_mogrtPath).then(function (fields) {
            _detectedFields = fields;
            _fieldMappings = [];

            if (fields.length === 0) {
                document.getElementById('mogrt-fields-section').style.display = 'block';
                document.getElementById('mogrt-fields-list').innerHTML =
                    '<div style="color:#999;">No editable fields detected.</div>';
                return;
            }

            // Auto-add first text field as primary
            var primaryField = fields.find(function (f) { return f.type === 'text'; }) || fields[0];
            _fieldMappings.push({
                fieldIndex: primaryField.index,
                fieldName: primaryField.displayName,
                method: primaryField.method || 'mgt',
                componentIndex: primaryField.componentIndex,
                source: 'name',
                customValue: ''
            });

            renderFieldMappings();
            document.getElementById('mogrt-fields-section').style.display = 'block';
        }).catch(function (err) {
            console.error('Field detection failed:', err);
            document.getElementById('mogrt-fields-section').style.display = 'block';
            document.getElementById('mogrt-fields-list').innerHTML =
                '<div style="color:#EF5350;">Detection failed: ' + err + '</div>';
        });
    }

    function renderFieldMappings() {
        var container = document.getElementById('mogrt-fields-list');
        container.innerHTML = '';

        _fieldMappings.forEach(function (m, idx) {
            var row = document.createElement('div');
            row.className = 'field-mapping-row';

            // Field name (dropdown of detected fields)
            var fieldSel = document.createElement('select');
            fieldSel.className = 'field-name';
            _detectedFields.forEach(function (f) {
                var opt = document.createElement('option');
                opt.value = f.index;
                opt.textContent = f.displayName + ' (' + f.type + ')';
                if (f.index === m.fieldIndex) opt.selected = true;
                fieldSel.appendChild(opt);
            });
            fieldSel.addEventListener('change', function () {
                _fieldMappings[idx].fieldIndex = parseInt(this.value, 10);
                var found = _detectedFields.find(function (f) { return f.index === parseInt(fieldSel.value, 10); });
                if (found) {
                    _fieldMappings[idx].fieldName = found.displayName;
                    _fieldMappings[idx].method = found.method || 'mgt';
                    _fieldMappings[idx].componentIndex = found.componentIndex;
                }
            });

            // Arrow
            var arrow = document.createElement('span');
            arrow.textContent = ' \u2192 ';
            arrow.style.color = '#999';

            // Source dropdown
            var srcSel = document.createElement('select');
            srcSel.className = 'field-source';
            [
                { val: 'name', label: 'Marker Name' },
                { val: 'comment', label: 'Marker Comment' },
                { val: 'custom', label: 'Custom Text' }
            ].forEach(function (s) {
                var opt = document.createElement('option');
                opt.value = s.val;
                opt.textContent = s.label;
                if (s.val === m.source) opt.selected = true;
                srcSel.appendChild(opt);
            });
            srcSel.addEventListener('change', function () {
                _fieldMappings[idx].source = this.value;
            });

            // Remove button
            var removeBtn = document.createElement('button');
            removeBtn.className = 'field-remove';
            removeBtn.textContent = '\u00D7';
            removeBtn.addEventListener('click', function () {
                _fieldMappings.splice(idx, 1);
                renderFieldMappings();
            });

            row.appendChild(fieldSel);
            row.appendChild(arrow);
            row.appendChild(srcSel);
            row.appendChild(removeBtn);
            container.appendChild(row);
        });
    }

    function addFieldMappingRow() {
        if (_detectedFields.length === 0) return;
        var nextField = _detectedFields[_fieldMappings.length] || _detectedFields[0];
        _fieldMappings.push({
            fieldIndex: nextField.index,
            fieldName: nextField.displayName,
            method: nextField.method || 'mgt',
            componentIndex: nextField.componentIndex,
            source: 'name',
            customValue: ''
        });
        renderFieldMappings();
    }

    function preview() {
        var colorIndex = parseInt(document.getElementById('mogrt-marker-color').value, 10);

        EditAccelBridge.getMarkers(colorIndex).then(function (markers) {
            _previewData = markers;
            var tbody = document.getElementById('mogrt-preview-body');
            tbody.innerHTML = '';

            if (markers.length === 0) {
                tbody.innerHTML = '<tr><td colspan="4" style="text-align:center;color:#999;">No markers found.</td></tr>';
                document.getElementById('mogrt-preview-table').style.display = 'block';
                document.getElementById('mogrt-insert').disabled = true;
                return;
            }

            markers.forEach(function (m, i) {
                var tr = document.createElement('tr');
                tr.innerHTML =
                    '<td>' + (i + 1) + '</td>' +
                    '<td>' + m.timecode + '</td>' +
                    '<td>' + escapeHtml(m.name) + '</td>' +
                    '<td class="status-ready">Ready</td>';
                tbody.appendChild(tr);
            });

            document.getElementById('mogrt-preview-table').style.display = 'block';
            document.getElementById('mogrt-insert').disabled = false;
        }).catch(function (err) {
            alert('Failed to read markers: ' + err);
        });
    }

    function insertAll() {
        if (!_mogrtPath || _previewData.length === 0) return;

        var trackIndex = parseInt(document.getElementById('mogrt-track').value, 10);
        var durationMode = document.getElementById('mogrt-duration-mode').value;
        var customDuration = durationMode === 'custom' ?
            parseFloat(document.getElementById('mogrt-duration-custom').value) : null;

        var progressEl = document.getElementById('mogrt-progress');
        progressEl.style.display = 'block';
        document.getElementById('mogrt-insert').disabled = true;

        var errors = [];
        var completed = 0;
        var total = _previewData.length;

        function processNext(index) {
            if (index >= total) {
                finishBatch(completed, total, errors, progressEl);
                document.getElementById('mogrt-insert').disabled = false;
                return;
            }

            var marker = _previewData[index];
            updateProgress(progressEl, index + 1, total, 'Inserting at ' + marker.timecode);
            updateRowStatus('mogrt-preview-body', index, 'Inserting...', 'status-pending');

            // Build text mappings
            var textMappings = _fieldMappings.map(function (m) {
                var value = '';
                if (m.source === 'name') value = marker.name;
                else if (m.source === 'comment') value = marker.comments;
                else if (m.source === 'custom') value = m.customValue || '';
                return {
                    propertyIndex: m.fieldIndex,
                    value: value,
                    method: m.method || 'mgt',
                    componentIndex: m.componentIndex
                };
            });

            EditAccelBridge.insertMOGRTWithText(
                _mogrtPath,
                trackIndex,
                marker.startTicks,
                customDuration,
                JSON.stringify(textMappings)
            ).then(function () {
                completed++;
                updateRowStatus('mogrt-preview-body', index, 'Done', 'status-done');
                processNext(index + 1);
            }).catch(function (err) {
                errors.push({ index: index + 1, timecode: marker.timecode, error: err });
                updateRowStatus('mogrt-preview-body', index, 'Error', 'status-error');
                processNext(index + 1);
            });
        }

        processNext(0);
    }

    return { init: init };
})();

// ============================================
// Shared UI helpers (used by all tabs)
// ============================================

function escapeHtml(str) {
    var div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
}

function updateProgress(el, current, total, message) {
    var pct = Math.round((current / total) * 100);
    el.innerHTML = message + ' (' + current + '/' + total + ')' +
        '<div class="progress-bar-outer"><div class="progress-bar-inner" style="width:' + pct + '%"></div></div>';
}

function updateRowStatus(tbodyId, rowIndex, text, cssClass) {
    var tbody = document.getElementById(tbodyId);
    if (tbody.rows[rowIndex]) {
        var cells = tbody.rows[rowIndex].cells;
        var statusCell = cells[cells.length - 1];
        statusCell.textContent = text;
        statusCell.className = cssClass;
    }
}

function finishBatch(completed, total, errors, progressEl) {
    progressEl.innerHTML = 'Complete: ' + completed + '/' + total;
    if (errors.length > 0) {
        showErrorSummary(completed, total, errors);
    }
}

function showErrorSummary(completed, total, errors) {
    document.getElementById('error-title').textContent =
        'Batch Complete: ' + completed + '/' + total + ' succeeded';
    var details = errors.map(function (e) {
        return '#' + e.index + ' (' + (e.timecode || e.url || '') + ') — ' + e.error;
    }).join('\n');
    document.getElementById('error-summary').textContent = errors.length + ' error(s):';
    document.getElementById('error-details').textContent = details;
    document.getElementById('error-overlay').style.display = 'flex';
}
