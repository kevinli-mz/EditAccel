/**
 * EditAccel — ExtendScript Bridge for Premiere Pro
 * Provides all Premiere Pro API interactions.
 * Called from the CEP panel via CSInterface.evalScript().
 */

// ============================================================
// JSON POLYFILL (ExtendScript doesn't always have JSON built-in)
// ============================================================
if (typeof JSON === 'undefined') {
    JSON = {};
}
if (typeof JSON.parse !== 'function') {
    JSON.parse = function (text) {
        return eval('(' + text + ')');
    };
}
if (typeof JSON.stringify !== 'function') {
    JSON.stringify = function (value) {
        if (value === null) return 'null';
        if (value === undefined) return undefined;
        var type = typeof value;
        if (type === 'number' || type === 'boolean') return String(value);
        if (type === 'string') {
            return '"' + value.replace(/\\/g, '\\\\').replace(/"/g, '\\"')
                .replace(/\n/g, '\\n').replace(/\r/g, '\\r').replace(/\t/g, '\\t') + '"';
        }
        if (value instanceof Array) {
            var arrParts = [];
            for (var i = 0; i < value.length; i++) {
                arrParts.push(JSON.stringify(value[i]));
            }
            return '[' + arrParts.join(',') + ']';
        }
        if (type === 'object') {
            var objParts = [];
            for (var k in value) {
                if (value.hasOwnProperty(k)) {
                    var v = JSON.stringify(value[k]);
                    if (v !== undefined) {
                        objParts.push('"' + k + '":' + v);
                    }
                }
            }
            return '{' + objParts.join(',') + '}';
        }
        return undefined;
    };
}

// ============================================================
// UTILITY HELPERS
// ============================================================

/** Ticks per second constant in Premiere Pro. */
var TICKS_PER_SECOND = 254016000000;

/**
 * Convert seconds to Premiere Ticks string.
 */
function secondsToTicks(sec) {
    return String(Math.round(sec * TICKS_PER_SECOND));
}

/**
 * Snap a ticks value to the nearest frame boundary for the active sequence.
 * This prevents sub-frame offsets that cause clips to appear shifted.
 */
function snapToFrame(ticksStr) {
    var ticks = Number(ticksStr);
    if (isNaN(ticks)) return ticksStr;
    var fps = getSequenceFPS();
    var ticksPerFrame = TICKS_PER_SECOND / fps;
    var snapped = Math.round(ticks / ticksPerFrame) * ticksPerFrame;
    return String(Math.round(snapped));
}

/**
 * Derive FPS from the active sequence's timebase.
 * seq.getSettings().videoFrameRate returns a Time object (with .ticks),
 * not a plain number. We compute FPS from: TICKS_PER_SECOND / frameRate.ticks
 */
function getSequenceFPS() {
    var seq = app.project.activeSequence;
    if (!seq) return 24;
    try {
        var settings = seq.getSettings();
        var fr = settings.videoFrameRate;
        // fr is a Time object whose .ticks represents one frame's duration
        if (fr && fr.ticks) {
            var fps = TICKS_PER_SECOND / Number(fr.ticks);
            return Math.round(fps * 100) / 100; // e.g. 23.98, 24, 29.97, 30, 59.94, 60
        }
        // Fallback: try treating it as a number directly
        if (typeof fr === 'number' && fr > 0) return fr;
    } catch (e) {}
    return 24; // safe default
}

/**
 * Convert ticks (string or number) to a timecode string HH:MM:SS:FF.
 */
function ticksToTimecode(ticksInput) {
    var ticks = Number(ticksInput);
    if (isNaN(ticks) || ticks < 0) return '00:00:00:00';
    var fps = getSequenceFPS();
    var totalSeconds = ticks / TICKS_PER_SECOND;
    var hours = Math.floor(totalSeconds / 3600);
    totalSeconds -= hours * 3600;
    var minutes = Math.floor(totalSeconds / 60);
    totalSeconds -= minutes * 60;
    var secs = Math.floor(totalSeconds);
    var frames = Math.round((totalSeconds - secs) * fps);
    if (frames >= fps) { frames = 0; secs++; }

    function pad(n) { return (n < 10 ? '0' : '') + Math.floor(n); }
    return pad(hours) + ':' + pad(minutes) + ':' + pad(secs) + ':' + pad(frames);
}

// ============================================================
// SEQUENCE & PROJECT INFO
// ============================================================

function getActiveSequenceName() {
    var seq = app.project.activeSequence;
    if (!seq) return JSON.stringify({ error: 'No active sequence' });
    return JSON.stringify({ name: seq.name });
}

function getProjectPath() {
    if (!app.project || !app.project.path) {
        return JSON.stringify({ error: 'No project open' });
    }
    return JSON.stringify({ path: app.project.path });
}

function getSequenceSettings() {
    var seq = app.project.activeSequence;
    if (!seq) return JSON.stringify({ error: 'No active sequence' });
    return JSON.stringify({
        width: seq.frameSizeHorizontal,
        height: seq.frameSizeVertical,
        fps: getSequenceFPS(),
        duration: seq.end
    });
}

// ============================================================
// TRACK ENUMERATION
// ============================================================

function getVideoTracks() {
    var seq = app.project.activeSequence;
    if (!seq) return JSON.stringify({ error: 'No active sequence' });
    var tracks = [];
    for (var i = 0; i < seq.videoTracks.numTracks; i++) {
        tracks.push({
            index: i,
            name: seq.videoTracks[i].name || ('V' + (i + 1))
        });
    }
    return JSON.stringify(tracks);
}

// ============================================================
// MARKER OPERATIONS
// ============================================================

/** Get all markers from the active sequence, optionally filtered by color index. */
function getMarkers(colorIndex) {
    var seq = app.project.activeSequence;
    if (!seq) return JSON.stringify({ error: 'No active sequence' });

    var markers = seq.markers;
    var result = [];
    var marker = markers.getFirstMarker();

    while (marker) {
        var startTicks = '0';
        var endTicks = '0';
        try {
            startTicks = String(marker.start.ticks);
            endTicks = String(marker.end.ticks);
        } catch (e) {}

        var info = {
            name: marker.name || '',
            comments: marker.comments || '',
            startTicks: startTicks,
            endTicks: endTicks,
            timecode: ticksToTimecode(startTicks),
            colorIndex: -1
        };

        try {
            info.colorIndex = marker.getColorByIndex();
        } catch (e) {}

        if (colorIndex === undefined || colorIndex === null ||
            colorIndex === -1 || info.colorIndex === parseInt(colorIndex, 10)) {
            result.push(info);
        }

        marker = markers.getNextMarker(marker);
    }
    return JSON.stringify(result);
}

// ============================================================
// BIN MANAGEMENT
// ============================================================

/** Get or create the "EditAccel Downloads" bin in the project root. */
function getOrCreateBin(binName) {
    var root = app.project.rootItem;
    for (var i = 0; i < root.children.numItems; i++) {
        var child = root.children[i];
        if (child.name === binName && child.type === ProjectItemType.BIN) {
            return child;
        }
    }
    return root.createBin(binName);
}

// ============================================================
// MOGRT OPERATIONS
// ============================================================

/**
 * Get editable text properties from a clip. Tries two approaches:
 *   1. getMGTComponent() — works for After Effects MOGRTs
 *   2. Scan clip.components for "Source Text" properties — works for
 *      simple Premiere Pro Essential Graphics templates without labeled fields
 *
 * Returns an array of {index, displayName, type, method} where method
 * is 'mgt' or 'sourceText' to tell the setter which API to use.
 */
function getClipTextFields(clip) {
    var fields = [];

    // Method 1: Try getMGTComponent (labeled Essential Graphics fields)
    try {
        var mgComp = clip.getMGTComponent();
        if (mgComp && mgComp.properties && mgComp.properties.numItems > 0) {
            for (var i = 0; i < mgComp.properties.numItems; i++) {
                var prop = mgComp.properties[i];
                var type = 'unknown';
                try {
                    var val = prop.getValue();
                    if (typeof val === 'string') type = 'text';
                    else if (typeof val === 'number') type = 'number';
                    else if (typeof val === 'boolean') type = 'boolean';
                } catch (e) {}
                fields.push({
                    index: i,
                    displayName: prop.displayName,
                    type: type,
                    method: 'mgt'
                });
            }
            if (fields.length > 0) return fields;
        }
    } catch (e) {}

    // Method 2: Scan clip components for Source Text properties
    // This handles Premiere-created MOGRTs/titles without labeled fields
    try {
        for (var c = 0; c < clip.components.numItems; c++) {
            var comp = clip.components[c];
            for (var p = 0; p < comp.properties.numItems; p++) {
                var cprop = comp.properties[p];
                var name = cprop.displayName;
                // "Source Text" is the standard property name for text in Premiere
                if (name === 'Source Text' || name === 'Text') {
                    fields.push({
                        index: p,
                        displayName: name + ' (' + comp.displayName + ')',
                        type: 'text',
                        method: 'sourceText',
                        componentIndex: c
                    });
                }
            }
        }
    } catch (e) {}

    return fields;
}

/**
 * Set text on a clip, supporting both MGT component and Source Text approaches.
 * Tries multiple strategies to maximize compatibility with different MOGRT types.
 *
 * For AE-created MOGRTs: getMGTComponent() works reliably.
 * For Premiere-created MOGRTs: getMGTComponent() returns null; we fall back
 * to scanning clip.components for Source Text properties. The value is a JSON
 * string with a complex structure that must be parsed, modified, and set back.
 *
 * @param clip - The timeline clip
 * @param mappings - Array of {propertyIndex, value, method?, componentIndex?}
 */
function setClipTextFields(clip, mappings) {
    // Try getMGTComponent first — works for AE-created MOGRTs
    var mgComp = null;
    try { mgComp = clip.getMGTComponent(); } catch (e) {}

    for (var i = 0; i < mappings.length; i++) {
        var m = mappings[i];
        var set = false;

        // Skip text replacement for Premiere-created MOGRTs (sourceText method).
        // There is no reliable ExtendScript API to modify Source Text on these;
        // attempting it clears the text. Better to keep the original template text.
        if (m.method === 'sourceText') continue;

        // ── Attempt A: MGT component by property index (AE-labeled fields) ──
        if (!set && mgComp && mgComp.properties) {
            try {
                if (m.propertyIndex < mgComp.properties.numItems) {
                    mgComp.properties[m.propertyIndex].setValue(m.value, true);
                    set = true;
                }
            } catch (e) {}
        }

        // ── Attempt B: MGT getParamForDisplayName (AE MOGRTs with named params) ──
        if (!set && mgComp && mgComp.properties) {
            try {
                var namedParam = mgComp.properties.getParamForDisplayName('Source Text');
                if (!namedParam) namedParam = mgComp.properties.getParamForDisplayName('Text');
                if (namedParam) {
                    namedParam.setValue(m.value);
                    set = true;
                }
            } catch (e) {}
        }

        // ── Attempt C: MGT component — find the i-th text property by ordinal ──
        if (!set && mgComp && mgComp.properties && mgComp.properties.numItems > 0) {
            try {
                var textCount = 0;
                for (var pi = 0; pi < mgComp.properties.numItems; pi++) {
                    var mgtProp = mgComp.properties[pi];
                    try {
                        var curVal = mgtProp.getValue();
                        if (typeof curVal === 'string') {
                            if (textCount === i) {
                                mgtProp.setValue(m.value, true);
                                set = true;
                                break;
                            }
                            textCount++;
                        }
                    } catch (e2) {}
                }
            } catch (e) {}
        }
    }
}

/**
 * Insert a MOGRT and set text properties in one call.
 *
 * The ticks value is snapped to the nearest frame boundary to prevent
 * sub-frame offsets that cause clips to appear at the wrong position.
 */
function insertMOGRTWithText(mogrtPath, trackIndex, startTicks, customDurationSec, textMappingsJSON) {
    var seq = app.project.activeSequence;
    if (!seq) return JSON.stringify({ error: 'No active sequence' });

    try {
        trackIndex = parseInt(trackIndex, 10);
        // Snap to nearest frame boundary to avoid sub-frame offset issues
        var ticksStr = snapToFrame(startTicks);

        var track = seq.videoTracks[trackIndex];
        var clipCountBefore = track.clips.numItems;

        // importMGT: pass ticks string directly
        seq.importMGT(mogrtPath, ticksStr, trackIndex, 0);

        var clipCountAfter = track.clips.numItems;
        if (clipCountAfter <= clipCountBefore) {
            return JSON.stringify({ error: 'importMGT did not add a clip. Check the MOGRT file path.' });
        }

        // Find the newly inserted clip by matching start position
        var clip = null;
        var clipIndex = -1;
        var targetTicks = Number(ticksStr);
        var bestDist = Infinity;

        for (var i = 0; i < track.clips.numItems; i++) {
            var c = track.clips[i];
            var dist = Math.abs(Number(c.start.ticks) - targetTicks);
            if (dist < bestDist) {
                bestDist = dist;
                clip = c;
                clipIndex = i;
            }
        }
        if (!clip) {
            clipIndex = track.clips.numItems - 1;
            clip = track.clips[clipIndex];
        }

        // Set custom duration if needed
        if (customDurationSec && Number(customDurationSec) > 0) {
            var newEnd = Number(clip.start.ticks) + (Number(customDurationSec) * TICKS_PER_SECOND);
            clip.end.ticks = String(Math.round(newEnd));
        }

        // Set text properties
        if (textMappingsJSON) {
            var mappings;
            if (typeof textMappingsJSON === 'string') {
                mappings = JSON.parse(textMappingsJSON);
            } else {
                mappings = textMappingsJSON;
            }
            setClipTextFields(clip, mappings);
        }

        return JSON.stringify({ success: true, clipIndex: clipIndex });
    } catch (e) {
        return JSON.stringify({ error: 'insertMOGRTWithText: ' + e.message });
    }
}

/**
 * Detect editable fields in a MOGRT by temporarily inserting it.
 * Supports both MGT-labeled fields and unlabeled Source Text properties.
 */
function detectMOGRTFields(mogrtPath) {
    var seq = app.project.activeSequence;
    if (!seq) return JSON.stringify({ error: 'No active sequence' });

    try {
        var trackIndex = seq.videoTracks.numTracks - 1;
        var track = seq.videoTracks[trackIndex];

        // Insert at the very end of the sequence to avoid conflicts
        var insertTicks = snapToFrame(String(seq.end.ticks));
        var clipCountBefore = track.clips.numItems;

        seq.importMGT(mogrtPath, insertTicks, trackIndex, 0);

        var clipCountAfter = track.clips.numItems;
        if (clipCountAfter <= clipCountBefore) {
            return JSON.stringify({ error: 'Could not insert MOGRT for detection. Verify the file path is correct.' });
        }

        var clipIdx = track.clips.numItems - 1;
        var clip = track.clips[clipIdx];

        // Use the unified field detection that handles both labeled and unlabeled
        var fields = getClipTextFields(clip);

        // Remove the temp clip
        try {
            clip.remove(true, true);
        } catch (removeErr) {
            try { clip.remove(true); } catch (e2) {}
        }

        return JSON.stringify(fields);
    } catch (e) {
        return JSON.stringify({ error: 'detectMOGRTFields: ' + e.message });
    }
}

// ============================================================
// MEDIA IMPORT & INSERTION
// ============================================================

/**
 * Import a media file into the project and insert it on the timeline.
 *
 * Key fixes:
 * - Use seq.insertClip() instead of track.overwriteClip() — this inserts
 *   BOTH video and audio streams on the correct tracks.
 * - Set in/out on the project item BEFORE inserting, using the correct
 *   UpdateType constant (4 = always update).
 * - For trimming: set source in/out BEFORE insertion, not after.
 */
function importAndInsertMedia(filePath, trackIndex, startTicks, inPointSec, outPointSec, durationSec, scaleToFit) {
    var seq = app.project.activeSequence;
    if (!seq) return JSON.stringify({ error: 'No active sequence' });

    try {
        trackIndex = parseInt(trackIndex, 10);
        var ticksStr = String(startTicks);

        // Import file into the project
        app.project.importFiles([filePath], false, null, false);

        // Find the imported item in the project
        var root = app.project.rootItem;
        var projectItem = null;

        // Search by media path (most reliable)
        for (var i = root.children.numItems - 1; i >= 0; i--) {
            try {
                if (root.children[i].getMediaPath() === filePath) {
                    projectItem = root.children[i];
                    break;
                }
            } catch (e) {}
        }
        // Also search inside existing bins (import may have gone into EditAccel Downloads)
        if (!projectItem) {
            projectItem = findProjectItemByPath(root, filePath);
        }
        // Fallback: last item in root
        if (!projectItem) {
            projectItem = root.children[root.children.numItems - 1];
        }

        if (!projectItem) {
            return JSON.stringify({ error: 'Could not find imported file in project' });
        }

        // Move to EditAccel Downloads bin
        var bin = getOrCreateBin('EditAccel Downloads');
        try {
            projectItem.moveBin(bin);
        } catch (e) {
            // May already be in the bin or moveBin not supported
        }

        // Set source in/out points BEFORE insertion for accurate trimming
        // clearInPoint/clearOutPoint first to reset any previous marks
        if (inPointSec !== null && inPointSec !== undefined && !isNaN(Number(inPointSec))) {
            var inTicks = String(Math.round(Number(inPointSec) * TICKS_PER_SECOND));
            projectItem.setInPoint(inTicks, 4);
        }
        if (outPointSec !== null && outPointSec !== undefined && !isNaN(Number(outPointSec))) {
            var outTicks = String(Math.round(Number(outPointSec) * TICKS_PER_SECOND));
            projectItem.setOutPoint(outTicks, 4);
        }

        // Insert on timeline — use insertClip which handles both video + audio
        var track = seq.videoTracks[trackIndex];
        var clipCountBefore = track.clips.numItems;

        // insertClip(projectItem, ticksStr, videoTrackIndex, audioTrackIndex)
        seq.insertClip(projectItem, ticksStr, trackIndex, trackIndex);

        // Verify insertion
        if (track.clips.numItems <= clipCountBefore) {
            return JSON.stringify({ error: 'insertClip did not add a clip to the timeline' });
        }

        // Find the inserted clip
        var clip = null;
        for (var c = 0; c < track.clips.numItems; c++) {
            if (String(track.clips[c].start.ticks) === ticksStr) {
                clip = track.clips[c];
                break;
            }
        }
        if (!clip) {
            clip = track.clips[track.clips.numItems - 1];
        }

        // Set duration for still images
        if (durationSec && Number(durationSec) > 0 && clip) {
            var newEnd = Number(clip.start.ticks) + (Number(durationSec) * TICKS_PER_SECOND);
            clip.end.ticks = String(Math.round(newEnd));
        }

        // Scale to fit frame
        if (scaleToFit && clip) {
            try {
                // Use setScaleToFrameSize on the project item
                // This is the cleanest approach in Premiere Pro 24.x
                projectItem.setScaleToFrameSize();
            } catch (e) {
                // Manual fallback: set Motion > Scale
                try {
                    for (var ci = 0; ci < clip.components.numItems; ci++) {
                        var comp = clip.components[ci];
                        if (comp.displayName === 'Motion') {
                            for (var p = 0; p < comp.properties.numItems; p++) {
                                if (comp.properties[p].displayName === 'Scale') {
                                    comp.properties[p].setValue(100, true);
                                    break;
                                }
                            }
                            break;
                        }
                    }
                } catch (e2) {}
            }
        }

        // Clear source in/out so they don't affect future insertions of this item
        try {
            projectItem.clearInPoint();
            projectItem.clearOutPoint();
        } catch (e) {}

        return JSON.stringify({
            success: true,
            projectItemId: projectItem.nodeId || ''
        });
    } catch (e) {
        return JSON.stringify({ error: 'importAndInsertMedia: ' + e.message });
    }
}

/** Recursively search bins for a project item by media path. */
function findProjectItemByPath(parentItem, filePath) {
    for (var i = 0; i < parentItem.children.numItems; i++) {
        var child = parentItem.children[i];
        if (child.type === ProjectItemType.BIN) {
            var found = findProjectItemByPath(child, filePath);
            if (found) return found;
        } else {
            try {
                if (child.getMediaPath() === filePath) return child;
            } catch (e) {}
        }
    }
    return null;
}

// ============================================================
// HELPERS FOR THE PANEL
// ============================================================

/** Check that a sequence is active — quick health check */
function healthCheck() {
    var seq = app.project.activeSequence;
    if (!seq) return JSON.stringify({ ok: false, error: 'No active sequence' });
    return JSON.stringify({
        ok: true,
        sequenceName: seq.name,
        videoTrackCount: seq.videoTracks.numTracks
    });
}

/** Get clip count on a given track. */
function getClipCount(trackIndex) {
    var seq = app.project.activeSequence;
    if (!seq) return JSON.stringify({ error: 'No active sequence' });
    var track = seq.videoTracks[parseInt(trackIndex, 10)];
    return JSON.stringify({ count: track.clips.numItems });
}

// ============================================================
// PERIODS TAB — Period (duration) + Event (point) marker scan
// ============================================================

/**
 * Parse "preset: <name>" from a marker comment. Case-insensitive on the key.
 * Returns { preset: string|null, notes: string }.
 */
function parsePeriodComment(comment) {
    var result = { preset: null, notes: '' };
    if (!comment) return result;
    var lines = String(comment).split(/\r?\n/);
    var noteLines = [];
    for (var i = 0; i < lines.length; i++) {
        var line = lines[i];
        var m = /^\s*preset\s*:\s*(.+?)\s*$/i.exec(line);
        if (m && !result.preset) {
            result.preset = m[1];
        } else {
            noteLines.push(line);
        }
    }
    result.notes = noteLines.join('\n').replace(/^\s+|\s+$/g, '');
    return result;
}

/**
 * Slugify a string for use in sequence keys. ASCII-only, hyphenated.
 * Falls back to 'period' if nothing usable remains.
 */
function slugify(str) {
    if (!str) return 'period';
    var s = String(str).toLowerCase();
    s = s.replace(/[^a-z0-9]+/g, '-');
    s = s.replace(/^-+|-+$/g, '');
    if (!s) return 'period';
    if (s.length > 40) s = s.substring(0, 40).replace(/-+$/, '');
    return s;
}

/**
 * Pad a number to N digits.
 */
function padN(n, width) {
    var s = String(n);
    while (s.length < width) s = '0' + s;
    return s;
}

/**
 * Scan markers and group: periods are duration markers (start != end) of
 * `periodColor`; events are point markers (start == end) of `eventColor`
 * that fall inside any period's range. Events outside any period are returned
 * separately as `orphanEvents`.
 *
 * Returns:
 *  {
 *    sequence: { name, fps, width, height, durationSeconds },
 *    periods: [
 *      { key, title, preset, notes,
 *        startSeconds, durationSeconds, startTicks, endTicks, timecode,
 *        events: [{ timeRelativeSeconds, label, payload, startTicks }] }
 *    ],
 *    orphanEvents: [{ label, payload, startSeconds, startTicks, timecode }],
 *    overlaps: [[periodKeyA, periodKeyB], ...]
 *  }
 */
function getPeriodsAndEvents(periodColorIndex, eventColorIndex) {
    var seq = app.project.activeSequence;
    if (!seq) return JSON.stringify({ error: 'No active sequence' });

    var pColor = parseInt(periodColorIndex, 10);
    var eColor = parseInt(eventColorIndex, 10);
    if (isNaN(pColor)) pColor = -1;
    if (isNaN(eColor)) eColor = -1;

    var periods = [];
    var allEvents = [];

    var marker = seq.markers.getFirstMarker();
    while (marker) {
        var startTicks = '0';
        var endTicks = '0';
        try {
            startTicks = String(marker.start.ticks);
            endTicks = String(marker.end.ticks);
        } catch (e) {}

        var colorIdx = -1;
        try { colorIdx = marker.getColorByIndex(); } catch (e) {}

        var startNum = Number(startTicks);
        var endNum = Number(endTicks);
        var isDuration = endNum > startNum;

        if (colorIdx === pColor && isDuration) {
            periods.push({
                _index: periods.length + 1,
                title: marker.name || '',
                preset: null,
                notes: marker.comments || '',
                startSeconds: startNum / TICKS_PER_SECOND,
                durationSeconds: (endNum - startNum) / TICKS_PER_SECOND,
                startTicks: startTicks,
                endTicks: endTicks,
                timecode: ticksToTimecode(startTicks),
                events: []
            });
        } else if (colorIdx === eColor && !isDuration) {
            allEvents.push({
                label: marker.name || '',
                payload: marker.comments || '',
                startSeconds: startNum / TICKS_PER_SECOND,
                startTicks: startTicks,
                timecode: ticksToTimecode(startTicks)
            });
        }

        marker = seq.markers.getNextMarker(marker);
    }

    // Sort periods by start time, assign keys after sort
    periods.sort(function (a, b) { return Number(a.startTicks) - Number(b.startTicks); });
    for (var p = 0; p < periods.length; p++) {
        periods[p].key = 'p' + padN(p + 1, 3) + '-' + slugify(periods[p].title);
        delete periods[p]._index;
    }

    // Detect overlapping periods (sorted, so neighbors only)
    var overlaps = [];
    for (var i = 1; i < periods.length; i++) {
        var prev = periods[i - 1];
        var cur = periods[i];
        if (Number(cur.startTicks) < Number(prev.endTicks)) {
            overlaps.push([prev.key, cur.key]);
        }
    }

    // Assign events to periods (an event may match multiple periods if overlapping;
    // assign to the first matching). Track orphans.
    var orphanEvents = [];
    for (var ei = 0; ei < allEvents.length; ei++) {
        var ev = allEvents[ei];
        var assigned = false;
        for (var pi = 0; pi < periods.length; pi++) {
            var prd = periods[pi];
            var evTicks = Number(ev.startTicks);
            if (evTicks >= Number(prd.startTicks) && evTicks < Number(prd.endTicks)) {
                prd.events.push({
                    timeRelativeSeconds: ev.startSeconds - prd.startSeconds,
                    label: ev.label,
                    payload: ev.payload,
                    startTicks: ev.startTicks
                });
                assigned = true;
                break;
            }
        }
        if (!assigned) orphanEvents.push(ev);
    }

    // Sort each period's events by relative time
    for (var pj = 0; pj < periods.length; pj++) {
        periods[pj].events.sort(function (a, b) {
            return a.timeRelativeSeconds - b.timeRelativeSeconds;
        });
    }

    var seqDurationTicks = 0;
    try { seqDurationTicks = Number(seq.end.ticks); } catch (e) {}

    return JSON.stringify({
        sequence: {
            name: seq.name,
            fps: getSequenceFPS(),
            width: seq.frameSizeHorizontal,
            height: seq.frameSizeVertical,
            durationSeconds: seqDurationTicks / TICKS_PER_SECOND
        },
        periods: periods,
        orphanEvents: orphanEvents,
        overlaps: overlaps
    });
}

/**
 * Best-effort caption read from the active sequence's caption tracks.
 * Premiere's ExtendScript caption API varies by version — this tries several
 * property paths and returns whatever it can find, plus a debug summary.
 *
 * Returns: { entries: [{ startSeconds, endSeconds, text }], debug: string }
 */
function getSequenceCaptions() {
    var seq = app.project.activeSequence;
    if (!seq) return JSON.stringify({ error: 'No active sequence' });

    var entries = [];
    var debug = [];

    function dbg(msg) { debug.push(msg); }

    try {
        if (!seq.captionTracks) {
            dbg('seq.captionTracks is undefined (Premiere version may not expose it)');
            return JSON.stringify({ entries: [], debug: debug.join(' | ') });
        }
        dbg('captionTracks.numTracks=' + seq.captionTracks.numTracks);

        for (var t = 0; t < seq.captionTracks.numTracks; t++) {
            var track = seq.captionTracks[t];
            if (!track) { dbg('track ' + t + ' is null'); continue; }
            if (!track.clips) { dbg('track ' + t + ' has no clips collection'); continue; }
            var nClips = track.clips.numItems;
            dbg('track ' + t + ' clips=' + nClips);

            for (var c = 0; c < nClips; c++) {
                var clip = track.clips[c];
                var text = '';

                // Strategy 1: getCaptionData() if present
                try {
                    if (typeof clip.getCaptionData === 'function') {
                        var d = clip.getCaptionData();
                        if (d) text = String(d);
                    }
                } catch (e) {}

                // Strategy 2: clip.name (often holds the caption text in newer Pr)
                if (!text && clip.name) text = String(clip.name);

                // Strategy 3: clip.projectItem.name
                if (!text) {
                    try {
                        if (clip.projectItem && clip.projectItem.name) {
                            text = String(clip.projectItem.name);
                        }
                    } catch (e) {}
                }

                // Strategy 4: clip.projectItem.getXMPMetadata() — XML w/ caption
                if (!text) {
                    try {
                        if (clip.projectItem && typeof clip.projectItem.getXMPMetadata === 'function') {
                            var xmp = clip.projectItem.getXMPMetadata();
                            if (xmp) {
                                // Crude extraction: find <rdf:li>...</rdf:li> with caption-like content
                                var m = /<rdf:li[^>]*>([\s\S]*?)<\/rdf:li>/.exec(xmp);
                                if (m) text = m[1].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
                            }
                        }
                    } catch (e) {}
                }

                var startTicks = '0', endTicks = '0';
                try { startTicks = String(clip.start.ticks); } catch (e) {}
                try { endTicks = String(clip.end.ticks); } catch (e) {}

                entries.push({
                    startSeconds: Number(startTicks) / TICKS_PER_SECOND,
                    endSeconds: Number(endTicks) / TICKS_PER_SECOND,
                    text: text
                });
            }
            if (entries.length > 0) {
                dbg('using track ' + t + ' (first non-empty)');
                break;
            }
        }
    } catch (e) {
        return JSON.stringify({ entries: [], debug: debug.join(' | '), error: 'Caption read failed: ' + e.message });
    }

    // Filter empties; report textless count separately
    var withText = entries.filter(function (e) { return e.text && e.text.length > 0; });
    dbg('entries=' + entries.length + ' withText=' + withText.length);

    return JSON.stringify({ entries: withText, debug: debug.join(' | '), totalRaw: entries.length });
}

/**
 * Get the active sequence's source media file path, used as input for whisper
 * fallback. Looks for the first audio clip on the first audio track and
 * returns its media path.
 *
 * Returns: { path: string } or { error: string }
 */
function getSequenceFirstAudioPath() {
    var seq = app.project.activeSequence;
    if (!seq) return JSON.stringify({ error: 'No active sequence' });
    try {
        for (var t = 0; t < seq.audioTracks.numTracks; t++) {
            var track = seq.audioTracks[t];
            for (var c = 0; c < track.clips.numItems; c++) {
                var clip = track.clips[c];
                if (clip.projectItem) {
                    var p = '';
                    try { p = clip.projectItem.getMediaPath(); } catch (e) {}
                    if (p) return JSON.stringify({ path: p });
                }
            }
        }
        return JSON.stringify({ error: 'No audio clip found on any track' });
    } catch (e) {
        return JSON.stringify({ error: e.message });
    }
}
